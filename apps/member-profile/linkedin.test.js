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
  const run = (params = { state: flow.state, code: 'mock' }) =>
    finishFlow(new URLSearchParams(params), flow, 'client', 'local', callback);
  await expect(run({ state: 'wrong', code: 'mock' })).rejects.toThrow();
  await expect(run({ state: flow.state, code: '' })).rejects.toThrow();
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const key = await exportJWK(publicKey);
  let subject = 'person',
    nonce = flow.nonce;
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
          .setIssuedAt()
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
    nonce = 'wrong';
    await expect(run()).rejects.toThrow('Invalid LinkedIn');
  } finally {
    globalThis.fetch = original;
  }
});
