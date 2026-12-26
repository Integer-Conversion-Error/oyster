// Run after "bun run build" in apps/member-profile with Node 22 and Docker.
// No existing database, SMTP server or third-party API credentials are used.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('../', import.meta.url));
const docker = (...args) =>
  execFileSync('docker', args, { encoding: 'utf8' }).trim();
const host = '127.0.0.1';
const containers = [];
function service(port, ...args) {
  const id = docker('run', '--rm', '-d', '-p', host + '::' + port, ...args);
  containers.push(id);
  return docker('port', id, port + '/tcp')
    .split(':')
    .pop();
}

async function waitFor(check, name) {
  for (let attempt = 0; attempt < 240; attempt++) {
    if (await check()) return;
    await sleep(500);
  }
  throw new Error('Timed out waiting for ' + name);
}

let server;
try {
  const password = randomUUID();
  const pg = service(
    5432,
    '-e',
    'POSTGRES_PASSWORD=' + password,
    'postgres:15-alpine'
  );
  const redis = service(6379, 'redis:7');
  const sql = (statement) =>
    docker(
      'exec',
      containers[0],
      'psql',
      '-U',
      'postgres',
      '-v',
      'ON_ERROR_STOP=1',
      '-Atc',
      statement
    );

  await waitFor(
    () =>
      docker(
        'exec',
        containers[0],
        'sh',
        '-c',
        'pg_isready -h 127.0.0.1 -U postgres || true'
      ).includes('accepting connections'),
    'PostgreSQL'
  );
  const socket = createServer().listen(0, host);
  await once(socket, 'listening');
  const port = String(socket.address().port);
  socket.close();
  const origin = 'http://' + host + ':' + port;
  const env = {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    HOME: process.env.HOME,
    ENVIRONMENT: 'development',
    DATABASE_URL:
      'postgres://postgres:' + password + '@' + host + ':' + pg + '/postgres',
    REDIS_URL: 'redis://' + host + ':' + redis,
    SESSION_SECRET: randomUUID(),
    JWT_SECRET: randomUUID(),
    STUDENT_PROFILE_URL: origin,
    API_URL: origin,
    PORT: port,
    HOST: host,
  };
  execFileSync('bun', ['../../packages/db/src/scripts/migrate.ts'], {
    cwd: app,
    env,
  });
  sql(`
    INSERT INTO student_emails (email) VALUES ('first@example.org');
    INSERT INTO students (id, email, first_name, last_name, accepted_at,
      education_level, graduation_year, gender, major, other_demographics, race)
    VALUES ('one','first@example.org','Ada','Example',now(),
      'undergraduate','2027','','computer_science','{}','{}');
    UPDATE student_emails SET student_id='one' WHERE email='first@example.org';
  `);
  server = spawn(
    process.execPath,
    [
      '../../node_modules/@react-router/serve/bin.js',
      './build/server/index.js',
    ],
    { cwd: app, env, stdio: ['ignore', 'ignore', 'inherit'] }
  );
  await waitFor(async () => {
    assert.equal(server.exitCode, null, 'Member server exited');
    return fetch(origin + '/health').then(
      (r) => r.ok,
      () => false
    );
  }, 'member server');

  const cookies = new Map([['timezone', 'UTC']]);
  async function request(path, expected, fields, source = origin) {
    const cookie = Array.from(
      cookies,
      ([key, value]) => key + '=' + value
    ).join('; ');
    const response = await fetch(origin + path, {
      redirect: 'manual',
      headers: { cookie, origin: source },
      method: fields ? 'POST' : 'GET',
      body: fields ? new URLSearchParams(fields) : undefined,
      signal: AbortSignal.timeout(10000),
    });
    const body = await response.text();
    for (const header of response.headers.getSetCookie()) {
      const [name, ...value] = header.split(';')[0].split('=');
      cookies.set(name, value.join('='));
    }
    const location = response.headers.get('location');
    const actual = location ? new URL(location, origin).href : response.status;
    assert.equal(
      actual,
      typeof expected === 'string' ? origin + expected : expected,
      path + ' returned ' + actual
    );
    return body;
  }

  // Follow the acceptance email link before requesting a code.
  await request('/onboarding', '/login');
  await request('/login', 200);
  await request('/login/otp/send', '/login/otp/verify', {
    email: 'first@example.org',
  });
  await request('/login/otp/verify', '/onboarding', { value: '000000' });
  await request('/home', '/onboarding');
  for (const step of ['general', 'emails', 'community']) {
    await request('/onboarding/' + step, '/onboarding');
  }
  const welcome = await request('/onboarding', 200);
  assert.match(welcome, /Go to dashboard/);
  await request('/onboarding', 403, {}, 'https://example.org');
  assert.equal(
    sql("SELECT onboarded_at IS NULL FROM students WHERE id='one'"),
    't'
  );
  await request('/onboarding', '/home?new=1', {});
  assert.match(await request('/home?new=1', 200), /Hey, /);
  const onboardedAt = sql("SELECT onboarded_at FROM students WHERE id='one'");
  assert.ok(onboardedAt);
  assert.equal(
    sql("SELECT count(*) FROM student_emails WHERE student_id='one'"),
    '1'
  );
  assert.equal(
    sql(
      "SELECT current_location IS NULL AND joined_member_directory_at IS NULL FROM students WHERE id='one'"
    ),
    't'
  );
  await request('/onboarding', '/home', {});
  assert.equal(
    sql("SELECT onboarded_at FROM students WHERE id='one'"),
    onboardedAt
  );
  await request('/onboarding', '/home');
  await request('/home', 200);
  console.log(
    'PASS Single email, no Maps, old links, origin check, welcome, dashboard and repeat visits'
  );

  const general = {
    firstName: 'Ada',
    lastName: 'Example',
    preferredName: '',
    phoneNumber: '',
    headline: '',
  };
  assert.match(
    await request('/profile/general', 200),
    /name="currentLocation"/
  );
  await request('/profile/general', 200, {
    ...general,
    currentLocation: 'İzmir',
  });
  assert.equal(
    sql("SELECT current_location FROM students WHERE id='one'"),
    'İzmir'
  );
  await request('/profile/general', 200, { ...general, currentLocation: '' });
  assert.equal(
    sql(
      "SELECT current_location IS NULL AND current_location_coordinates IS NULL FROM students WHERE id='one'"
    ),
    't'
  );
  await request('/profile/emails/add/start', '/profile/emails/add/finish', {
    email: 'second@example.org',
  });
  assert.equal(
    sql("SELECT count(*) FROM student_emails WHERE student_id='one'"),
    '1'
  );
  await request('/profile/emails/add/finish', '/profile/emails', {
    code: '000000',
  });
  assert.equal(
    sql("SELECT count(*) FROM student_emails WHERE student_id='one'"),
    '2'
  );
  console.log(
    'PASS Optional manual city and verified backup email after joining'
  );
} finally {
  if (server && server.exitCode === null) server.kill();
  if (containers.length) docker('rm', '-f', ...containers);
}
