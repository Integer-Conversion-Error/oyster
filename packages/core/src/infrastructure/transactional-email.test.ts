import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test';

import { readMailConfig } from './mail-config';
import * as sentry from './sentry';
import { deliverEmail, hasEmailBounced } from './transactional-email';

const sender = 'hello@example.org';
const resend = readMailConfig({
  EMAIL_PROVIDER: 'resend',
  RESEND_FROM_EMAIL: sender,
  RESEND_API_KEY: 're_test',
});
const message = {
  to: 'recipient@example.org',
  subject: 'Sign in',
  html: '<p>123456</p>',
};

const original = process.env.EMAIL_PROVIDER;

afterEach(() => {
  if (original === undefined) delete process.env.EMAIL_PROVIDER;
  else process.env.EMAIL_PROVIDER = original;
  mockFetch.mockRestore();
});

// Only mock calls, not Bun's fetch.preconnect extension. Rejected promises
// must be created at call time on the Bun version in the production image.
const http: {
  fetch: (...args: Parameters<typeof fetch>) => ReturnType<typeof fetch>;
} = globalThis;
const interceptFetch = () =>
  spyOn(http, 'fetch').mockImplementation(async () => {
    throw new Error('Unexpected network call');
  });
let mockFetch: ReturnType<typeof interceptFetch>;

// The database test preload restores every spy after each test.
beforeEach(() => {
  mockFetch = interceptFetch();
});

test('Resend accepts a single recipient, HTML, replies and attachments', async () => {
  mockFetch.mockResolvedValueOnce(Response.json({ id: 'accepted' }));
  await deliverEmail(
    {
      ...message,
      attachments: [
        { name: 'a.pdf', content: 'YWJj', contentType: 'application/pdf' },
      ],
    },
    resend
  );
  const [url, init] = mockFetch.mock.calls[0]!;

  expect(url).toBe('https://api.resend.com/emails');
  expect(init?.method).toBe('POST');
  expect(new Headers(init?.headers).get('Authorization')).toBe(
    'Bearer re_test'
  );
  expect(JSON.parse(String(init?.body))).toEqual({
    from: 'TurkStack <hello@example.org>',
    reply_to: sender,
    to: [message.to],
    subject: message.subject,
    html: message.html,
    attachments: [
      { filename: 'a.pdf', content: 'YWJj', content_type: 'application/pdf' },
    ],
  });
});

test('errors, timeouts and malformed results fail without exposing codes or trying a different provider', async () => {
  mockFetch
    .mockResolvedValueOnce(
      Response.json({ message: message.html }, { status: 429 })
    )
    .mockImplementationOnce(async () => {
      throw new Error(message.html);
    })
    .mockResolvedValueOnce(new Response('bad JSON'))
    .mockResolvedValueOnce(Response.json({}));

  for (let i = 0; i < 4; i++) {
    await expect(deliverEmail(message, resend)).rejects.toThrow(
      'Email delivery failed. Please try again later.'
    );
  }

  expect(mockFetch).toHaveBeenCalledTimes(4);
});

test('Resend relies on provider suppression without sharing applicants with Postmark', async () => {
  process.env.EMAIL_PROVIDER = 'resend';
  expect(await hasEmailBounced(message.to)).toBeNull();
  expect(mockFetch).not.toHaveBeenCalled();
});

test('Postmark remains available with existing settings and invalid selections fail closed', async () => {
  const legacy = {
    POSTMARK_FROM_EMAIL: sender,
    POSTMARK_API_TOKEN: 'test-token',
  };

  expect(() =>
    readMailConfig({ ...legacy, EMAIL_PROVIDER: 'resend' })
  ).toThrow();
  expect(() =>
    readMailConfig({ ...legacy, EMAIL_PROVIDER: 'unknown' })
  ).toThrow();
  mockFetch.mockResolvedValueOnce(Response.json({ ErrorCode: 0 }));
  await deliverEmail(message, readMailConfig(legacy));
  expect(mockFetch.mock.calls[0]?.[0]).toBe(
    'https://api.postmarkapp.com/email'
  );
});

test('a failed Resend delivery does not replay on explicit Postmark rollback', async () => {
  mockFetch
    .mockResolvedValueOnce(Response.json({}, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ ErrorCode: 0 }));
  await expect(deliverEmail(message, resend)).rejects.toThrow(
    'Email delivery failed'
  );
  expect(mockFetch).toHaveBeenCalledTimes(1);

  const rollback = readMailConfig({
    EMAIL_PROVIDER: 'postmark',
    POSTMARK_FROM_EMAIL: sender,
    POSTMARK_API_TOKEN: 'fake',
  });

  await deliverEmail({ ...message, subject: 'Fresh message' }, rollback);
  expect(mockFetch).toHaveBeenCalledTimes(2);
  const [target, init] = mockFetch.mock.calls[1]!;

  expect(target).toBe('https://api.postmarkapp.com/email');
  expect(JSON.parse(String(init?.body)).Subject).toBe('Fresh message');
});

test('Postmark rollback keeps response bodies, addresses and request errors out of reports', async () => {
  const reports = spyOn(sentry, 'reportException').mockImplementation(() => {});
  const privateData = 'qa@example.org /confirm-application?token=private';
  const rollback = readMailConfig({
    EMAIL_PROVIDER: 'postmark',
    POSTMARK_FROM_EMAIL: sender,
    POSTMARK_API_TOKEN: 'fake',
  });

  process.env.EMAIL_PROVIDER = 'postmark';

  try {
    mockFetch
      .mockResolvedValueOnce(
        Response.json({ message: privateData }, { status: 503 })
      )
      .mockResolvedValueOnce(Response.json({ message: privateData }))
      .mockImplementationOnce(async () => {
        throw new Error(privateData);
      })
      .mockImplementationOnce(async () => {
        throw new Error(privateData);
      });

    for (let i = 0; i < 3; i++) {
      expect(await hasEmailBounced(message.to)).toBeNull();
    }

    await expect(deliverEmail(message, rollback)).rejects.toThrow(
      'Email delivery failed'
    );
    expect(mockFetch).toHaveBeenCalledTimes(4);

    for (const [, init] of mockFetch.mock.calls) {
      expect(init?.redirect).toBe('error');
      expect(init?.signal).toBeDefined();
    }

    expect(reports.mock.calls.length).toBeGreaterThanOrEqual(3);

    for (const [error, context] of reports.mock.calls) {
      const log = String(error) + JSON.stringify(context);

      expect(log).not.toContain(privateData);
      expect(log).not.toContain(message.to);
    }
  } finally {
    reports.mockRestore();
  }
});
