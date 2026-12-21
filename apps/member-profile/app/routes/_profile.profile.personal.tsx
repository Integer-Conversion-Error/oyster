import { sql } from 'kysely';
import {
  type ActionFunctionArgs,
  data,
  Form,
  type LoaderFunctionArgs,
  useActionData,
  useLoaderData,
} from 'react-router';
import { z } from 'zod';

import { updateMember } from '@oyster/core/member-profile/server';
import { ISO8601Date, nullableField, Student } from '@oyster/types';
import {
  Button,
  Divider,
  getErrors,
  InputField,
  validateForm,
} from '@oyster/ui';

import { communityFields, communityForm } from '@/shared/community';
import {
  ProfileHeader,
  ProfileSection,
  ProfileTitle,
} from '@/shared/components/profile';
import {
  BirthdateField,
  BirthdateNotificationField,
  CommunityFields,
  GenderField,
} from '@/shared/components/profile.personal';
import { getMember } from '@/shared/queries';
import {
  commitSession,
  ensureUserAuthenticated,
  toast,
  user,
} from '@/shared/session.server';

export async function loader({ request }: LoaderFunctionArgs) {
  const session = await ensureUserAuthenticated(request);

  const id = user(session);

  const student = await getMember(id)
    .select([
      sql<string>`to_char(birthdate, 'YYYY-MM-DD')`.as('birthdate'),
      'birthdateNotification',
      'gender',
      'genderPronouns',
      'memleket',
      'languagesSpoken',
      'turkiyeConnections',
    ])
    .executeTakeFirstOrThrow();

  return {
    student,
  };
}

const UpdatePersonalInformation = Student.pick({
  gender: true,
}).extend({
  birthdate: nullableField(ISO8601Date.nullable()),
  birthdateNotification: z.preprocess((value) => value === '1', z.boolean()),
  ...communityFields,
  genderPronouns: nullableField(Student.shape.genderPronouns),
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

  toast(session, {
    message: 'Updated!',
  });

  return data(
    { error: '' },
    {
      headers: {
        'Set-Cookie': await commitSession(session),
      },
    }
  );
}

const keys = UpdatePersonalInformation.keyof().enum;

export default function UpdatePersonalInformationForm() {
  const { student } = useLoaderData<typeof loader>();
  const { errors } = getErrors(useActionData<typeof action>());

  return (
    <ProfileSection>
      <ProfileHeader>
        <ProfileTitle>Personal</ProfileTitle>
      </ProfileHeader>

      <Form className="form" method="post">
        <GenderField
          defaultValue={student.gender}
          error={errors.gender}
          name={keys.gender}
        />
        <InputField
          defaultValue={student.genderPronouns || undefined}
          description="Let others know how to refer to you."
          error={errors.genderPronouns}
          name={keys.genderPronouns}
          label="Pronouns"
          placeholder="ex: she/her/hers"
        />

        <Divider />

        <BirthdateField
          defaultValue={student.birthdate || undefined}
          error={errors.birthdate}
          name={keys.birthdate}
        />
        <BirthdateNotificationField
          defaultValue={student.birthdateNotification}
          error={errors.birthdateNotification}
          name={keys.birthdateNotification}
        />

        <Divider />

        <CommunityFields member={student} errors={errors} />

        <Button.Group>
          <Button.Submit>Save</Button.Submit>
        </Button.Group>
      </Form>
    </ProfileSection>
  );
}
