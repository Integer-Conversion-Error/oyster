import { db } from '@oyster/db';

import {
  type FeatureFlagName,
  type Features,
  resolveFeatures,
} from '../features';

// Parallel route loaders and batches of jobs can share an in-flight read.
// Do not cache a stale decision once the query finishes.
let pending: Promise<Features> | undefined;

export function getFeatures(): Promise<Features> {
  pending ??= db
    .selectFrom('featureFlags')
    .select(['name', 'enabled'])
    .execute()
    .then(resolveFeatures)
    .finally(() => {
      pending = undefined;
    });

  return pending;
}

export async function isFeatureFlagEnabled(name: FeatureFlagName) {
  return (await getFeatures())[name];
}

export async function requireFeature(name: FeatureFlagName) {
  if (!(await isFeatureFlagEnabled(name))) {
    throw new Response('Not Found', { status: 404 });
  }
}

// Route middleware also covers child actions, fetchers and direct requests.
export function featureMiddleware(name: FeatureFlagName) {
  return [
    async () => {
      await requireFeature(name);
    },
  ];
}
