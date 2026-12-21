import { data, type LoaderFunctionArgs, useLoaderData } from 'react-router';

import { ErrorMessage, Login } from '@oyster/ui';

import { Route } from '@/shared/constants';
import { ENV } from '@/shared/constants.server';
import { commitSession, getSession } from '@/shared/session.server';

export async function loader({ request }: LoaderFunctionArgs) {
  const session = await getSession(request);

  const googleAuthUri =
    ENV.GOOGLE_CLIENT_ID && ENV.GOOGLE_CLIENT_SECRET
      ? new URL('/auth/google', ENV.ADMIN_DASHBOARD_URL).href
      : null;

  // When a user tries to login via third-party, we'll need to display an error
  // message if they aren't properly authenticated or authorized.
  const error = session.get('error');

  return data(
    {
      error,
      googleAuthUri,
    },
    {
      headers: {
        'Set-Cookie': await commitSession(session),
      },
    }
  );
}

export default function LoginPage() {
  const { error, googleAuthUri } = useLoaderData<typeof loader>();

  return (
    <Login.ButtonGroup>
      {!!googleAuthUri && <Login.GoogleButton href={googleAuthUri} />}
      <Login.OtpButton href={Route['/login/otp/send']} />

      {error && (
        <div className="mt-4">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
    </Login.ButtonGroup>
  );
}
