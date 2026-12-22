import { sql } from 'kysely';
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';

import { db } from '@oyster/db';

import { redis } from '@/infrastructure/redis';
import { deliverEmail } from '@/infrastructure/transactional-email';
import { getNodemailerTransporter } from '@/modules/notifications/shared/email.utils';

export const NewsletterRequest = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('subscribe'),
    email: z.string().trim().toLowerCase().max(254).email(),
    language: z.enum(['en', 'tr']),
  }),
  z.object({ action: z.literal('confirm'), token: z.string().uuid() }),
  z.object({ action: z.literal('unsubscribe'), token: z.string().uuid() }),
]);

type Mail = { to: string; subject: string; html: string };

function cooldownKey(email: string) {
  return 'event-newsletter:' + createHash('sha256').update(email).digest('hex');
}

async function sendMail(mail: Mail) {
  if (process.env.ENVIRONMENT === 'production') return deliverEmail(mail);
  if (process.env.ENVIRONMENT !== 'development')
    throw new Error('Mail disabled');
  await getNodemailerTransporter().sendMail(mail);
}

// Only rows with a confirmed_at timestamp are eligible for announcements.
export async function updateNewsletter(
  input: z.infer<typeof NewsletterRequest>,
  origin: string,
  send: (mail: Mail) => Promise<void> = sendMail
) {
  if (input.action === 'unsubscribe') {
    const { rows } = await sql<{ email: string }>`
      delete from event_newsletter where unsubscribe_token = ${input.token}
      returning email
    `.execute(db);

    // A stale link must not clear the cooldown on a later subscription.
    // The database deletion is authoritative even if Redis is unavailable.
    if (rows[0]) await redis.del(cooldownKey(rows[0].email)).catch(() => {});

    return 'unsubscribed';
  }

  if (input.action === 'confirm') {
    const result = await sql`
      update event_newsletter set confirmed_at = now(), confirmation_token = null
      where confirmation_token = ${input.token} and confirmed_at is null
        and requested_at > now() - interval '1 day'
      returning email
    `.execute(db);

    return result.rows.length ? 'confirmed' : 'expired';
  }

  const { email, language } = input;
  const tr = language === 'tr';
  const key = cooldownKey(email);

  // Limit repeated requests independently of whether the address is subscribed.
  if (!(await redis.set(key, '1', 'EX', 300, 'NX'))) return 'requested';

  try {
    const window = 'event-newsletter:minute:' + Math.floor(Date.now() / 60000);
    const count = await redis.incr(window);

    if (count === 1) await redis.expire(window, 120);

    if (count > 10) {
      await redis.del(key);

      return 'limited';
    }

    await sql`delete from event_newsletter
      where confirmed_at is null and requested_at <= now() - interval '1 day'`.execute(
      db
    );
    // A repeat request must never change an existing subscription or invalidate
    // a previously delivered link. Only the inbox owner can change its state.
    const {
      rows: [row],
    } = await sql<{
      confirmationToken: string | null;
      unsubscribeToken: string;
    }>`
      insert into event_newsletter (email, language, confirmation_token, unsubscribe_token)
      values (${email}, ${language}, ${randomUUID()}, ${randomUUID()})
      on conflict (email) do update set email = excluded.email
      returning confirmation_token, unsubscribe_token
    `.execute(db);

    const url = origin + (tr ? '/tr/events/' : '/events/');
    const confirm = row.confirmationToken;
    const subject = tr
      ? confirm
        ? 'TurkStack etkinlik bültenini onaylayın'
        : 'TurkStack etkinlik aboneliğiniz'
      : confirm
        ? 'Confirm your TurkStack event subscription'
        : 'Your TurkStack event subscription';
    const intro = confirm
      ? tr
        ? 'Yeni bir etkinlik duyurduğumuzda e-posta almak için aboneliğinizi onaylayın.'
        : 'Confirm your subscription to get an email when we announce a new TurkStack event.'
      : tr
        ? 'Etkinlik bültenimize zaten abonesiniz.'
        : 'You’re already subscribed to TurkStack event announcements.';
    const button = tr ? 'Aboneliği onayla' : 'Confirm subscription';
    const note = tr
      ? 'Bu isteği siz yapmadıysanız bu e-postayı yok sayabilirsiniz.'
      : 'If you didn’t request this, you can ignore this email.';

    await send({
      to: email,
      subject,
      html: `<h1>TurkStack</h1><p>${intro}</p>
      ${confirm ? `<p><a href="${url}#confirm=${confirm}">${button}</a></p>` : ''}
      <p>${note}</p>
      <p><a href="${url}#unsubscribe=${row.unsubscribeToken}">${tr ? 'Abonelikten çık' : 'Unsubscribe'}</a></p>`,
    });

    return 'requested';
  } catch (error) {
    await redis.del(key);
    throw error;
  }
}
