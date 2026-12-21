import {
  type ActionFunctionArgs,
  data,
  Form,
  type LoaderFunctionArgs,
  redirect,
  useActionData,
  useLoaderData,
} from 'react-router';
import { z } from 'zod';

import { updateMember } from '@oyster/core/member-profile/server';
import { Button, getErrors, validateForm } from '@oyster/ui';

import {
  JoinDirectoryBackButton,
  JoinDirectoryNextButton,
} from '@/routes/_profile.directory.join';
import { communityFields, communityForm } from '@/shared/community';
import { CommunityFields } from '@/shared/components/profile.personal';
import { Route } from '@/shared/constants';
import { getMember } from '@/shared/queries';
import { ensureUserAuthenticated, user } from '@/shared/session.server';

export async function loader({ request }: LoaderFunctionArgs) {
  const session = await ensureUserAuthenticated(request);

  const id = user(session);

  const student = await getMember(id)
    .select(['memleket', 'languagesSpoken', 'turkiyeConnections'])
    .executeTakeFirstOrThrow();

  return {
    student,
  };
}

const UpdatePersonalInformation = z.object({
  ...communityFields,
});

type UpdatePersonalInformation = z.infer<typeof UpdatePersonalInformation>;

export async function action({ request }: ActionFunctionArgs) {
  const session = await ensureUserAuthenticated(request);

  const result = await validateForm(
    await communityForm(request),
    UpdatePersonalInformation
  );

  if (!result.ok) {
    return data(result, { status: 400 });
  }

  await updateMember(user(session), {
    ...result.data,
  });

  return redirect(Route['/directory/join/3']);
}

export default function UpdatePersonalInformationForm() {
  const { student } = useLoaderData<typeof loader>();
  const { errors } = getErrors(useActionData<typeof action>());

  return (
    <Form className="form" method="post">
      <CommunityFields member={student} errors={errors} />

      <Button.Group spacing="between">
        <JoinDirectoryBackButton to={Route['/directory/join/1']} />
        <JoinDirectoryNextButton />
      </Button.Group>
    </Form>
  );
}
