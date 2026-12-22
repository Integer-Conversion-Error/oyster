import {
  NewsletterRequest,
  updateNewsletter,
} from '@oyster/core/events/newsletter';

import { BunResponse } from '../shared/bun-response';

const maxBytes = 2048;

export async function handleEventNewsletter(
  request: Request,
  update = updateNewsletter
) {
  const origin = request.headers.get('origin') || '';
  const local =
    process.env.ENVIRONMENT === 'development' &&
    /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin);

  if (
    !local &&
    !['https://turkstack.org', 'https://www.turkstack.org'].includes(origin)
  ) {
    return new BunResponse(null, { status: 403 });
  }

  const headers = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };

  if (request.method === 'OPTIONS')
    return new BunResponse(null, { status: 204, headers });
  const reply = (status: number, result: string) =>
    BunResponse.json({ result }, { status, headers });

  if (request.method !== 'POST') return reply(405, 'invalid');
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json')
    return reply(415, 'invalid');
  if (Number(request.headers.get('content-length')) > maxBytes)
    return reply(413, 'invalid');
  const reader = request.body?.getReader();

  if (!reader) return reply(400, 'invalid');

  // Chunked requests can arrive without Content-Length.
  const buffer = new Uint8Array(maxBytes);
  let offset = 0;
  let body: unknown;

  try {
    for (
      let chunk = await reader.read();
      !chunk.done;
      chunk = await reader.read()
    ) {
      const { value } = chunk;

      if (value.byteLength > maxBytes - offset) {
        await reader.cancel().catch(() => {});

        return reply(413, 'invalid');
      }

      buffer.set(value, offset);
      offset += value.byteLength;
    }

    body = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(
        buffer.subarray(0, offset)
      )
    );
  } catch {
    return reply(400, 'invalid');
  } finally {
    reader.releaseLock();
  }

  const input = NewsletterRequest.safeParse(body);

  if (!input.success) return reply(400, 'invalid');

  try {
    const result = await update(input.data, origin);

    if (result === 'limited') return reply(429, result);
    if (result === 'expired') return reply(410, result);

    return reply(200, result);
  } catch {
    return reply(503, 'unavailable');
  }
}
