import { useFetcher } from 'react-router';

import { useFeatures } from '@oyster/core/feature-flags/ui';
import { type MixpanelEvent, type TrackInput } from '@oyster/core/mixpanel';

export function useMixpanelTracker() {
  const flags = useFeatures();
  const fetcher = useFetcher();

  function trackFromClient<Event extends keyof MixpanelEvent>({
    event,
    properties,
  }: Omit<TrackInput<Event>, 'request' | 'user'>) {
    if (!flags.mixpanel) return;
    fetcher.submit(
      {
        event,
        ...(properties && { properties }),
      },
      {
        action: '/api/mixpanel/track',
        encType: 'application/json',
        method: 'post',
      }
    );
  }

  return {
    trackFromClient,
  };
}
