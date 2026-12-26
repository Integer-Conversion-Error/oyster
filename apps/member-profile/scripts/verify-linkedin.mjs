// Run as a separate process with bun apps/member-profile/scripts/verify-linkedin.mjs.
// Exercise the real loaders, application action and production cookie settings.
// All provider requests, referral reads and application writes are mocked.
import { mock } from 'bun:test';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import assert from 'node:assert/strict';

const origin = 'https://app.turkstack.org';
const callback = origin + '/auth/linkedin';
Object.assign(process.env, {
  ENVIRONMENT: 'production',
  API_URL: 'https://api.example.org',
  DATABASE_URL: 'postgres://localhost:1/unused',
  REDIS_URL: 'redis://localhost:1',
  STUDENT_PROFILE_URL: origin,
  LINKEDIN_CLIENT_ID: 'fixture',
  LINKEDIN_CLIENT_SECRET: 'fixture-secret',
  SESSION_SECRET: 'test-only-cookie-key',
  JWT_SECRET: 'fixture',
  R2_ACCESS_KEY_ID: 'fixture',
  R2_ACCOUNT_ID: 'fixture',
  R2_BUCKET_NAME: 'fixture',
  R2_PUBLIC_BUCKET_NAME: 'fixture-public',
  R2_PUBLIC_BUCKET_URL: 'https://assets.example.org',
  R2_SECRET_ACCESS_KEY: 'fixture',
  EMAIL_PROVIDER: 'resend',
  RESEND_API_KEY: 're_test',
  RESEND_FROM_EMAIL: 'fixture@example.org',
  POSTMARK_FROM_EMAIL: 'fixture@example.org',
  POSTMARK_API_TOKEN: 'fixture',
});
let open = true;
const referralId = 'test&code=literal';
let referralReads = 0;
const submissions = [];
mock.module('@oyster/core/member-profile/server', () => ({
  getMemberById: assert.fail,
  isFeatureFlagEnabled: async (name) => open && name === 'family_application',
}));
mock.module('@oyster/core/applications', () => ({
  apply: async (input) => submissions.push(input),
}));
mock.module('@oyster/core/referrals', () => ({
  getReferral: async ({ where }) => {
    assert.deepEqual(where, { id: referralId, status: 'sent' });
    referralReads++;
    return { email: 'referred@example.org' };
  },
}));

let exchanges = 0;
let providerEmail;
const { privateKey, publicKey } = await generateKeyPair('RS256');
const key = await exportJWK(publicKey);
globalThis.fetch = async (input, options) => {
  switch (String(input)) {
    case 'https://www.linkedin.com/oauth/v2/accessToken': {
      exchanges++;
      assert.equal(options.method, 'POST');
      assert.equal(options.body.get('redirect_uri'), callback);
      assert.equal(options.body.get('code'), 'fixture-code');
      assert.equal(options.body.get('client_id'), 'fixture');
      assert.equal(options.body.get('client_secret'), 'fixture-secret');
      const id_token = await new SignJWT({})
        .setProtectedHeader({ alg: 'RS256', kid: 'fixture-key' })
        .setSubject('fixture-person')
        .setIssuer('https://www.linkedin.com/oauth')
        .setAudience('fixture')
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(privateKey);
      return Response.json({ id_token, access_token: 'fixture-token' });
    }
    case 'https://www.linkedin.com/oauth/openid/jwks':
      return Response.json({ keys: [{ ...key, kid: 'fixture-key' }] });
    case 'https://api.linkedin.com/v2/userinfo':
      assert.equal(options.headers.Authorization, 'Bearer fixture-token');
      return Response.json({
        sub: 'fixture-person',
        given_name: 'Ada',
        family_name: 'Test',
        ...providerEmail,
      });
    default:
      assert.fail('Unexpected network call');
  }
};

const { loader: auth } = await import('../app/routes/auth.linkedin');
const { action: submit, loader: applyPage } = await import(
  '../app/routes/_public.apply._index'
);
const { commitSession, getSession } = await import(
  '../app/shared/session.server'
);

function request(path, cookie = '') {
  return {
    request: new Request(new URL(path, origin), {
      headers: { Cookie: cookie },
    }),
  };
}

function readCookie(response) {
  const header = response.headers.get('Set-Cookie');
  assert.match(header, /; HttpOnly/i);
  assert.match(header, /; Secure/i);
  assert.match(header, /; SameSite=Lax/i);
  return header.split(';')[0];
}

async function verifySubmission(type, location, cookie, referral) {
  const before = submissions.length;
  const form = new URLSearchParams({
    firstName: 'Ignored',
    lastName: 'Ignored',
    referralId: 'ignored-body-value',
    email: 'applicant@example.org',
    linkedInUrl: 'https://www.linkedin.com/in/fixture',
    gender: 'prefer_not_to_say',
    otherDemographics: 'prefer_not_to_say',
    contribution: 'Share advice.',
    goals: 'Meet peers.',
    codeOfConduct: '1',
    position: 'Designer',
    ...(type === 'student'
      ? { studentPath: 'internship', organization: 'Example' }
      : {}),
  });
  const post = (sessionCookie) =>
    submit({
      request: new Request(location, {
        method: 'POST',
        headers: { Cookie: sessionCookie },
        body: form,
      }),
    });

  // Closure takes effect even if a previously authenticated form is open.
  open = false;
  const reads = referralReads;
  const closed = await applyPage(request(location, cookie));
  assert.equal(closed.email, undefined);
  assert.equal(closed.isLinkedInAuthenticated, false);
  assert.equal(closed.linkedInAuthUri, null);
  assert.equal(referralReads, reads);
  await assert.rejects(post(cookie), (error) => error.status === 403);
  open = true;

  const session = await getSession(request(location, cookie).request);
  session.set('linkedinIdentity', {
    ...session.get('linkedinIdentity'),
    expires: Date.now() - 1,
  });
  const expired = (await commitSession(session)).split(';')[0];
  assert.equal((await post(expired)).init.status, 401);
  const retry = await applyPage(request(location, expired));
  assert.equal(retry.isLinkedInAuthenticated, false);
  assert.equal(retry.email, undefined);
  assert.equal(referralReads, reads);
  assert.equal(submissions.length, before);

  const response = await post(cookie);
  assert.equal(response.headers.get('Location'), '/apply/thank-you');
  assert.equal(submissions.length, before + 1);
  const saved = submissions.at(-1);
  assert.equal(saved.firstName, 'Ada');
  assert.equal(saved.lastName, 'Test');
  assert.equal(saved.applicantType, type);
  assert.equal(saved.referralId, referral);
  assert.equal(saved.email, 'applicant@example.org');
  const after = await getSession(
    request(location, readCookie(response)).request
  );
  assert.equal(after.has('linkedinIdentity'), false);
  assert.equal(after.get('email'), saved.email);
}

for (const type of ['student', 'professional']) {
  for (const scenario of [
    'cancel',
    'expired',
    'mismatch',
    'closed',
    'success',
    'no-email',
    'referral',
  ]) {
    const referral = ['success', 'no-email'].includes(scenario)
      ? undefined
      : referralId;
    providerEmail =
      scenario === 'no-email'
        ? {}
        : { email: 'pilot@example.org', email_verified: true };
    const route = referral ? { type, r: referral } : { type };
    const reads = referralReads;
    const page = await applyPage(
      request('/apply?' + new URLSearchParams(route))
    );
    const start = page.linkedInAuthUri;
    assert.equal(page.isLinkedInAuthenticated, false);
    assert.equal(page.email, undefined);
    assert.equal(referralReads, reads);
    open = false;
    assert.equal(
      (await auth(request(start))).headers.get('Location'),
      '/apply'
    );
    open = true;
    const before = exchanges;
    const redirect = await auth(request(start));
    assert.equal(redirect.status, 302);
    const authorization = new URL(redirect.headers.get('Location'));
    assert.equal(authorization.origin, 'https://www.linkedin.com');
    assert.equal(authorization.searchParams.get('redirect_uri'), callback);
    assert.equal(
      authorization.searchParams.get('scope'),
      'openid profile email'
    );
    assert.equal(authorization.searchParams.has('client_secret'), false);
    assert.equal(authorization.searchParams.has('r'), false);
    const params = new URLSearchParams({
      state: authorization.searchParams.get('state'),
      code: 'fixture-code',
    });
    let cookie = readCookie(redirect);
    if (scenario === 'expired') {
      const saved = await getSession(request(callback, cookie).request);
      saved.set('linkedinFlow', {
        ...saved.get('linkedinFlow'),
        expires: Date.now() - 1,
      });
      cookie = (await commitSession(saved)).split(';')[0];
    }
    if (scenario === 'cancel') {
      params.delete('code');
      params.set('error', 'access_denied');
    }
    if (scenario === 'mismatch') params.set('state', 'other-flow');

    open = scenario !== 'closed';
    const response = await auth(request(callback + '?' + params, cookie));
    open = true;
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal(response.headers.get('Referrer-Policy'), 'no-referrer');
    const location = new URL(response.headers.get('Location'), origin);
    assert.equal(location.origin + location.pathname, origin + '/apply');
    if (scenario === 'closed') {
      assert.equal(location.search, '');
      assert.equal(exchanges, before);
      console.log(type, scenario, 'passed');
      continue;
    }
    const success = ['success', 'no-email', 'referral'].includes(scenario);
    assert.deepEqual(Object.fromEntries(location.searchParams), {
      ...route,
      ...(success ? {} : { linkedin: 'retry' }),
    });
    const next = request(location, readCookie(response));
    assert.equal((await getSession(next.request)).has('linkedinFlow'), false);
    const result = await applyPage(next);
    assert.equal(result.type, type);
    assert.equal(result.isLinkedInAuthenticated, success);
    assert.equal(result.retry, !success);
    assert.equal(
      result.email,
      scenario === 'referral'
        ? 'referred@example.org'
        : scenario === 'success' && type === 'professional'
          ? 'pilot@example.org'
          : undefined
    );
    assert.equal(referralReads - reads, scenario === 'referral' ? 1 : 0);
    assert.equal(result.linkedInAuthUri, start);
    assert.equal(exchanges - before, success ? 1 : 0);
    if (success) {
      await verifySubmission(type, location, readCookie(response), referral);
    }
    console.log(type, scenario, 'passed');
  }
}
