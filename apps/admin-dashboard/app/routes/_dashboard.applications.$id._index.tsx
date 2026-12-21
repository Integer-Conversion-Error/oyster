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

import {
  acceptApplication,
  getApplication,
  rejectApplication,
} from '@oyster/core/applications';
import { ApplicationRejectionReason } from '@oyster/core/applications/types';
import {
  backgrounds,
  careerStages,
  connections,
} from '@oyster/core/applications/ui';
import { FORMATTED_GENDER, type Gender } from '@oyster/types';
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
      'applications.careerStage',
      'applications.communityConnection',
      'applications.turkicBackgrounds',
      'applications.otherTurkicBackground',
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
      case 'accept': {
        await acceptApplication(params.id as string, user(session));

        toast(session, {
          message: 'Application has been accepted.',
        });

        break;
      }

      case 'reject': {
        if (reason !== 'bad_linkedin' && reason !== 'other') {
          return data({ error: 'Select a valid reason.' }, { status: 400 });
        }

        await rejectApplication(params.id as string, user(session), reason);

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

export default function ApplicationPage() {
  const [showAll, setShowAll] = useState<boolean>(false);

  const { formData, state } = useNavigation();

  const acceptButtonSubmitting =
    state === 'submitting' && formData?.get('action') === 'accept';

  const { application } = useLoaderData<typeof loader>();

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

function ApplicationFieldGroup({
  showAll,
}: PropsWithChildren<{ showAll: boolean }>) {
  const { application: a } = useLoaderData<typeof loader>();
  const stage = careerStages[a.careerStage as keyof typeof careerStages];
  const connection =
    connections[a.communityConnection as keyof typeof connections];
  const roots = a.turkicBackgrounds.map((key) =>
    key === 'other'
      ? a.otherTurkicBackground || 'Other'
      : backgrounds[key as keyof typeof backgrounds] || key
  );
  const school = a.school || a.otherSchool;
  const academic = !a.careerStage || a.careerStage === 'student';

  return (
    <dl className="flex flex-col gap-4">
      {stage && <Answer label="Career" value={stage} />}
      {academic && <Answer label="School" value={school} />}
      <Answer
        label={
          stage ? 'What they hope to find' : 'Original application response'
        }
        value={a.goals}
      />
      <Answer
        label={stage ? 'What they want to share' : 'Original contribution'}
        value={a.contribution}
      />
      {showAll && (
        <>
          <Answer label="Email" value={a.email} />
          <Answer label="LinkedIn" value={a.linkedInUrl} />
          {academic && (
            <>
              <Answer
                label="Education level"
                value={a.educationLevel.replaceAll('_', ' ')}
              />
              <Answer
                label="Major"
                value={a.otherMajor || a.major.replaceAll('_', ' ')}
              />
              <Answer
                label="Graduation"
                value={[a.graduationMonth, a.graduationYear]
                  .filter(Boolean)
                  .join('/')}
              />
            </>
          )}
          <Answer label="Community connection" value={connection} />
          {a.communityConnection === 'roots' && (
            <Answer
              label="Turkic Background"
              value={roots.join(', ') || 'Not specified'}
            />
          )}
          <Answer label="Gender" value={FORMATTED_GENDER[a.gender as Gender]} />
        </>
      )}
    </dl>
  );
}

function Answer({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;

  return (
    <div>
      <dt className="mb-1 text-sm font-semibold text-gray-500">{label}</dt>
      <dd className="whitespace-pre-wrap break-words">{value}</dd>
    </div>
  );
}
