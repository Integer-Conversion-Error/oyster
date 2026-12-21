import { createHash, createHmac, randomInt, randomUUID } from 'node:crypto';

import { Email } from '@oyster/types';

import { redis } from '@/infrastructure/redis';
import { deliverEmail } from '@/infrastructure/transactional-email';
import { getNodemailerTransporter } from '@/modules/notifications/shared/email.utils';
import { ENVIRONMENT } from '@/shared/env';

const prefix = 'applicant-email:';
const challengeKey = (id: string) => prefix + 'challenge:' + id;
const grantKey = (id: string) => prefix + 'grant:' + id;

function digest(id: string, code: string) {
  return createHmac('sha256', process.env.SESSION_SECRET!)
    .update(id + ':' + code)
    .digest('hex');
}

async function sendCode(to: string, code: string) {
  const message = {
    to,
    subject: 'Verify your email for TurkStack',
    html: `<h1>TurkStack membership</h1>
      <p>Enter this code in your application to verify your email address.</p>
      <p style="font-size:28px;letter-spacing:4px"><strong>${code}</strong></p>
      <p>This code expires in 10 minutes. If you didn't request it, ignore this email.</p>`,
  };

  if (ENVIRONMENT === 'production') return deliverEmail(message);
  if (ENVIRONMENT !== 'development') throw new Error('Delivery disabled');
  await getNodemailerTransporter().sendMail({
    ...message,
    from: process.env.SMTP_USERNAME,
  });
}

export async function requestApplicantCode(address: string, send = sendCode) {
  const email = Email.parse(address);
  const cooldown =
    prefix + 'cooldown:' + createHash('sha256').update(email).digest('hex');
  const id = randomUUID();

  if (!(await redis.set(cooldown, id, 'EX', 60, 'NX'))) return null;

  const key = challengeKey(id);

  try {
    const bucket = prefix + 'minute:' + Math.floor(Date.now() / 60000);
    const count = await redis.incr(bucket);

    if (count === 1) await redis.expire(bucket, 120);

    if (count > 10) {
      await redis.del(cooldown);

      return null;
    }

    const code = randomInt(1_000_000).toString().padStart(6, '0');

    await redis
      .multi()
      .hset(key, { email, digest: digest(id, code), attempts: 5 })
      .expire(key, 600)
      .exec();
    await send(email, code);

    return id;
  } catch (error) {
    await redis.del(key, cooldown);
    throw error;
  }
}

export function pendingApplicantEmail(id: string) {
  return redis.hget(challengeKey(id), 'email');
}

// Limit guesses and exchange a valid challenge exactly once, even on parallel requests.
// Only the browser that verifies receives the new random grant ID.
export async function verifyApplicantCode(id: string, code: string) {
  const grant = randomUUID();
  const verified = await redis.eval(
    `local email = redis.call('HGET', KEYS[1], 'email')
     if not email then return 0 end
     if redis.call('HGET', KEYS[1], 'digest') ~= ARGV[1] then
       if redis.call('HINCRBY', KEYS[1], 'attempts', -1) <= 0 then
         redis.call('DEL', KEYS[1])
       end
       return 0
     end
     redis.call('DEL', KEYS[1])
     redis.call('SET', KEYS[2], email, 'EX', 3600)
     return 1`,
    2,
    challengeKey(id),
    grantKey(grant),
    digest(id, code)
  );

  return verified === 1 ? grant : null;
}

export function verifiedApplicantEmail(grant: string) {
  return redis.get(grantKey(grant));
}

export function consumeApplicantEmail(grant: string) {
  return redis.getdel(grantKey(grant));
}

export async function clearApplicantEmail(challenge?: string, grant?: string) {
  if (challenge) await redis.del(challengeKey(challenge));
  if (grant) await redis.del(grantKey(grant));
}
