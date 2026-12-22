import { test, expect } from 'bun:test';
import { SignJWT, generateKeyPair, exportJWK } from 'jose';
import {
  beginFlow,
  finishFlow,
  identitySchema,
} from './app/shared/linkedin.server';

test('LinkedIn signup handles verified identities, cancellations and mismatched claims', async () => {
  const callback = 'http://localhost:3000/auth/linkedin';
  const { flow, url } = beginFlow(
    new URLSearchParams('type=student&r=invite'),
    'client',
    callback
  );
  expect(flow.referral).toBe('invite');
  expect(new URL(url).searchParams.get('redirect_uri')).toBe(callback);
  expect(new URL(url).searchParams.has('nonce')).toBe(false);
  const run = (params = { state: flow.state, code: 'mock' }, session = flow) =>
    finishFlow(
      new URLSearchParams(params),
      session,
      'client',
      'local',
      callback
    );
  await expect(run({ state: 'wrong', code: 'mock' })).rejects.toThrow();
  await expect(run({ state: flow.state, code: '' })).rejects.toThrow();
  await expect(
    run(undefined, { ...flow, expires: Date.now() - 1 })
  ).rejects.toThrow('Expired session');
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const key = await exportJWK(publicKey);
  let subject = 'person';
  let nonce;
  let issuedAt = Math.floor(Date.now() / 1000);
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (input) => {
      const path = String(input);
      if (path.endsWith('/jwks'))
        return Response.json({ keys: [{ ...key, kid: 'local' }] });
      if (path.endsWith('/accessToken')) {
        const token = await new SignJWT({ nonce })
          .setProtectedHeader({ alg: 'RS256', kid: 'local' })
          .setSubject('person')
          .setIssuer('https://www.linkedin.com/oauth')
          .setAudience('client')
          .setIssuedAt(issuedAt)
          .setExpirationTime('5m')
          .sign(privateKey);
        return Response.json({ id_token: token, access_token: 'local' });
      }
      if (path.endsWith('/userinfo'))
        return Response.json({
          sub: subject,
          given_name: 'Ada',
          family_name: 'Test',
          email: 'ada@example.com',
          email_verified: false,
        });
      throw Error('Unexpected request');
    };
    const profile = await run();
    expect(profile.firstName).toBe('Ada');
    expect(profile.email).toBeUndefined();
    expect(identitySchema.safeParse({ ...profile, expires: 0 }).success).toBe(
      false
    );
    subject = 'different';
    await expect(run()).rejects.toThrow('profile mismatch');
    subject = 'person';
    issuedAt -= 720;
    await expect(run()).rejects.toThrow();
    issuedAt += 720;
    await expect(
      run(undefined, { ...flow, nonce: 'previous-request' })
    ).rejects.toThrow('missing nonce');
    nonce = 'wrong';
    await expect(run()).rejects.toThrow('Invalid LinkedIn');
  } finally {
    globalThis.fetch = original;
  }
});

test('both application paths keep referral and type inside the sign-in session', () => {
  for (const type of ['student', 'professional']) {
    const params = new URLSearchParams({ type, r: 'invite-123' });
    const { flow, url } = beginFlow(
      params,
      'client',
      'http://localhost:3000/auth/linkedin'
    );
    const query = new URL(url).searchParams;
    expect(flow.type).toBe(type);
    expect(flow.referral).toBe('invite-123');
    expect(query.get('state')).toBe(flow.state);
    expect(query.has('r')).toBe(false);
    expect(query.has('type')).toBe(false);
  }
});
