import { useRouteLoaderData } from 'react-router';

import { type Features } from './features';

export function useFeatures() {
  return useRouteLoaderData<{ features: Features }>('root')!.features;
}
