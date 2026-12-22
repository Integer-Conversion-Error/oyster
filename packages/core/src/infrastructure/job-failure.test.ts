import { expect, test } from 'bun:test';

import { jobFailure } from './job-failure';

test('email failures report the service without any message or provider payload', () => {
  const secret = 'test@example.invalid 314159 /confirm-application?token=dummy';
  const [error, context] = jobFailure(new Error(secret), {
    name: 'notification.email.send',
    data: { body: secret },
    id: secret,
    queueName: secret,
  });

  expect(String(error)).toBe('Error: Email delivery failed.');
  expect(context).toEqual({
    jobName: 'notification.email.send',
    queueName: 'notification',
  });
});

test('other worker errors retain their existing context', () => {
  const error = new Error('failed');
  const [reported, context] = jobFailure(error, {
    name: 'maintenance',
    data: { retry: true },
    id: '42',
    queueName: 'system',
  });

  expect(reported).toBe(error);
  expect(context.jobData).toEqual({ retry: true });
  expect(context.jobId).toBe('42');
});
