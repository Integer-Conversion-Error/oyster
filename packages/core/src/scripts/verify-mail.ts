// bun packages/core/src/scripts/verify-mail.ts
// Exercise production template rendering in a separate process with no delivery.
import { strict as assert } from 'node:assert';

async function main() {
  Object.assign(process.env, {
    ENVIRONMENT: 'production',
    DATABASE_URL: 'postgres://localhost:1/unused',
    EMAIL_PROVIDER: 'resend',
    RESEND_API_KEY: 're_test',
    RESEND_FROM_EMAIL: 'sender@example.org',
    STUDENT_PROFILE_URL: 'https://app.example.org',
  });

  const sent: { to: string[]; subject: string; html: string }[] = [];

  globalThis.fetch = Object.assign(
    async (url: unknown, options?: RequestInit) => {
      assert.equal(url, 'https://api.resend.com/emails');
      assert.equal(options?.method, 'POST');
      sent.push(JSON.parse(String(options?.body)));

      return Response.json({ id: String(sent.length) });
    },
    { preconnect: fetch.preconnect }
  );

  const { resolveFeatures } = await import('../modules/feature-flags/features');
  const { mock } = await import('bun:test');

  mock.module(
    '../modules/feature-flags/queries/is-feature-flag-enabled',
    () => ({
      getFeatures: async () => resolveFeatures([]),
    })
  );
  const { sendEmail } = await import(
    '../modules/notifications/use-cases/send-email'
  );
  const to = 'pilot@example.org';
  const firstName = 'Deniz';

  for (const code of ['314159', '271828']) {
    await sendEmail({
      name: 'one-time-code-sent',
      to,
      data: { firstName, code },
    });
    assert.ok(sent.at(-1)?.html.includes(code));
  }

  await sendEmail({ name: 'application-created', to, data: { firstName } });
  await sendEmail({ name: 'application-accepted', to, data: { firstName } });
  await sendEmail({
    name: 'application-rejected',
    to,
    data: { firstName, reason: 'Fixture reason' },
  });
  assert.equal(sent.length, 5);
  assert.ok(!sent[1]!.html.includes('314159'));
  assert.match(sent[2]!.html, /received your application/);
  assert.match(sent[3]!.html, /accepted to the TurkStack family/);
  assert.match(sent[4]!.html, /Fixture reason/);

  for (const mail of sent) {
    assert.deepEqual(mail.to, [to]);
    assert.ok(mail.html.includes(firstName));
  }

  console.log(
    'Verified five unique sends including a resend and both review outcomes. No network delivery.'
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
