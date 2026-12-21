import { afterAll, beforeAll, expect, test } from 'bun:test';
import { randomUUID } from 'node:crypto';

import { redis } from '@/infrastructure/redis';
import {
  clearApplicantEmail,
  consumeApplicantEmail,
  pendingApplicantEmail,
  requestApplicantCode,
  verifiedApplicantEmail,
  verifyApplicantCode,
} from './applicant-email';

const secret = process.env.SESSION_SECRET;

beforeAll(() => {
  process.env.SESSION_SECRET = randomUUID();
});
afterAll(() => {
  if (secret === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = secret;
});

async function send() {
  const email = randomUUID() + '@example.org';
  let code = '';
  const id = await requestApplicantCode(
    email.toUpperCase(),
    async (to, value) => {
      expect(to).toBe(email);
      code = value;
    }
  );

  expect(id).toBeTruthy();
  expect(code).toMatch(/^\d{6}$/);

  return { email, code, id: id! };
}

test('only one verifier and one application can use the same proof', async () => {
  const { email, id, code } = await send();

  expect(await pendingApplicantEmail(id)).toBe(email);
  expect(await verifiedApplicantEmail(id)).toBeNull();
  expect(await verifyApplicantCode(randomUUID(), code)).toBeNull();
  const grants = await Promise.all([
    verifyApplicantCode(id, code),
    verifyApplicantCode(id, code),
  ]);

  expect(grants.filter(Boolean)).toHaveLength(1);
  const grant = grants.find(Boolean)!;

  expect(await pendingApplicantEmail(id)).toBeNull();
  expect(await verifiedApplicantEmail(grant)).toBe(email);
  const addresses = await Promise.all([
    consumeApplicantEmail(grant),
    consumeApplicantEmail(grant),
  ]);

  expect(addresses.filter(Boolean)).toEqual([email]);
  expect(await verifiedApplicantEmail(grant)).toBeNull();
});

test('cooldown and five wrong attempts limit repeated requests', async () => {
  const { email, id, code } = await send();

  expect(
    await requestApplicantCode(email, async () => {
      throw new Error('unexpected send');
    })
  ).toBeNull();
  const wrong = code === '000000' ? '111111' : '000000';

  for (let attempt = 0; attempt < 5; attempt++) {
    expect(await verifyApplicantCode(id, wrong)).toBeNull();
  }

  expect(await verifyApplicantCode(id, code)).toBeNull();
});

test('expiration, changing addresses and signing out invalidate the proof', async () => {
  const first = await send();
  const key = 'applicant-email:challenge:' + first.id;

  expect(await redis.ttl(key)).toBeGreaterThan(590);
  await redis.expire(key, 0);
  expect(await verifyApplicantCode(first.id, first.code)).toBeNull();

  const next = await send();
  const grant = await verifyApplicantCode(next.id, next.code);

  expect(grant).toBeTruthy();
  const pending = await send();

  await clearApplicantEmail(pending.id, grant!);
  expect(await verifyApplicantCode(pending.id, pending.code)).toBeNull();
  expect(await consumeApplicantEmail(grant!)).toBeNull();
});

test('a delivery failure leaves the address available for a retry', async () => {
  const email = randomUUID() + '@example.org';

  await expect(
    requestApplicantCode(email, async () => {
      throw new Error('mail unavailable');
    })
  ).rejects.toThrow('mail unavailable');
  const id = await requestApplicantCode(email, async () => {});

  expect(id).toBeTruthy();
  await clearApplicantEmail(id!);
});
