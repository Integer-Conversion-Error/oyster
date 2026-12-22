import dayjs from 'dayjs';
import { type PropsWithChildren, useState } from 'react';
import { ChevronDown, Info } from 'react-feather';
import {
  type ActionFunctionArgs,
  data,
  Form,
  Link,
  type LoaderFunctionArgs,
  redirect,
  useLoaderData,
  useNavigation,
} from 'react-router';

import { type EducationLevel } from '@oyster/core/admin-dashboard/ui';
import {
  acceptApplication,
  universityForDomain,
  isAcademicApplicant,
  getApplication,
  rejectApplication,
  resendApplicationConfirmation,
} from '@oyster/core/applications';
import { ApplicationRejectionReason } from '@oyster/core/applications/types';
import { Application } from '@oyster/core/applications/ui';
import {
  Application as ApplicationType,
  type Gender,
  type Major,
  type OtherDemographic,
} from '@oyster/types';
import { Button, Dropdown, Field, Select, Text } from '@oyster/ui';

import { Route } from '@/shared/constants';
import { ENV } from '@/shared/constants.server';
import {
  commitSession,
  ensureUserAuthenticated,
  toast,
  user,
} from '@/shared/session.server';

export async function loader({ params, request }: LoaderFunctionArgs) {
  await ensureUserAuthenticated(request, {
    minimumRole: 'ambassador',
  });

  const application = await getApplication(
    params.id as string,
    [
      'applications.applicantType',
      'applications.studentPath',
      'applications.organization',
      'applications.position',
      'applications.evidenceUrl',
      'applications.emailVerifiedAt',
      'applications.autoReviewJobStatus',
      'applications.createdAt',
      'applications.contribution',
      'applications.educationLevel',
      'applications.email',
      'applications.firstName',
      'applications.gender',
      'applications.goals',
      'applications.graduationMonth',
      'applications.graduationYear',
      'applications.lastName',
      'applications.linkedInUrl',
      'applications.major',
      'applications.otherDemographics',
      'applications.otherMajor',
      'applications.otherSchool',
      'applications.status',
    ],
    {
      withReferrer: true,
      withSchool: true,
    }
  );

  if (!application) {
    throw new Response(null, { status: 404 });
  }

  return {
    application: {
      ...application,
      academic: isAcademicApplicant(application),
      university: universityForDomain(application.email.split('@')[1] ?? ''),
      ...(application.referrerId && {
        referrerUri: `${ENV.STUDENT_PROFILE_URL}/directory/${application.referrerId}`,
      }),
    },
  };
}

export async function action({ params, request }: ActionFunctionArgs) {
  const session = await ensureUserAuthenticated(request, {
    minimumRole: 'ambassador',
  });

  const form = await request.formData();

  const { action, reason } = Object.fromEntries(form);

  try {
    switch (action) {
      case 'resend': {
        await resendApplicationConfirmation(params.id as string);
        toast(session, { message: 'Confirmation email queued.' });
        return redirect(request.url, {
          headers: { 'Set-Cookie': await commitSession(session) },
        });
      }
      case 'accept': {
        await acceptApplication(params.id as string, user(session));

        toast(session, {
          message: 'Application has been accepted.',
        });

        break;
      }

      case 'reject': {
        await rejectApplication(
          params.id as string,
          user(session),
          reason as ApplicationRejectionReason
        );

        toast(session, {
          message: 'Application has been rejected.',
        });

        break;
      }
    }

    return redirect(Route['/applications'], {
      headers: {
        'Set-Cookie': await commitSession(session),
      },
    });
  } catch (e) {
    return data(
      { error: 'Something went wrong, please try again.' },
      { status: 500 }
    );
  }
}

const ApplyFormData = ApplicationType.pick({
  contribution: true,
  educationLevel: true,
  email: true,
  firstName: true,
  gender: true,
  goals: true,
  graduationMonth: true,
  graduationYear: true,
  lastName: true,
  linkedInUrl: true,
  major: true,
  otherDemographics: true,
  otherMajor: true,
  otherSchool: true,
  schoolId: true,
});

export default function ApplicationPage() {
  const [showAll, setShowAll] = useState<boolean>(false);

  const { formData, state } = useNavigation();

  const acceptButtonSubmitting =
    state === 'submitting' && formData?.get('action') === 'accept';

  const { application } = useLoaderData<typeof loader>();

  const student = application.applicantType === 'student';
  const awaitingEmail = student && !application.emailVerifiedAt;
  function onToggleVisibility() {
    setShowAll((value) => !value);
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Text variant="2xl">
              {application.firstName} {application.lastName}
            </Text>

            <a
              href={application.linkedInUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              <img
                alt="LinkedIn Icon"
                height={20}
                src="/images/linkedin.png"
                width={20}
              />
            </a>
          </div>

          <Text color="gray-500" variant="sm">
            Applied on{' '}
            {dayjs(application.createdAt).format('MM/DD/YY @ h:mm A')}
          </Text>
        </div>

        {application.status === 'pending' && (
          <Form method="post">
            <Button.Group>
              <Button
                disabled={awaitingEmail}
                color="success"
                name="action"
                submitting={acceptButtonSubmitting}
                type="submit"
                value="accept"
              >
                Accept
              </Button>

              <RejectDropdown />
            </Button.Group>
          </Form>
        )}
      </header>

      <section className="flex flex-col gap-2 rounded-xl border border-gray-200 p-4">
        <strong>
          {student
            ? application.studentPath === 'internship'
              ? 'Student · Internship'
              : 'Student'
            : application.applicantType === 'professional'
              ? 'Professional'
              : 'Applicant type unspecified'}
        </strong>
        {application.position && (
          <p>
            {application.position}
            {application.organization && ' · ' + application.organization}
          </p>
        )}
        {application.academic && (
          <p>
            {application.emailVerifiedAt
              ? 'Inbox confirmed'
              : 'Awaiting email confirmation'}{' '}
            ·{' '}
            {application.university
              ? 'University domain · ' + application.university
              : 'Unrecognized domain · check affiliation manually'}
          </p>
        )}
        {application.academic &&
          !application.emailVerifiedAt &&
          application.status !== 'accepted' && (
            <Form method="post">
              <Button type="submit" name="action" value="resend">
                Resend confirmation
              </Button>
            </Form>
          )}
        {application.autoReviewJobStatus === 'FAILED' && (
          <p>
            Automatic review failed. Check for duplicates and bounced email
            before approving.
          </p>
        )}
        {student && (
          <p>
            Compare the{' '}
            {application.studentPath === 'internship'
              ? 'internship role and host'
              : 'program and graduation date'}{' '}
            with the applicant’s LinkedIn profile. An email domain alone does
            not establish current enrollment.
          </p>
        )}
        {application.applicantType === 'professional' && (
          <p>
            Review the role against LinkedIn and any public evidence the
            applicant provided.
          </p>
        )}
        {application.evidenceUrl && (
          <a
            className="link break-all"
            href={application.evidenceUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Supporting link · {application.evidenceUrl}
          </a>
        )}
      </section>
      {!!application.referrerUri && (
        <div className="flex gap-2 rounded-lg border border-primary border-opacity-25 bg-primary bg-opacity-10 px-2 py-4">
          <span>
            <Info className="text-primary" />
          </span>

          <Text color="primary">
            {' '}
            This applicant was referred by:{' '}
            <Link
              className="link font-semibold"
              target="_blank"
              to={application.referrerUri}
            >
              {application.referrerFirstName} {application.referrerLastName}
            </Link>
          </Text>
        </div>
      )}

      <button
        className="w-fit text-sm text-gray-500 underline"
        onClick={onToggleVisibility}
        type="button"
      >
        {showAll ? 'Show Important Fields Only' : 'Show All Fields'}
      </button>

      <div className="form" data-gap="2rem">
        <ApplicationFieldGroup showAll={showAll} />
      </div>
    </div>
  );
}

function RejectDropdown() {
  const { formData, state } = useNavigation();

  const submitting =
    state === 'submitting' && formData?.get('action') === 'reject';

  return (
    <Dropdown.Root>
      <Dropdown.Trigger>
        <Button color="error" type="button" variant="secondary">
          Reject <ChevronDown size={16} />
        </Button>
      </Dropdown.Trigger>

      <Dropdown className="p-2">
        <Form className="form" method="post">
          <Field
            description="Select a reason for rejecting this application."
            label="Rejection Reason"
            required
          >
            <Select id="reason" name="reason" required>
              <option value={ApplicationRejectionReason.BAD_LINKEDIN}>
                Incorrect or suspicious LinkedIn
              </option>
              <option value={ApplicationRejectionReason.OTHER}>Other</option>
            </Select>
          </Field>

          <Button
            color="error"
            fill
            name="action"
            submitting={submitting}
            type="submit"
            value="reject"
          >
            Reject
          </Button>
        </Form>
      </Dropdown>
    </Dropdown.Root>
  );
}

const keys = ApplyFormData.keyof().enum;

function ApplicationFieldGroup({
  showAll,
}: PropsWithChildren<{ showAll: boolean }>) {
  const { application } = useLoaderData<typeof loader>();

  return showAll ? (
    <Application readOnly>
      <Application.EmailField
        defaultValue={application.email}
        name={keys.email}
      />

      <Application.LinkedInField
        defaultValue={application.linkedInUrl}
        name={keys.linkedInUrl}
      />

      {application.educationLevel && (
        <>
          {' '}
          <Application.SchoolField
            defaultValue={application.school || 'Other'}
            name={keys.schoolId}
          />
          <Application.OtherSchoolField
            defaultValue={application.otherSchool || undefined}
            name={keys.otherSchool}
          />
          <Application.MajorField
            defaultValue={(application.major as Major) || undefined}
            name={keys.major}
          />
          <Application.OtherMajorField
            defaultValue={application.otherMajor || undefined}
            name={keys.otherMajor}
          />
          <Application.EducationLevelField
            defaultValue={
              (application.educationLevel as EducationLevel) || undefined
            }
            name={keys.educationLevel}
          />
          <Application.GraduationDateField
            month={{
              defaultValue: application.graduationMonth || undefined,
              name: keys.graduationMonth,
            }}
            year={{
              defaultValue: application.graduationYear ?? undefined,
              name: keys.graduationYear,
            }}
          />{' '}
        </>
      )}

      <Application.GenderField
        defaultValue={(application.gender as Gender) || undefined}
        name={keys.gender}
      />

      <Application.OtherDemographicsField
        defaultValue={
          (application.otherDemographics as OtherDemographic[]) || undefined
        }
        name={keys.otherDemographics}
      />

      <Application.ContributionField
        defaultValue={application.contribution}
        name={keys.contribution}
      />

      <Application.GoalsField
        defaultValue={application.goals}
        name={keys.goals}
      />
    </Application>
  ) : (
    <Application readOnly>
      {application.educationLevel && (
        <>
          {' '}
          <Application.SchoolField
            defaultValue={application.school || 'Other'}
            name={keys.schoolId}
          />
          <Application.OtherSchoolField
            defaultValue={application.otherSchool || undefined}
            name={keys.otherSchool}
          />
          <Application.MajorField
            defaultValue={(application.major as Major) || undefined}
            name={keys.major}
          />
          <Application.OtherMajorField
            defaultValue={application.otherMajor || undefined}
            name={keys.otherMajor}
          />
          <Application.EducationLevelField
            defaultValue={
              (application.educationLevel as EducationLevel) || undefined
            }
            name={keys.educationLevel}
          />
          <Application.GraduationDateField
            month={{
              defaultValue: application.graduationMonth || undefined,
              name: keys.graduationMonth,
            }}
            year={{
              defaultValue: application.graduationYear ?? undefined,
              name: keys.graduationYear,
            }}
          />{' '}
        </>
      )}
    </Application>
  );
}

export function ErrorBoundary() {
  return <></>;
}
