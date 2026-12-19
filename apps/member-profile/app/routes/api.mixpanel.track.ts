import { type ActionFunctionArgs } from 'react-router';

import { featureMiddleware } from '@oyster/core/feature-flags';
import { track } from '@oyster/core/mixpanel';

import { getSession, user } from '@/shared/session.server';

export async function action({ request }: ActionFunctionArgs) {
  const session = await getSession(request);

  const data = await request.json();

  track({
    event: data.event,
    properties: data.properties,
    request,
    user: user(session),
  });

  return null;
}

export const unstable_middleware = featureMiddleware('mixpanel');
