import {
  type ActionFunctionArgs,
  data,
  Form,
  type LoaderFunctionArgs,
  type MetaFunction,
  redirect,
  useActionData,
  useLoaderData,
} from 'react-router';

import { apply } from '@oyster/core/applications';
import {
  clearApplicantEmail,
  consumeApplicantEmail,
  pendingApplicantEmail,
  requestApplicantCode,
  verifiedApplicantEmail,
  verifyApplicantCode,
} from '@oyster/core/applications/email';
import { Application, ApplyInput } from '@oyster/core/applications/ui';
import { isFeatureFlagEnabled } from '@oyster/core/feature-flags';
import { buildMeta } from '@oyster/core/react-router';
import { Email } from '@oyster/types';
import {
  Button,
  Checkbox,
  ErrorMessage,
  Field,
  getErrors,
  Input,
  Link,
  Text,
  type TextProps,
  validateForm,
} from '@oyster/ui';

import { Route } from '@/shared/constants';
import { commitSession, getSession } from '@/shared/session.server';

export const meta: MetaFunction = () => {
  return buildMeta({
    description: `Apply to join the largest community of Black and Latinx Computer Science college students.`,
    image: '/images/og_apply.jpg',
    title: 'Apply to ColorStack',
  });
};

const challengeKey = 'applicantChallenge';
const grantKey = 'applicantGrant';

export async function loader({ request }: LoaderFunctionArgs) {
  if (!(await isFeatureFlagEnabled('family_application'))) {
    return { email: null, pending: null };
  }

  const session = await getSession(request);
  const grant = session.get(grantKey);
  const challenge = session.get(challengeKey);
  const email = grant ? await verifiedApplicantEmail(grant) : null;
  const pending = challenge ? await pendingApplicantEmail(challenge) : null;

  return { email, pending };
}

export async function action({ request }: ActionFunctionArgs) {
  if (!(await isFeatureFlagEnabled('family_application'))) {
    return data(
      { error: 'Applications are temporarily closed.' },
      { status: 403 }
    );
  }

  const form = await request.formData();
  const session = await getSession(request);
  const challenge = session.get(challengeKey);
  const grant = session.get(grantKey);
  const intent = form.get('intent');
  const referralId = new URL(request.url).searchParams.get('r');
  const next = async () =>
    redirect(
      Route['/apply'] +
        (referralId ? '?r=' + encodeURIComponent(referralId) : ''),
      { headers: { 'Set-Cookie': await commitSession(session) } }
    );

  if (intent === 'reset') {
    await clearApplicantEmail(challenge, grant);
    session.unset(challengeKey);
    session.unset(grantKey);

    return next();
  }

  if (intent === 'send') {
    const address = Email.safeParse(form.get('email'));

    if (!address.success || address.data.length > 254) {
      return data({ error: 'Enter a valid email address.' }, { status: 400 });
    }

    try {
      const id = await requestApplicantCode(address.data);

      if (!id) {
        return data(
          { error: 'Wait a minute before requesting another code.' },
          { status: 429 }
        );
      }

      await clearApplicantEmail(challenge, grant);
      session.unset(grantKey);
      session.set(challengeKey, id);

      return next();
    } catch {
      return data(
        { error: 'We could not send a code. Please try again.' },
        { status: 503 }
      );
    }
  }

  if (intent === 'verify') {
    const code = String(form.get('code') ?? '').trim();
    const verified =
      challenge && /^\d{6}$/.test(code)
        ? await verifyApplicantCode(challenge, code)
        : null;

    if (!verified) {
      return data(
        {
          error:
            'That code is incorrect or expired. Try again or request a new code.',
        },
        { status: 400 }
      );
    }

    session.unset(challengeKey);
    session.set(grantKey, verified);

    return next();
  }

  const email = grant ? await verifiedApplicantEmail(grant) : null;

  if (!email || email !== form.get('email')) {
    return data(
      { error: 'Verify your email again before applying.' },
      { status: 401 }
    );
  }

  form.set('email', email);
  form.delete('referralId');
  if (referralId) form.set('referralId', referralId);
  if (!String(form.get('linkedInUrl') ?? '').trim()) form.delete('linkedInUrl');

  const result = await validateForm(
    {
      ...Object.fromEntries(form),
      otherDemographics: form.getAll('otherDemographics'),
      race: form.getAll('race'),
    },
    ApplyInput
  );

  if (!result.ok) {
    return data(
      { error: 'Please fix the issues above.', errors: result.errors } as const,
      { status: 400 }
    );
  }

  if ((await consumeApplicantEmail(grant)) !== email) {
    return data(
      { error: 'This verification has expired or was already used.' },
      { status: 401 }
    );
  }

  session.unset(grantKey);

  try {
    await apply(result.data);

    session.flash('email', result.data.email);

    return redirect(Route['/apply/thank-you'], {
      headers: {
        'Set-Cookie': await commitSession(session),
      },
    });
  } catch {
    return data(
      {
        error:
          'Unable to submit your application. Please verify your email and try again.',
      },
      { status: 500 }
    );
  }
}

const keys = ApplyInput.keyof().enum;

export default function ApplicationPage() {
  const { email, pending } = useLoaderData<typeof loader>();
  const { error } = getErrors(useActionData<typeof action>());

  if (!email) {
    return (
      <div className="mt-6 flex flex-col gap-4">
        {pending ? (
          <>
            <Form className="form" method="post">
              <input type="hidden" name="intent" value="verify" />
              <Text>
                Enter the six-digit code sent to <strong>{pending}</strong>. It
                expires in 10 minutes.
              </Text>
              <Field label="Verification code" labelFor="code" required>
                <Input
                  id="code"
                  name="code"
                  autoComplete="one-time-code"
                  required
                />
              </Field>
              <ErrorMessage>{error}</ErrorMessage>
              <Button.Submit fill>Verify email</Button.Submit>
            </Form>
            <Form method="post">
              <input type="hidden" name="email" value={pending} />
              <Button.Submit
                name="intent"
                value="send"
                variant="secondary"
                fill
              >
                Resend code
              </Button.Submit>
            </Form>
            <ChangeEmail />
          </>
        ) : (
          <Form className="form" method="post">
            <input type="hidden" name="intent" value="send" />
            <Text>
              We’ll send you a six-digit code to confirm your email before you
              apply.
            </Text>
            <Field label="Email address" labelFor="email" required>
              <Input
                id="email"
                name="email"
                autoComplete="email"
                type="email"
                required
              />
            </Field>
            <ErrorMessage>{error}</ErrorMessage>
            <Button.Submit fill>Send verification code</Button.Submit>
          </Form>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="mb-8 flex flex-col gap-4">
        <Text color="gray-500">
          We exist to increase the number of Black and Latinx Computer Science
          graduates who go on to launch rewarding technical careers.
        </Text>

        <Text color="gray-500">
          Our goal is to remove barriers and create pathways for students
          pursuing careers in technology. While our work centers on supporting
          Black and Latinx students, we welcome any undergraduate CS student who
          shares our vision of a more diverse and inclusive tech industry to
          apply.
        </Text>
      </div>

      <Text>
        Verified email <strong>{email}</strong>
      </Text>
      <ChangeEmail />
      <ApplicationForm />
    </>
  );
}

function ChangeEmail() {
  return (
    <Form method="post" className="my-2">
      <Button.Submit variant="secondary" name="intent" value="reset">
        Use another email
      </Button.Submit>
    </Form>
  );
}

function ApplicationForm() {
  const { email } = useLoaderData<typeof loader>();
  const { error, errors } = getErrors(useActionData<typeof action>());

  return (
    <Form className="form" data-gap="2rem" method="post">
      <Application readOnly={false}>
        <input type="hidden" name={keys.email} value={email ?? ''} />
        <Field
          label="First name"
          labelFor={keys.firstName}
          error={errors.firstName}
          required
        >
          <Input
            id={keys.firstName}
            name={keys.firstName}
            autoComplete="given-name"
            required
          />
        </Field>
        <Field
          label="Last name"
          labelFor={keys.lastName}
          error={errors.lastName}
          required
        >
          <Input
            id={keys.lastName}
            name={keys.lastName}
            autoComplete="family-name"
            required
          />
        </Field>
        <Application.LinkedInField
          error={errors.linkedInUrl}
          name={keys.linkedInUrl}
        />
        <Application.SchoolField error={errors.schoolId} name={keys.schoolId} />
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
        <Application.RaceField error={errors.race} name={keys.race} />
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
          label="I have read, understand and will comply with the ColorStack Code of Conduct."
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
        ColorStack Code of Conduct
      </Link>{' '}
      in full.
    </Text>
  );
}
