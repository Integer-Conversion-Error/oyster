import * as Sentry from '@sentry/bun';

import { listPublicEvents } from '@oyster/core/events';

import { BunResponse } from '../shared/bun-response';

export async function handlePublicEvents() {
  // The landing page is static and served from a different origin. Only
  // this anonymous, read-only feed allows cross-origin reads.
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
  };

  try {
    const events = await listPublicEvents();

    return BunResponse.json({ events }, { headers });
  } catch (error) {
    Sentry.captureException(error);

    return BunResponse.json(
      { message: 'The calendar is temporarily unavailable.' },
      { headers, status: 503 }
    );
  }
}
