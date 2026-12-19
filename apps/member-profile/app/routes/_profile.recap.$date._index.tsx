import { generatePath, type LoaderFunctionArgs, redirect } from 'react-router';

import { isFeatureFlagEnabled } from '@oyster/core/feature-flags';

import { Route } from '@/shared/constants';

export async function loader({ params }: LoaderFunctionArgs) {
  return redirect(
    generatePath(
      (await isFeatureFlagEnabled('points_page'))
        ? Route['/recap/:date/leaderboard']
        : Route['/recap/:date/resources'],
      {
        date: params.date as string,
      }
    )
  );
}
