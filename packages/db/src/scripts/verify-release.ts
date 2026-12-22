// bun packages/db/src/scripts/verify-release.ts (requires Docker)
// Exercise both sides of the community/events merge without using DATABASE_URL.
import { FileMigrationProvider, Migrator, sql } from 'kysely';
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { captureData, seedUpgrade, verifyUpgrade } from './release-fixtures';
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

    assert.ok(
      Number.isInteger(port) && port > 0,
      'No disposable PostgreSQL port'
    );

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
      if (i === 59)
        throw new Error('Disposable PostgreSQL did not become ready');
      await Bun.sleep(500);
    }

    const all = await provider.getMigrations();
    let expectedTypes: string | undefined;
    const events = '20261221000000_public_events';
    const newsletter = '20261223000000_event_newsletter';
    const hasNewsletter = !!all[newsletter];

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
        const community = history === 'community';
        const ledger = async () =>
          db
            .selectFrom('kyselyMigrations')
            .selectAll()
            .orderBy('name')
            .execute();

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
          await seedUpgrade(db, community);
        }

        const prior = history === 'fresh' ? [] : await ledger();
        const assertPreserved =
          history === 'fresh' ? null : await captureData(db, community);

        run();
        const first = await ledger();

        assert.deepEqual(
          first.map((row) => row.name),
          Object.keys(all).sort()
        );

        for (const record of prior) {
          assert.deepEqual(
            first.find((row) => row.name === record.name),
            record
          );
        }

        if (assertPreserved) {
          await assertPreserved();
          await verifyUpgrade(db, community);
        }

        if (hasNewsletter) {
          await sql`insert into event_newsletter (email, language, unsubscribe_token)
            values ('reader@example.org', 'tr', ${randomUUID()})`.execute(db);
        }

        run();
        assert.deepEqual(await ledger(), first);

        if (assertPreserved) {
          await assertPreserved();
          await verifyUpgrade(db, community);
        }

        if (hasNewsletter) {
          const result = await sql`select email from event_newsletter
            where language='tr' and confirmed_at is null`.execute(db);

          assert.deepEqual(result.rows, [{ email: 'reader@example.org' }]);
        }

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
          if (hasNewsletter) assert.match(generated, /eventNewsletter:/);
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

        const prompts = await sql`select id from icebreaker_prompts
          where id like 'ts_icebreaker_%' and deleted_at is null`.execute(db);

        assert.equal(prompts.rows.length, 25);
        console.log(
          history +
            ' verified ' +
            prior.length +
            ' -> ' +
            first.length +
            ' migrations, repeat run and regenerated types'
        );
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
