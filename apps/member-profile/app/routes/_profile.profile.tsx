import { parseFormData } from '@mjackson/form-data-parser';
import {
  BookOpen,
  Briefcase,
  Flag,
  Link as LinkIcon,
  Mail,
  Send,
  Settings,
  Smile,
  Zap,
} from 'react-feather';
import {
  type ActionFunctionArgs,
  data,
  generatePath,
  Link,
  type LoaderFunctionArgs,
  NavLink,
  Outlet,
  useFetcher,
  useLoaderData,
} from 'react-router';

import {
  removeProfilePicture,
  saveProfilePicture,
} from '@oyster/core/member-profile/server';
import {
  Button,
  cx,
  Divider,
  MB_IN_BYTES,
  ProfilePicture,
  Text,
} from '@oyster/ui';

import { Route } from '@/shared/constants';
import { ENV } from '@/shared/constants.server';
import { getMember } from '@/shared/queries';
import { ensureUserAuthenticated, user } from '@/shared/session.server';
import { formatHeadline, formatName } from '@/shared/utils/format.utils';

export async function action({ request }: ActionFunctionArgs) {
  const session = await ensureUserAuthenticated(request);
  const memberId = user(session);

  if (request.method !== 'POST') throw new Response(null, { status: 405 });

  if (
    request.headers.get('Origin') !== new URL(ENV.STUDENT_PROFILE_URL).origin
  ) {
    throw new Response(null, { status: 403 });
  }

  const invalid = () =>
    data(
      { message: 'Choose a valid JPEG, PNG, GIF or WebP image up to 5 MB.' },
      { status: 400 }
    );

  if (
    !request.body ||
    !request.headers.get('Content-Type')?.startsWith('multipart/form-data;')
  )
    return invalid();
  let form: FormData;

  try {
    // The parser's file limit is per part. Bound the whole request as well,
    // including form fields on streaming requests without a Content-Length.
    let remaining = 5 * MB_IN_BYTES + 64 * 1024;
    const body = request.body.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, controller) {
          remaining -= chunk.byteLength;
          if (remaining < 0) throw new RangeError('Photo form too large');
          controller.enqueue(chunk);
        },
      })
    );
    const bounded = new Request(request, {
      body,
      duplex: 'half',
    } as RequestInit);

    form = await parseFormData(bounded, {
      maxFileSize: 5 * MB_IN_BYTES,
      maxFiles: 1,
    });
  } catch {
    return invalid();
  }

  const intent = form.get('intent');
  const file = form.get('picture');

  if (
    form.getAll('intent').length !== 1 ||
    (intent === 'remove' && file !== null)
  )
    return invalid();

  try {
    if (intent === 'remove') {
      await removeProfilePicture(memberId);
    } else if (intent === 'upload' && file instanceof File) {
      if (!(await saveProfilePicture(memberId, file))) return invalid();
    } else {
      return invalid();
    }
  } catch {
    return data(
      { message: 'Could not update your photo. Please try again.' },
      { status: 503 }
    );
  }

  return data({
    message: intent === 'remove' ? 'Photo removed.' : 'Photo saved.',
  });
}

export async function loader({ request }: LoaderFunctionArgs) {
  const session = await ensureUserAuthenticated(request);

  const id = user(session);

  const {
    graduationYear,
    firstName,
    lastName,
    headline,
    preferredName,
    school,
    ..._student
  } = await getMember(id, { school: true })
    .select([
      'firstName',
      'graduationYear',
      'headline',
      'lastName',
      'preferredName',
      'profilePicture',
      'students.id',
    ])
    .executeTakeFirstOrThrow();

  const student = {
    ..._student,
    headline: formatHeadline({ graduationYear, headline, school }),
    initials: firstName[0] + lastName[0],
    name: formatName({ firstName, lastName, preferredName }),
  };

  return {
    student,
  };
}

export default function ProfileLayout() {
  return (
    <div className="mx-auto w-full max-w-4xl">
      <ProfileHeader />

      <div className="mx-auto flex flex-col gap-12 @2xl:flex-row @2xl:gap-16">
        <ProfileNavigation />

        <div className="flex-1">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

function ProfileHeader() {
  const { student } = useLoaderData<typeof loader>();
  const photo = useFetcher<typeof action>();
  const busy = photo.state !== 'idle';

  return (
    <header className="mb-12 flex items-start gap-4 lg:items-center">
      <Link to={generatePath(Route['/directory/:id'], { id: student.id })}>
        <ProfilePicture
          initials={student.initials}
          size="64"
          src={student.profilePicture || undefined}
        />
      </Link>

      <div className="min-w-0">
        <Text variant="2xl">{student.name}</Text>
        <Text color="gray-500">{student.headline}</Text>
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer font-medium text-primary">
            {student.profilePicture
              ? 'Change profile photo'
              : 'Add profile photo'}
          </summary>
          <p id="photo-help" className="my-2 text-gray-600">
            Photos are public. Choose a JPEG, PNG, GIF or WebP up to 5 MB.
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <photo.Form
              method="post"
              encType="multipart/form-data"
              action={Route['/profile']}
              className="flex min-w-0 flex-wrap items-center gap-2"
            >
              <input type="hidden" name="intent" value="upload" />
              <input
                key={student.profilePicture}
                type="file"
                name="picture"
                required
                aria-label="Profile photo"
                aria-describedby="photo-help"
                className="max-w-full"
                accept="image/jpeg,image/png,image/gif,image/webp"
                disabled={busy}
              />
              <Button type="submit" size="sm" disabled={busy}>
                Save photo
              </Button>
            </photo.Form>
            {student.profilePicture && (
              <photo.Form
                method="post"
                encType="multipart/form-data"
                action={Route['/profile']}
              >
                <input type="hidden" name="intent" value="remove" />
                <Button
                  type="submit"
                  size="sm"
                  color="error"
                  variant="secondary"
                  disabled={busy}
                >
                  Remove photo
                </Button>
              </photo.Form>
            )}
          </div>
          <p role="status" className="mt-2">
            {busy ? 'Updating photo…' : photo.data?.message}
          </p>
        </details>
      </div>
    </header>
  );
}

function ProfileNavigation() {
  return (
    <nav>
      <ul className="sticky top-8 flex flex-col gap-6">
        <ProfileNavigationItem
          icon={<Settings size={20} />}
          label="General"
          to={Route['/profile/general']}
        />
        <ProfileNavigationItem
          icon={<Mail size={20} />}
          label="Email Addresses"
          to={Route['/profile/emails']}
        />

        <Divider />

        <ProfileNavigationItem
          icon={<Flag size={20} />}
          label="Personal"
          to={Route['/profile/personal']}
        />
        <ProfileNavigationItem
          icon={<LinkIcon size={20} />}
          label="Socials"
          to={Route['/profile/socials']}
        />
        <ProfileNavigationItem
          icon={<Zap size={20} />}
          label="Integrations"
          to={Route['/profile/integrations']}
        />
        <ProfileNavigationItem
          icon={<Smile size={20} />}
          label="Icebreakers"
          to={Route['/profile/icebreakers']}
        />

        <Divider />

        <ProfileNavigationItem
          icon={<Briefcase size={20} />}
          label="Work History"
          to={Route['/profile/work']}
        />
        <ProfileNavigationItem
          icon={<BookOpen size={20} />}
          label="Education History"
          to={Route['/profile/education']}
        />

        <Divider />

        <ProfileNavigationItem
          icon={<Send size={20} />}
          label="Referrals"
          to={Route['/profile/referrals']}
        />
      </ul>
    </nav>
  );
}

type ProfileNavigationItemProps = {
  icon: React.ReactNode;
  label: string;
  to: string;
};

function ProfileNavigationItem({
  icon,
  label,
  to,
}: ProfileNavigationItemProps) {
  return (
    <li>
      <NavLink
        className={({ isActive }) => {
          return cx(
            'flex items-center gap-2',
            'hover:text-primary',
            isActive ? 'text-primary' : 'text-black'
          );
        }}
        to={to}
      >
        {icon} {label}
      </NavLink>
    </li>
  );
}
