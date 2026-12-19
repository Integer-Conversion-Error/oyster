import { Outlet, useLoaderData } from 'react-router';

import { isFeatureFlagEnabled } from '@oyster/core/member-profile/server';
import { Public, Text } from '@oyster/ui';

export async function loader() {
  const isApplicationOpen = await isFeatureFlagEnabled('family_application');

  return {
    isApplicationOpen,
  };
}

export default function ApplicationLayout() {
  const { isApplicationOpen } = useLoaderData<typeof loader>();

  return (
    <Public.Content layout="lg">
      <Text color="primary" variant="2xl" weight="600">
        TurkStack Membership Application
      </Text>

      {isApplicationOpen ? (
        <Outlet />
      ) : (
        <Text>
          Applications are temporarily closed. Please check back soon.
        </Text>
      )}
    </Public.Content>
  );
}
