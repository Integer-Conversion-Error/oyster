import { useState } from 'react';
import {
  type ActionFunctionArgs,
  data,
  Form,
  type LoaderFunctionArgs,
  type MetaFunction,
  redirect,
  useActionData,
  useFetcher,
  useLoaderData,
} from 'react-router';
import { type z } from 'zod';

import { apply } from '@oyster/core/applications';
import { ApplicantType } from '@oyster/core/applications/types';
import {
  Application,
  ApplicationFields,
  ApplyInput,
} from '@oyster/core/applications/ui';
import { isFeatureFlagEnabled } from '@oyster/core/member-profile/server';
import { buildMeta } from '@oyster/core/react-router';
import { getReferral } from '@oyster/core/referrals';
import {
  Button,
  Checkbox,
  ErrorMessage,
  Field,
  getErrors,
  Input,
  Link,
  Login,
  Text,
  type TextProps,
} from '@oyster/ui';

import type { loader as universityLoader } from '@/routes/university-domain';
import { Route } from '@/shared/constants';
import { ENV } from '@/shared/constants.server';
import { identitySchema } from '@/shared/linkedin.server';
import { commitSession, getSession } from '@/shared/session.server';

export const meta: MetaFunction = () => {
  return buildMeta({
    description: `Join TurkStack, a community for people in tech with ties to Türkiye.`,
    image: '/images/og_apply.jpg',
    title: 'Apply to TurkStack',
  });
};

function applicationReferral(params: URLSearchParams) {
  const id = params.get('r');

  return id && id.length <= 128 ? id : undefined;
}

export async function loader({ request }: LoaderFunctionArgs) {
  const { searchParams } = new URL(request.url);
  const type = ApplicantType.safeParse(searchParams.get('type')).data;
  const referralId = applicationReferral(searchParams);

  // The parent hides the form when applications close, but this loader
  // still runs. Keep the sign-in URL and any prefilled email out of its data.
  const enabled =
    type &&
    ENV.LINKEDIN_CLIENT_ID &&
    ENV.LINKEDIN_CLIENT_SECRET &&
    (await isFeatureFlagEnabled('family_application'));
  const identity = enabled
    ? identitySchema.safeParse(
        (await getSession(request)).get('linkedinIdentity')
      ).data
    : undefined;
  const referral =
    identity && referralId
      ? await getReferral({
          select: ['email'],
          where: { id: referralId, status: 'sent' },
        })
      : undefined;

  const query = new URLSearchParams({ start: '1', type: type ?? '' });

  if (referralId) query.set('r', referralId);

  return {
    type,
    email:
      referral?.email ??
      (type === 'professional' ? identity?.email : undefined),
    isLinkedInAuthenticated: !!identity,
    linkedInAuthUri: enabled ? '/auth/linkedin?' + query : null,
    retry: searchParams.has('linkedin'),
  };
}

export async function action({ request }: ActionFunctionArgs) {
  if (!(await isFeatureFlagEnabled('family_application')))
    throw new Response('Applications are closed.', { status: 403 });
  const { searchParams } = new URL(request.url);
  const applicantType = ApplicantType.safeParse(searchParams.get('type'));

  if (!applicantType.success)
    throw new Response('Choose Student or Professional.', { status: 400 });
  const session = await getSession(request);
  const linkedInInfo = identitySchema.safeParse(
    session.get('linkedinIdentity')
  ).data;

  if (!linkedInInfo) {
    return data(
      { error: 'Please refresh the page and log in with LinkedIn again.' },
      { status: 401 }
    );
  }

  const form = await request.formData();

  form.set('firstName', linkedInInfo.firstName);
  form.set('lastName', linkedInInfo.lastName);

  const result = ApplyInput.safeParse({
    ...Object.fromEntries(form),
    applicantType: applicantType.data,
    referralId: applicationReferral(searchParams),
    otherDemographics: form.getAll('otherDemographics'),
  });

  if (!result.success) {
    const errors: Partial<
      Record<keyof z.input<typeof ApplicationFields>, string>
    > = {};

    for (const issue of result.error.issues) {
      const key = issue.path[0] as keyof typeof errors;

      errors[key] ??= issue.message;
    }

    return data(
      { error: 'Please fix the issues above.', errors },
      { status: 400 }
    );
  }

  try {
    await apply(result.data);

    session.unset('linkedinIdentity');
    session.flash('email', result.data.email);

    return redirect(Route['/apply/thank-you'], {
      headers: {
        'Set-Cookie': await commitSession(session),
      },
    });
  } catch (e) {
    return data({ error: (e as Error).message }, { status: 500 });
  }
}

const keys = ApplicationFields.keyof().enum;

export default function ApplicationPage() {
  const { isLinkedInAuthenticated } = useLoaderData<typeof loader>();

  return (
    <>
      <div className="mb-8 flex flex-col gap-4">
        <Text color="gray-500">
          TurkStack connects people in tech across Türkiye and the Turkish
          diaspora. You can join at any career stage, with or without a degree.
        </Text>
      </div>

      {isLinkedInAuthenticated ? (
        <ApplicationForm />
      ) : (
        <LinkedInAuthentication />
      )}
    </>
  );
}

function LinkedInAuthentication() {
  const { linkedInAuthUri, retry } = useLoaderData<typeof loader>();

  if (!linkedInAuthUri) {
    return (
      <Text>LinkedIn sign-in is unavailable. Please try again later.</Text>
    );
  }

  return (
    <div className="flex w-full flex-col items-center justify-center gap-4 rounded-xl border border-gray-100 p-8">
      <Text color="gray-500">
        {retry
          ? 'LinkedIn sign-in did not finish. Please try again in the same browser.'
          : 'Sign in with LinkedIn to share your name and email for your application.'}
      </Text>

      <Login.LinkedInButton href={linkedInAuthUri} />
      <Text>
        Already a member?{' '}
        <a className="underline" href={Route['/login']}>
          Sign in to your account
        </a>
      </Text>
    </div>
  );
}

function ApplicationForm() {
  const [studentPath, setStudentPath] = useState('education');
  const { email, type } = useLoaderData<typeof loader>();
  const lookup = useFetcher<typeof universityLoader>();
  const [domain, setDomain] = useState('');

  function checkDomain(value: string) {
    const host = value.trim().toLowerCase().split('@')[1] || '';

    setDomain(host);
    if (host)
      lookup.load('/university-domain?domain=' + encodeURIComponent(host));
  }

  const { error, errors } =
    getErrors<Partial<Record<keyof z.input<typeof ApplicationFields>, string>>>(
      useActionData<typeof action>()
    );

  return (
    <Form className="form" data-gap="2rem" method="post">
      <Application readOnly={false}>
        {type === 'student' && (
          <Field
            label="Current situation"
            labelFor={keys.studentPath}
            error={errors.studentPath}
            required
          >
            <select
              id={keys.studentPath}
              name={keys.studentPath}
              value={studentPath}
              onChange={(event) => setStudentPath(event.target.value)}
              className="w-full rounded-lg border p-2"
              required
            >
              <option value="education">Enrolled in a program</option>
              <option value="internship">Doing an internship</option>
            </select>
          </Field>
        )}
        {type === 'professional' && (
          <p>
            Professors can use their university email and include their academic
            title in the role field for priority review after confirmation.
          </p>
        )}
        <Application.EmailField
          student={type === 'student'}
          onBlur={
            type === 'student'
              ? (e) => checkDomain(e.currentTarget.value)
              : undefined
          }
          onChange={() => setDomain('')}
          defaultValue={email}
          error={errors.email}
          name={keys.email}
        />
        {type === 'student' && domain && lookup.data?.domain === domain && (
          <p className="text-sm" role="status">
            {lookup.data.university
              ? 'University domain recognized · ' +
                lookup.data.university +
                '. Confirm this inbox after applying.'
              : 'University domain not recognized. Check the spelling or continue for manual review.'}
          </p>
        )}
        <Application.LinkedInField
          error={errors.linkedInUrl}
          name={keys.linkedInUrl}
        />
        {type === 'student' && studentPath === 'education' ? (
          <>
            <Application.SchoolField
              error={errors.schoolId}
              name={keys.schoolId}
            />
            <Application.OtherSchoolField
              error={errors.otherSchool}
              name={keys.otherSchool}
            />
            <Application.MajorField error={errors.major} name={keys.major} />
            <Application.OtherMajorField
              error={errors.otherMajor}
              name={keys.otherMajor}
            />
            <Application.EducationLevelField
              error={errors.educationLevel}
              name={keys.educationLevel}
            />
            <Application.GraduationDateField
              month={{
                error: errors.graduationMonth,
                name: keys.graduationMonth,
              }}
              year={{
                error: errors.graduationYear,
                name: keys.graduationYear,
              }}
            />
          </>
        ) : (
          <>
            <Field
              required
              label={
                type === 'student' ? 'Internship role' : 'Role or area of work'
              }
              labelFor={keys.position}
              error={errors.position}
            >
              <Input id={keys.position} name={keys.position} required />
            </Field>
            <Field
              required={type === 'student'}
              label={
                type === 'student'
                  ? 'Internship host'
                  : 'Company, university or organization (optional)'
              }
              labelFor={keys.organization}
              error={errors.organization}
            >
              <Input
                id={keys.organization}
                name={keys.organization}
                required={type === 'student'}
              />
            </Field>
          </>
        )}
        <Field
          label="Supporting link (optional)"
          labelFor={keys.evidenceUrl}
          error={errors.evidenceUrl}
          description="Share a public HTTPS link to a faculty page, portfolio, project or organization profile. Keep private documents out of this field."
        >
          <Input
            id={keys.evidenceUrl}
            name={keys.evidenceUrl}
            type="text"
            placeholder="https://"
          />
        </Field>
        <Application.GenderField error={errors.gender} name={keys.gender} />
        <Application.OtherDemographicsField
          error={errors.otherDemographics}
          name={keys.otherDemographics}
        />
        <Application.ContributionField
          error={errors.contribution}
          name={keys.contribution}
        />
        <Application.GoalsField error={errors.goals} name={keys.goals} />
      </Application>

      <Field
        description={<CodeOfConductDescription />}
        labelFor={keys.codeOfConduct}
        label="Code of Conduct"
        required
      >
        <Checkbox
          id={keys.codeOfConduct}
          label="I have read, understand and will comply with the TurkStack Code of Conduct."
          name={keys.codeOfConduct}
          required
          value="1"
        />
      </Field>

      <ErrorMessage>{error}</ErrorMessage>

      <Button.Submit fill>Apply</Button.Submit>
    </Form>
  );
}

function CodeOfConductDescription(props: TextProps) {
  return (
    <Text {...props}>
      Please read the{' '}
      <Link
        href="https://docs.google.com/document/d/10hIOyIJQAdU4ZTvil5ECmRlM34Ds0dPGFNpg18WQ1js"
        target="_blank"
      >
        TurkStack Code of Conduct
      </Link>{' '}
      in full.
    </Text>
  );
}
