// bun packages/db/src/scripts/verify-release.ts (requires Docker)
// Exercise both sides of the community/events merge without using DATABASE_URL.
import { FileMigrationProvider, Migrator, sql } from 'kysely';
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { createDatabaseConnection } from '../use-cases/create-database-connection';

const docker = (...args: string[]) =>
  execFileSync('docker', args, { encoding: 'utf8' }).trim();
async function main() {
  const password = randomUUID();
  const container = docker(
    'run',
    '--rm',
    '-d',
    '-p',
    '127.0.0.1::5432',
    '-e',
    'POSTGRES_PASSWORD=' + password,
    'postgres:15-alpine'
  );
  const provider = new FileMigrationProvider({
    fs,
    path,
    migrationFolder: path.join(import.meta.dir, '../migrations'),
  });

  try {
    const port = Number(docker('port', container, '5432/tcp').split(':').pop());

    for (let i = 0; i < 60; i++) {
      if (
        docker(
          'exec',
          container,
          'sh',
          '-c',
          'pg_isready -h 127.0.0.1 -U postgres || true'
        ).includes('accepting connections')
      )
        break;
      await Bun.sleep(500);
    }

    const all = await provider.getMigrations();
    let expectedTypes: string | undefined;
    const events = '20261221000000_public_events';

    assert.ok(all[events]);

    for (const history of ['fresh', 'events', 'community']) {
      docker('exec', container, 'createdb', '-U', 'postgres', history);
      const url =
        'postgres://postgres:' +
        password +
        '@127.0.0.1:' +
        port +
        '/' +
        history;
      const db = createDatabaseConnection(url);
      const run = () =>
        execFileSync(
          process.execPath,
          [path.join(import.meta.dir, 'migrate.ts')],
          { env: { ...process.env, DATABASE_URL: url, ENVIRONMENT: 'test' } }
        );

      try {
        if (history !== 'fresh') {
          const baseline = Object.fromEntries(
            Object.entries(all).filter(
              ([name]) =>
                name < '20261221' ||
                (history === 'events'
                  ? name === events
                  : name.startsWith('20261221') && name !== events)
            )
          );
          const initial = new Migrator({
            db,
            provider: { getMigrations: async () => baseline },
            migrationTableName: 'kysely_migrations',
            migrationLockTableName: 'kysely_migrations_lock',
          });
          const { error } = await initial.migrateToLatest();

          if (error) throw error;
          await sql`insert into icebreaker_prompts (id, text)
          values ('release_check', 'Preserve this prompt')`.execute(db);
        }

        run();
        const ledger = async () =>
          (await sql`select * from kysely_migrations order by name`.execute(db))
            .rows;
        const first = await ledger();

        assert.equal(first.length, Object.keys(all).length);
        run();
        assert.deepEqual(await ledger(), first);
        const types = path.join(
          tmpdir(),
          'turkstack-' + randomUUID() + '.d.ts'
        );

        try {
          execFileSync(
            process.execPath,
            [
              'run',
              'kysely-codegen',
              '--dialect=postgres',
              '--camel-case',
              '--out-file=' + types,
            ],
            { env: { ...process.env, DATABASE_URL: url, ENVIRONMENT: 'test' } }
          );
          const generated = await fs.readFile(types, 'utf8');

          assert.match(generated, /emailVerifiedAt:/);
          assert.match(generated, /savedProfiles:/);
          assert.match(generated, /isPublic:/);
          expectedTypes ??= generated;
          assert.ok(
            generated === expectedTypes,
            'Schema differs from a fresh installation'
          );
        } finally {
          await fs.rm(types, { force: true });
        }

        await sql`select is_public from events limit 0`.execute(db);
        await sql`select owner_id, profile_id from saved_profiles limit 0`.execute(
          db
        );
        await sql`select email_verified_at, applicant_type from applications limit 0`.execute(
          db
        );

        if (history !== 'fresh') {
          const row =
            await sql`select id from icebreaker_prompts where id='release_check' and text='Preserve this prompt'`.execute(
              db
            );

          assert.equal(row.rows.length, 1);
        }

        console.log(history + ' verified with ' + first.length + ' migrations');
      } finally {
        await db.destroy();
      }
    }
  } finally {
    docker('rm', '-f', container);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
