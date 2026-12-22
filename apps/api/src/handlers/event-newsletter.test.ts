import { describe, expect, test } from 'bun:test';

import { handleEventNewsletter } from './event-newsletter';

function request(body: unknown, origin = 'https://turkstack.org') {
  return new Request('https://api.turkstack.org/public/events/newsletter', {
    method: 'POST',
    headers: { origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const signup = {
  action: 'subscribe',
  email: ' Test@Example.com ',
  language: 'tr',
};

describe('event newsletter', () => {
  test('normalizes the address and preserves the signup language', async () => {
    let received: unknown;
    const response = await handleEventNewsletter(
      request(signup),
      async (input) => {
        received = input;

        return 'requested';
      }
    );

    expect(received).toEqual({ ...signup, email: 'test@example.com' });
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(
      'https://turkstack.org'
    );
    expect(await response.json()).toEqual({ result: 'requested' });
  });
  test('rejects foreign origins and malformed input before touching storage', async () => {
    const never = async (): Promise<never> => {
      throw new Error('Unexpected request');
    };

    expect(
      (
        await handleEventNewsletter(
          request(signup, 'https://not-turkstack.org'),
          never
        )
      ).status
    ).toBe(403);

    for (const bad of [
      { ...signup, email: 'invalid' },
      { ...signup, language: 'xx' },
      { action: 'confirm' },
      { action: 'unsubscribe', token: 'wrong' },
    ]) {
      expect((await handleEventNewsletter(request(bad), never)).status).toBe(
        400
      );
    }
  });
  test('enforces the byte limit even without a declared content length', async () => {
    const oversized = request({ ...signup, padding: 'ü'.repeat(1050) });

    oversized.headers.delete('content-length');
    let calls = 0;
    const response = await handleEventNewsletter(oversized, async () => {
      calls++;

      return 'requested';
    });

    expect(response.status).toBe(413);
    expect(calls).toBe(0);
  });

  test('reports stale links, throttling and delivery failures without exposing provider details', async () => {
    const expired = await handleEventNewsletter(
      request({ action: 'confirm', token: crypto.randomUUID() }),
      async () => 'expired'
    );

    expect(expired.status).toBe(410);
    const limited = await handleEventNewsletter(
      request(signup),
      async () => 'limited'
    );

    expect(limited.status).toBe(429);
    const failure = await handleEventNewsletter(request(signup), async () => {
      throw new Error('sensitive');
    });

    expect(failure.status).toBe(503);
    expect(await failure.json()).toEqual({ result: 'unavailable' });
  });
});
