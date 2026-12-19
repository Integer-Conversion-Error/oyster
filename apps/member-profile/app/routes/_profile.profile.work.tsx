import { Briefcase, MoreVertical, Repeat } from 'react-feather';
import {
  type ActionFunctionArgs,
  data,
  generatePath,
  Link,
  type LoaderFunctionArgs,
  Outlet,
  useLoaderData,
} from 'react-router';

import { job } from '@oyster/core/bull';
import { requireFeature } from '@oyster/core/feature-flags';
import { useFeatures } from '@oyster/core/feature-flags/ui';
import { listWorkExperiences } from '@oyster/core/member-profile/server';
import { WorkExperienceItem } from '@oyster/core/member-profile/ui';
import { Button, Dropdown, IconButton } from '@oyster/ui';

import {
  EmptyState,
  EmptyStateContainer,
} from '@/shared/components/empty-state';
import {
  ExperienceList,
  ProfileDescription,
  ProfileHeader,
  ProfileSection,
  ProfileTitle,
} from '@/shared/components/profile';
import { Route } from '@/shared/constants';
import {
  commitSession,
  ensureUserAuthenticated,
  toast,
  user,
} from '@/shared/session.server';

export async function loader({ request }: LoaderFunctionArgs) {
  const session = await ensureUserAuthenticated(request);

  const id = user(session);

  const workExperiences = await listWorkExperiences(id, {
    include: ['hasReviewed'],
  });

  return {
    workExperiences,
  };
}

export async function action({ request }: ActionFunctionArgs) {
  await requireFeature('apify');
  const session = await ensureUserAuthenticated(request);

  job('student.linkedin.sync', {
    memberIds: [user(session)],
  });

  toast(session, {
    message: 'LinkedIn sync requested.',
  });

  return data(
    {},
    {
      headers: {
        'Set-Cookie': await commitSession(session),
      },
    }
  );
}

export default function WorkHistoryPage() {
  return (
    <>
      <WorkHistorySection />
      <Outlet />
    </>
  );
}

function WorkHistorySection() {
  const flags = useFeatures();
  const { workExperiences } = useLoaderData<typeof loader>();

  return (
    <ProfileSection>
      <ProfileHeader>
        <ProfileTitle>Work History</ProfileTitle>

        {flags.apify && (
          <Dropdown.Root>
            <Dropdown.Trigger>
              <IconButton
                backgroundColorOnHover="gray-100"
                icon={<MoreVertical />}
              />
            </Dropdown.Trigger>

            <Dropdown>
              <Dropdown.List>
                <Dropdown.Item>
                  <Link to={Route['/profile/work/sync']}>
                    <Repeat /> Sync LinkedIn Profile
                  </Link>
                </Dropdown.Item>
              </Dropdown.List>
            </Dropdown>
          </Dropdown.Root>
        )}
      </ProfileHeader>

      {workExperiences.length ? (
        <>
          <ExperienceList>
            {workExperiences.map((experience) => {
              const id = experience.id;
              const hasReviewed = !!experience.hasReviewed;

              return (
                <WorkExperienceItem
                  key={experience.id}
                  deleteTo={generatePath(Route['/profile/work/:id/delete'], {
                    id,
                  })}
                  hasReviewed={hasReviewed}
                  experience={experience}
                  reviewTo={generatePath(
                    hasReviewed
                      ? Route['/profile/work/:id/review/edit']
                      : Route['/profile/work/:id/review/add'],
                    { id }
                  )}
                  showOptions={true}
                />
              );
            })}
          </ExperienceList>
        </>
      ) : (
        <>
          <EmptyStateContainer>
            {!flags.apify && (
              <ProfileDescription>No work history yet.</ProfileDescription>
            )}
            <EmptyState icon={<Briefcase />} />

            {flags.apify && (
              <ProfileDescription>
                Please add your work history, including internships and
                full-time jobs. This will help us track outcomes as well as
                connect you with job opportunities via community connections in
                the future.
              </ProfileDescription>
            )}

            {flags.apify && (
              <Button.Slot color="primary" fill>
                <Link to={Route['/profile/work/sync']}>
                  <Repeat /> Sync LinkedIn Profile
                </Link>
              </Button.Slot>
            )}
          </EmptyStateContainer>
        </>
      )}
    </ProfileSection>
  );
}
