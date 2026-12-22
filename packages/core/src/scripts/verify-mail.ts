// Run in a dedicated Bun process. See docs/how-to-enable-emails.md.
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';

import { type EmailTemplate } from '@oyster/email-templates';

const origin = 'https://pilot.turkstack.invalid';
const sender = 'hello@turkstack.org';
const run = 'TS' + randomUUID().replaceAll('-', '').slice(0, 12);

async function main() {
  const args = process.argv.slice(2);
  const live = args.length === 1 && args[0] === '--deliver';

  assert.ok(live || !args.length);
  const to = live ? process.env.MAIL_PILOT_TO : 'pilot@example.org';

  assert.ok(to && /^[^\s<>,;@]+@[^\s<>,;@]+$/.test(to));
  Object.assign(process.env, {
    ENVIRONMENT: 'production',
    DATABASE_URL: 'postgres://127.0.0.1:1/unused',
    STUDENT_PROFILE_URL: origin,
  });

  const { renderProductionEmail } = await import(
    '../modules/notifications/use-cases/send-email'
  );
  const { resolveFeatures } = await import('../modules/feature-flags/features');
  const { readMailConfig } = await import('../infrastructure/mail-config');
  const { deliverEmail } = await import(
    '../infrastructure/transactional-email'
  );
  const { EmailTemplate } = await import('@oyster/email-templates');
  const config = live
    ? readMailConfig()
    : readMailConfig({
        EMAIL_PROVIDER: 'resend',
        RESEND_FROM_EMAIL: sender,
        RESEND_API_KEY: 're_test',
      });

  assert.ok(
    config.EMAIL_PROVIDER === 'resend' && config.RESEND_FROM_EMAIL === sender
  );

  const firstName = 'Mail pilot';
  const confirm = (digit: string) =>
    origin + '/confirm-application?id=pilot&token=' + digit.repeat(64);
  const cases: EmailTemplate[] = [
    { name: 'one-time-code-sent', to, data: { firstName, code: '314159' } },
    {
      name: 'application-created',
      to,
      data: { firstName, confirmationUrl: confirm('1') },
    },
    {
      name: 'application-created',
      to,
      data: { firstName, confirmationUrl: confirm('2') },
    },
    { name: 'application-accepted', to, data: { firstName } },
    {
      name: 'application-rejected',
      to,
      data: { firstName, reason: 'Test decision only.' },
    },
  ];

  // Validate the entire batch before the first request. Never create real
  // codes, applications or accounts, or include active application links.
  const messages = await Promise.all(
    cases.map(async (input, index) => {
      const mail = await renderProductionEmail(
        EmailTemplate.parse(input),
        async () => resolveFeatures([])
      );

      assert.equal(mail.to, to);
      assert.ok(mail.html.includes(firstName));
      mail.html = mail.html.replace(/<img\b[^>]*>/gi, '');

      for (const match of Array.from(
        mail.html.matchAll(/(?:href|src)="([^"]+)"/gi)
      )) {
        assert.equal(new URL(match[1]!).origin, origin);
      }

      mail.subject = '[TEST ' + run + ' ' + (index + 1) + '/5] ' + mail.subject;
      mail.html = mail.html.replace(
        /<\/head>/i,
        '$&<p>Controlled email test ' +
          run +
          '. No account change. No action needed.</p>'
      );
      assert.ok(mail.html.includes(run));

      return mail;
    })
  );

  assert.match(messages[0]!.html, /314159/);

  for (const i of [1, 2]) {
    assert.ok(
      messages[i]!.html.includes(confirm(String(i)).replace('&', '&amp;'))
    );
  }

  assert.match(messages[3]!.html, /accepted to the TurkStack family/);
  assert.match(messages[4]!.html, /Test decision only/);

  const seen = new Set<string>();

  if (!live) {
    globalThis.fetch = Object.assign(
      async (url: unknown, options?: RequestInit) => {
        assert.equal(url, 'https://api.resend.com/emails');
        assert.equal(options?.method, 'POST');
        const payload = JSON.parse(String(options?.body));

        assert.deepEqual(payload.to, [to]);
        assert.equal(payload.from, 'TurkStack <' + sender + '>');
        assert.ok(!seen.has(payload.subject));
        seen.add(payload.subject);

        return Response.json({ id: String(seen.size) });
      },
      { preconnect: fetch.preconnect }
    );
  }

  console.log(run, live ? 'Resend pilot' : 'Offline pilot');

  for (let i = 0; i < messages.length; i++) {
    if (live && i > 0) await Bun.sleep(1100);
    await deliverEmail(messages[i]!, config);
    console.log(run, i + 1, cases[i]!.name, live ? 'accepted' : 'simulated');
  }

  if (!live) assert.equal(seen.size, 5);
}

main().catch(() => {
  console.error(
    run,
    'Pilot stopped. Check configuration and receipt before any retry.'
  );
  process.exitCode = 1;
});
