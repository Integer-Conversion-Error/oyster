// bun apps/member-profile/scripts/verify-profile-picture.mjs (requires Docker)
// Isolated PostgreSQL, real signed sessions and multipart requests, in-memory object storage.
import { mock } from 'bun:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const origin = 'https://app.example.org';
const assets = 'https://assets.example.org';
const objects = new Map();
let failPut = false;
let failDelete;
let afterPut;
mock.module('../../../packages/core/src/infrastructure/s3', () => ({
  R2_PUBLIC_BUCKET_NAME: 'public-fixture',
  R2_PUBLIC_BUCKET_URL: assets,
  putObject: async ({ bucket, key, content, contentType }) => {
    assert.equal(bucket, 'public-fixture');
    assert.match(key, /^members\/[\w-]+\.png$/);
    assert.equal(contentType, 'image/png');
    if (failPut) throw new Error('Unavailable');
    objects.set(assets + '/' + key, content);
    await afterPut?.();
  },
  deleteObject: async ({ bucket, key }) => {
    assert.equal(bucket, 'public-fixture');
    if (failDelete === assets + '/' + key) throw new Error('Cannot remove');
    assert.ok(objects.delete(assets + '/' + key));
  },
}));
mock.module('../app/shared/constants.server', () => ({
  ENV: {
    ENVIRONMENT: 'production',
    SESSION_SECRET: 'fixture-only',
    STUDENT_PROFILE_URL: origin,
  },
}));

const docker = (...args) =>
  execFileSync('docker', args, { encoding: 'utf8' }).trim();
const password = randomUUID();
const id = docker(
  'run',
  '--rm',
  '-d',
  '-p',
  '127.0.0.1::5432',
  '-e',
  'POSTGRES_PASSWORD=' + password,
  'postgres:15-alpine'
);
try {
  const port = docker('port', id, '5432/tcp').split(':').pop();
  process.env.DATABASE_URL =
    'postgres://postgres:' + password + '@127.0.0.1:' + port + '/postgres';
  process.env.R2_BUCKET_NAME = 'private-fixture';
  for (let i = 0; i < 60; i++) {
    if (
      docker(
        'exec',
        id,
        'sh',
        '-c',
        'pg_isready -h 127.0.0.1 -U postgres || true'
      ).includes('accepting connections')
    )
      break;
    await Bun.sleep(500);
  }
  docker(
    'exec',
    id,
    'psql',
    '-v',
    'ON_ERROR_STOP=1',
    '-U',
    'postgres',
    '-c',
    `
    create table schools (id text primary key, name text);
    create table students (id text primary key, status text, profile_picture text, profile_picture_key text,
      first_name text default 'Ada', last_name text default 'Test', graduation_year int default 2030,
      school_id text, other_school text, headline text default 'Software', preferred_name text);
    insert into students(id,status) values ('one','active'), ('two','active'), ('three','inactive');
  `
  );
  const { db } = await import('@oyster/db');
  try {
    const storage = await import(
      '../../../packages/core/src/modules/members/use-cases/upload-profile-picture'
    );
    const { getMemberById } = await import(
      '../../../packages/core/src/modules/members/queries/get-member-by-id'
    );
    mock.module('@oyster/core/member-profile/server', () => ({
      ...storage,
      getMemberById,
    }));
    const { action, loader } = await import('../app/routes/_profile.profile');
    const { commitSession, getSession, SESSION } = await import(
      '../app/shared/session.server'
    );
    async function signIn(memberId) {
      const session = await getSession(new Request(origin));
      session.set(SESSION.USER_ID, memberId);
      return (await commitSession(session)).split(';')[0];
    }
    const one = await signIn('one');
    const two = await signIn('two');
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64'
    );
    const photo = new File([png], '../../ignored.png', { type: 'image/png' });
    const view = async (cookie = one) =>
      (
        await loader({
          request: new Request(origin + '/profile/general', {
            headers: { cookie },
          }),
        })
      ).student.profilePicture;
    async function post(file, cookie = one, source = origin, customize) {
      const body = new FormData();
      body.set('intent', file ? 'upload' : 'remove');
      body.set('memberId', 'two');
      body.set('key', 'private-file');
      if (file) body.set('picture', file);
      customize?.(body);
      const response = await action({
        request: new Request(origin + '/profile', {
          method: 'POST',
          body,
          headers: { Cookie: cookie, Origin: source },
        }),
      });
      return response.init?.status ?? 200;
    }
    const denied = (status) => (error) =>
      error instanceof Response && error.status === status;
    await assert.rejects(post(photo, ''), denied(302));
    await assert.rejects(post(photo, await signIn('three')), denied(302));
    await assert.rejects(
      post(photo, one, 'https://other.example.org'),
      denied(403)
    );
    assert.equal(await post(photo), 200);
    const first = await view();
    assert.deepEqual(objects.get(first), png);
    assert.equal(await view(two), null);
    assert.equal(
      await post(photo, one, origin, (body) => body.append('intent', 'remove')),
      400
    );
    assert.equal(
      await post(photo, one, origin, (body) => {
        body.set('a', 'X'.repeat(3 * 1024 * 1024));
        body.set('b', 'Y'.repeat(3 * 1024 * 1024));
      }),
      400
    );
    assert.equal(
      await post(new File(['invalid'], 'fake.png', { type: 'image/png' })),
      400
    );
    assert.equal(
      await post(
        new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large.jpg', {
          type: 'image/jpeg',
        })
      ),
      400
    );
    failPut = true;
    assert.equal(await post(photo), 503);
    failPut = false;
    failDelete = first;
    assert.equal(await post(photo), 503);
    assert.equal(await post(null), 503);
    failDelete = undefined;
    assert.equal(await view(), first);
    assert.deepEqual([...objects.keys()], [first]);
    // A deferred database error happens at COMMIT, after the UPDATE passed.
    // The prior file must still exist if the database rejects that commit.
    const sql = (statement) =>
      docker(
        'exec',
        id,
        'psql',
        '-v',
        'ON_ERROR_STOP=1',
        '-U',
        'postgres',
        '-c',
        statement
      );
    sql(`
      create function reject_commit() returns trigger language plpgsql as $$
      begin raise exception 'fixture commit rejected'; end $$;
      create constraint trigger reject_change after update on students
      deferrable initially deferred for each row execute function reject_commit();
    `);
    assert.equal(await post(photo), 503);
    assert.equal(await post(null), 503);
    assert.equal(await view(), first);
    assert.deepEqual([...objects.keys()], [first]);
    sql('drop trigger reject_change on students');
    afterPut = () =>
      sql("update students set status='inactive' where id='one'");
    assert.equal(await post(photo), 503);
    afterPut = undefined;
    sql("update students set status='active' where id='one'");
    assert.equal(await view(), first);
    assert.deepEqual([...objects.keys()], [first]);
    assert.equal(await post(photo), 200);
    const second = await view();
    assert.notEqual(second, first);
    assert.deepEqual([...objects.keys()], [second]);
    assert.equal(await post(null), 200);
    assert.equal(await view(), null);
    assert.equal(objects.size, 0);
    // Existing social importers share the same write path. Simulate an
    // oversized stream with no length header and verify early cancellation.
    const fetch = globalThis.fetch;
    try {
      let cancelled = false;
      let remaining = 10;
      const stream = new ReadableStream({
        pull(controller) {
          if (remaining-- > 0) controller.enqueue(new Uint8Array(1024 * 1024));
          else controller.close();
        },
        cancel() {
          cancelled = true;
        },
      });
      const input = {
        memberId: 'one',
        pictureUrl: 'https://example.org/photo',
      };
      globalThis.fetch = async () =>
        new Response(stream, { headers: { 'Content-Type': 'image/png' } });
      await storage.uploadProfilePicture(input);
      assert.equal(cancelled, true);
      assert.equal(objects.size, 0);
      globalThis.fetch = async () =>
        new Response(png, { headers: { 'Content-Type': 'image/png' } });
      await storage.uploadProfilePicture(input);
      assert.deepEqual(objects.get(await view()), png);
      assert.equal(await post(null), 200);
      assert.equal(objects.size, 0);
    } finally {
      globalThis.fetch = fetch;
    }
    console.log(
      'Profile photo access, upload, view, validation, failure recovery, replacement and removal passed.'
    );
  } finally {
    await db.destroy();
  }
} finally {
  docker('rm', '-f', id);
}
