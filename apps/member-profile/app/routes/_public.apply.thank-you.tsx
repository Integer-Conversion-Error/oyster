import { data, type LoaderFunctionArgs, useLoaderData } from 'react-router';

import { Text } from '@oyster/ui';

import { commitSession, getSession } from '@/shared/session.server';

export async function loader({ request }: LoaderFunctionArgs) {
  const session = await getSession(request);

  const email = session.get('email');

  return data(
    { email },
    {
      headers: {
        'Set-Cookie': await commitSession(session),
      },
    }
  );
}

export default function ThankYou() {
  const { email } = useLoaderData<typeof loader>();

  return (
    <Text>
      Thanks for applying to TurkStack! Our team will review your application.
      {email && (
        <>
          {' '}
          We’ll send an update to <span className="font-bold">{email}</span>.
        </>
      )}
    </Text>
  );
}
