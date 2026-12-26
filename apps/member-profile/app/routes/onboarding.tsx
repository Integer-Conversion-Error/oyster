import { ArrowRight } from 'react-feather';
import {
  type ActionFunctionArgs,
  data,
  Form,
  type LoaderFunctionArgs,
  redirect,
  useActionData,
  useLoaderData,
} from 'react-router';

import { db } from '@oyster/db';
import { MemberStatus } from '@oyster/types';
import { Button, ErrorMessage, Public, Text } from '@oyster/ui';

import { ONBOARDING_FLOW_LAUNCH_DATE, Route } from '@/shared/constants';
import { ENV } from '@/shared/constants.server';
import { ensureUserAuthenticated, user } from '@/shared/session.server';

export async function loader({ request }: LoaderFunctionArgs) {
  const session = await ensureUserAuthenticated(request, {
    message: 'Welcome to TurkStack! Sign in with the email you applied with.',
  });

  const member = await db
    .selectFrom('students')
    .select(['acceptedAt', 'firstName', 'onboardedAt'])
    .where('id', '=', user(session))
    .executeTakeFirstOrThrow();

  if (member.onboardedAt || member.acceptedAt < ONBOARDING_FLOW_LAUNCH_DATE) {
    return redirect(Route['/home']);
  }

  return { firstName: member.firstName };
}

export async function action({ request }: ActionFunctionArgs) {
  const session = await ensureUserAuthenticated(request);

  if (request.method !== 'POST') throw new Response(null, { status: 405 });

  if (
    request.headers.get('Origin') !== new URL(ENV.STUDENT_PROFILE_URL).origin
  ) {
    throw new Response(null, { status: 403 });
  }

  // The member has already proved inbox access by signing in. Check that the
  // account still has a sign-in address. Never take identity from this form.
  const memberId = user(session);
  const email = await db
    .selectFrom('studentEmails')
    .select('email')
    .where('studentId', '=', memberId)
    .where('deletedAt', 'is', null)
    .executeTakeFirst();

  if (!email) {
    return data(
      {
        error:
          'No email is linked to your account. Please contact hello@turkstack.org.',
      },
      { status: 400 }
    );
  }

  const completed = await db
    .updateTable('students')
    .set({ onboardedAt: new Date() })
    .where('id', '=', memberId)
    .where('status', '=', MemberStatus.ACTIVE)
    .where('acceptedAt', '>=', ONBOARDING_FLOW_LAUNCH_DATE)
    .where('onboardedAt', 'is', null)
    .returning('id')
    .executeTakeFirst();

  return redirect(completed ? `${Route['/home']}?new=1` : Route['/home']);
}

export default function OnboardingPage() {
  const { firstName } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();

  return (
    <Public.Layout>
      <Public.Content>
        <Text variant="2xl" weight="500">
          Welcome to TurkStack, {firstName}! 🎉
        </Text>
        <Text color="gray-500">
          Your membership is ready. You can add a city, a backup email and other
          details in Profile whenever you like.
        </Text>
        <Form method="post">
          <ErrorMessage>{result?.error}</ErrorMessage>
          <Button.Submit fill>
            Go to dashboard <ArrowRight className="size-5" />
          </Button.Submit>
        </Form>
      </Public.Content>
    </Public.Layout>
  );
}
