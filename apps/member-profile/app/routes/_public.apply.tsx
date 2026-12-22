import {
  Link,
  Outlet,
  useLoaderData,
  useSearchParams,
  useLocation,
} from 'react-router';
import { ApplicantType } from '@oyster/core/applications/types';
import { isFeatureFlagEnabled } from '@oyster/core/member-profile/server';
import { Public, Text } from '@oyster/ui';

export async function loader() {
  return {
    isApplicationOpen: await isFeatureFlagEnabled('family_application'),
  };
}

export default function ApplicationLayout() {
  const { isApplicationOpen } = useLoaderData<typeof loader>();
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const selected = ApplicantType.safeParse(params.get('type')).data;
  return (
    <Public.Content layout="lg">
      <Text color="primary" variant="2xl" weight="600">
        TurkStack Membership Application
      </Text>
      {pathname.includes('/thank-you') ? (
        <Outlet />
      ) : (
        <>
          <p>Choose the path that best describes what you do today.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {ApplicantType.options.map((type) => {
              const query = new URLSearchParams(params);
              query.set('type', type);
              return (
                <Link
                  key={type}
                  to={'?' + query.toString()}
                  aria-current={selected === type ? 'page' : undefined}
                  className={
                    'rounded-xl border p-4 hover:border-primary ' +
                    (selected === type
                      ? 'border-primary bg-primary/5'
                      : 'border-gray-200')
                  }
                >
                  <strong className="text-primary">
                    {type === 'student' ? 'Student' : 'Professional'}
                  </strong>
                  <p className="mt-1 text-sm">
                    {type === 'student'
                      ? 'Interns, undergraduates, master’s and PhD students.'
                      : 'Professors, employees, founders, freelancers and other people working in tech.'}
                  </p>
                </Link>
              );
            })}
          </div>
          {selected && (
            <Text>
              {selected === 'student'
                ? 'Confirm your email and share your current studies or internship. A reviewer checks your details against your profile.'
                : 'Share your role and LinkedIn profile. A reviewer can also look at a public work or faculty page you provide.'}
            </Text>
          )}
          {!isApplicationOpen ? (
            <Text>
              Applications are temporarily closed. Please check back soon.
            </Text>
          ) : (
            selected && <Outlet key={selected} />
          )}
        </>
      )}
    </Public.Content>
  );
}
