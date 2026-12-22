// Run with Bun and Docker. Only disposable loopback services and an in-memory inbox are used.
import { sql } from 'kysely';
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const docker = (...args: string[]) =>
  execFileSync('docker', args, { encoding: 'utf8' }).trim();
const ids: string[] = [];
const password = randomUUID();

function start(port: number, ...args: string[]) {
  const id = docker('run', '--rm', '-d', '-p', '127.0.0.1::' + port, ...args);

  ids.push(id);

  return docker('port', id, port + '/tcp')
    .split(':')
    .pop();
}

async function verify() {
  const pg = start(
    5432,
    '-e',
    'POSTGRES_PASSWORD=' + password,
    'postgres:15-alpine'
  );
  const cache = start(
    6379,
    'redis:7',
    'redis-server',
    '--requirepass',
    password
  );

  process.env.DATABASE_URL =
    'postgres://postgres:' + password + '@127.0.0.1:' + pg + '/postgres';
  process.env.REDIS_URL = 'redis://:' + password + '@127.0.0.1:' + cache;
  process.env.ENVIRONMENT = 'test';

  for (let i = 0; i < 60; i++) {
    if (
      docker(
        'exec',
        ids[0]!,
        'sh',
        '-c',
        'pg_isready -h 127.0.0.1 -U postgres || true'
      ).includes('accepting connections')
    )
      break;
    await Bun.sleep(500);
  }

  const { db } = await import('@oyster/db');
  const { redis } = await import('../infrastructure/redis');

  try {
    const { up } = await import(
      '../../../db/src/migrations/20261223000000_event_newsletter'
    );
    const { updateNewsletter } = await import('../modules/events/newsletter');

    await up(db);
    const inbox: string[] = [];
    const origin = 'https://example.org';
    const addresses = async () =>
      (
        await sql`select email from event_newsletter where confirmed_at is not null`.execute(
          db
        )
      ).rows;

    for (const language of ['en', 'tr'] as const) {
      const email = language + '@example.org';
      const subscribe = () =>
        updateNewsletter(
          { action: 'subscribe', language, email },
          origin,
          async ({ html }) => {
            inbox.push(html);
          }
        );

      await subscribe();
      await subscribe();
      assert.equal(inbox.length, 1);
      assert.equal((await addresses()).length, 0);
      const mail = inbox.pop()!;
      const url = origin + (language === 'tr' ? '/tr/events/' : '/events/');

      const token = (action: string) => {
        const link = mail.split(url + '#' + action + '=')[1]?.split('"')[0];

        assert.ok(link);

        return link;
      };

      const confirm = { action: 'confirm' as const, token: token('confirm') };

      assert.equal(await updateNewsletter(confirm, origin), 'confirmed');
      assert.equal(await updateNewsletter(confirm, origin), 'expired');
      assert.deepEqual(await addresses(), [{ email }]);
      assert.equal(
        await updateNewsletter(
          { action: 'unsubscribe', token: token('unsubscribe') },
          origin
        ),
        'unsubscribed'
      );
      assert.equal((await addresses()).length, 0);
      // A real opt-out invalidates the old links. A fresh signup must send
      // even when it falls in the first subscription's cooldown.
      await subscribe();
      assert.equal(inbox.length, 1);
      const renewed = inbox.pop()!;
      const nextToken = renewed.split('#confirm=')[1]?.split('"')[0];

      assert.ok(nextToken && nextToken !== confirm.token);
      await updateNewsletter(
        { action: 'unsubscribe', token: token('unsubscribe') },
        origin
      );
      await subscribe();
      assert.equal(inbox.length, 0);
      assert.equal(
        await updateNewsletter({ action: 'confirm', token: nextToken }, origin),
        'confirmed'
      );
      assert.deepEqual(await addresses(), [{ email }]);
      const unsubscribe = renewed.split('#unsubscribe=')[1]?.split('"')[0];

      assert.ok(unsubscribe);
      await updateNewsletter(
        { action: 'unsubscribe', token: unsubscribe },
        origin
      );
      assert.equal((await addresses()).length, 0);
      console.log(
        language +
          ' duplicate signup, confirmation, replay, unsubscribe and resubscribe passed'
      );
    }
  } finally {
    redis.disconnect();
    await db.destroy();
  }
}

async function main() {
  try {
    await verify();
  } finally {
    if (ids.length) docker('rm', '-f', ...ids);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
