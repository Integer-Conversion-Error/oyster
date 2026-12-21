import dayjs from 'dayjs';
import { type ExpressionBuilder, sql } from 'kysely';
import {
  Bookmark,
  BookOpen,
  Briefcase,
  Calendar,
  Globe,
  MapPin,
} from 'react-feather';
import {
  type ActionFunctionArgs,
  data,
  generatePath,
  Link,
  type LoaderFunctionArgs,
  Outlet,
  redirect,
  useLoaderData,
  useSearchParams,
} from 'react-router';
import { z } from 'zod';

import { listMembersInDirectory } from '@oyster/core/member-profile/server';
import {
  ListMembersInDirectoryWhere,
  ListSearchParams,
} from '@oyster/core/member-profile/ui';
import { type DB, db } from '@oyster/db';
import { ISO8601Date } from '@oyster/types';
import {
  Dashboard,
  Pagination,
  ProfilePicture,
  type SerializeFrom,
  Text,
} from '@oyster/ui';
import {
  FilterEmptyMessage,
  FilterItem,
  FilterList,
  FilterPopover,
  FilterRoot,
  FilterSearch,
  FilterTrigger,
  type FilterValue,
  ResetFiltersButton,
  useFilterContext,
} from '@oyster/ui/filter';
import { run, toEscapedString } from '@oyster/utils';

import { searchKey } from '@/shared/community';
import { SaveProfile } from '@/shared/components/save-profile';
import { Route } from '@/shared/constants';
import { useMixpanelTracker } from '@/shared/hooks/use-mixpanel-tracker';
import { ensureUserAuthenticated, user } from '@/shared/session.server';
import { formatName } from '@/shared/utils/format.utils';

const DirectorySearchParams = ListSearchParams.pick({
  limit: true,
  page: true,
})
  .merge(ListMembersInDirectoryWhere)
  .extend({ joinedDirectoryDate: ISO8601Date.optional().catch(undefined) });

type DirectorySearchParams = z.infer<typeof DirectorySearchParams>;

const Coordinates = z
  .string()
  .trim()
  .min(1)
  .nullable()
  .transform((value) => value?.split(',')?.map(Number))
  .catch(undefined);

export async function loader({ request }: LoaderFunctionArgs) {
  const viewerId = user(await ensureUserAuthenticated(request));

  const url = new URL(request.url);

  const savedOnly = url.searchParams.get('saved') === '1';
  const values = Object.fromEntries(url.searchParams);

  const searchParams = DirectorySearchParams.extend({
    location: Coordinates,
  }).parse({
    ...values,
    graduationYear: url.searchParams.getAll('graduationYear'),
  });

  const { location, limit, page, ...where } = searchParams;

  const [
    allCompanies,
    allLanguages,
    allGraduationYears,
    allHometowns,
    allLocations,
    allSchools,
    { members, totalCount },
  ] = await Promise.all([
    listAllCompanies(),
    listAllLanguages(),
    listAllGraduationYears(),
    listAllHometowns(),
    listAllLocations(),
    listAllSchools(),
    listMembersInDirectory({
      viewer: { id: viewerId, savedOnly },
      limit,
      page,
      where: {
        ...where,
        ...(searchParams.joinedDirectoryDate &&
          run(() => {
            const date = dayjs(searchParams.joinedDirectoryDate).tz(
              'America/Los_Angeles',
              true
            );

            return {
              joinedDirectoryAfter: date.startOf('day').toDate(),
              joinedDirectoryBefore: date.endOf('day').toDate(),
            };
          })),
        location: null,
        locationLatitude: location?.[1] || null,
        locationLongitude: location?.[0] || null,
      },
    }),
  ]);

  if (savedOnly && !members.length && page > 1) {
    url.searchParams.delete('page');

    return redirect(url.pathname + url.search);
  }

  return {
    viewerId,
    savedOnly,
    allCompanies,
    allLanguages,
    allGraduationYears,
    allHometowns,
    allLocations,
    allSchools,
    limit: searchParams.limit,
    members,
    page: searchParams.page,
    totalCount,
  };
}

type Company = {
  count: number;
  id: string;
  name: string;
};

async function listAllCompanies() {
  const rows = await db
    .selectFrom('workExperiences')
    .innerJoin('companies', 'companies.id', 'workExperiences.companyId')
    .innerJoin('students', 'students.id', 'workExperiences.studentId')
    .select([
      'companies.id',
      'companies.name',
      (eb) => {
        return eb.fn.count('workExperiences.studentId').distinct().as('count');
      },
    ])
    .groupBy('companies.id')
    .where('students.joinedMemberDirectoryAt', 'is not', null)
    .where('workExperiences.deletedAt', 'is', null)
    .orderBy('count', 'desc')
    .orderBy('companies.name', 'asc')
    .execute();

  const companies = rows as Company[];

  return companies;
}

async function listAllLanguages() {
  return db
    .selectFrom('students')
    .select(sql<string>`unnest(languages_spoken)`.as('name'))
    .where('joinedMemberDirectoryAt', 'is not', null)
    .distinct()
    .orderBy('name')
    .execute();
}

async function listAllGraduationYears() {
  const years = await db
    .selectFrom('students')
    .select(['graduationYear', (eb) => eb.fn.countAll().as('count')])
    .where('students.joinedMemberDirectoryAt', 'is not', null)
    .where('graduationYear', 'is not', null)
    .$narrowType<{ graduationYear: string }>()
    .groupBy('graduationYear')
    .orderBy('graduationYear', 'desc')
    .execute();

  return years;
}

function coordinates(
  eb: ExpressionBuilder<DB, 'students'>,
  column: 'currentLocationCoordinates'
) {
  return sql<string>`concat(${eb.ref(column)}[0], ',', ${eb.ref(column)}[1])`;
}

async function listAllHometowns() {
  return db
    .selectFrom('students')
    .select(['memleket as name', (eb) => eb.fn.countAll().as('count')])
    .where('joinedMemberDirectoryAt', 'is not', null)
    .where('memleket', 'is not', null)
    .groupBy('memleket')
    .orderBy('memleket')
    .$narrowType<{ name: string }>()
    .execute();
}

async function listAllLocations() {
  const rows = await db
    .selectFrom('students')
    .select([
      'currentLocation',
      (eb) => coordinates(eb, 'currentLocationCoordinates').as('coordinates'),
      (eb) => eb.fn.countAll().as('count'),
    ])
    .groupBy([
      'currentLocation',
      (eb) => coordinates(eb, 'currentLocationCoordinates'),
    ])
    .where('currentLocation', 'is not', null)
    .where('currentLocationCoordinates', 'is not', null)
    .where('students.joinedMemberDirectoryAt', 'is not', null)
    .orderBy('count', 'desc')
    .orderBy('currentLocation', 'asc')
    .execute();

  // This is janky, but we're doing this because there are some locations
  // that have the same coordinates. We should figure out a way to do this
  // unique check in the database while still maintaining our sort order.

  const map: Record<
    string,
    { coordinates: string; count: number; name: string }
  > = {};

  rows.forEach((row) => {
    if (row.coordinates in map) {
      map[row.coordinates].count += Number(row.count);

      return;
    }

    map[row.coordinates] = {
      coordinates: row.coordinates,
      count: Number(row.count),
      name: row.currentLocation!,
    };
  });

  const locations = Object.values(map).sort((a, b) => b.count - a.count);

  return locations;
}

async function listAllSchools() {
  const schools = await db
    .selectFrom('schools')
    .innerJoin(
      (eb) => {
        return eb
          .selectFrom('students')
          .select(['students.id as studentId', 'schoolId'])
          .where('joinedMemberDirectoryAt', 'is not', null)
          .union(
            // This union automatically removes duplicates...
            eb
              .selectFrom('educations')
              .innerJoin('students', 'students.id', 'educations.studentId')
              .select(['educations.studentId', 'educations.schoolId'])
              .where('students.joinedMemberDirectoryAt', 'is not', null)
              .where('educations.deletedAt', 'is', null)
          )
          .as('combined');
      },
      (join) => {
        return join.onRef('schools.id', '=', 'combined.schoolId');
      }
    )
    .select([
      'schools.id',
      'schools.name',
      (eb) => eb.fn.count('combined.studentId').as('count'),
    ])
    .groupBy('schools.id')
    .orderBy('count', 'desc')
    .orderBy('schools.name', 'asc')
    .execute();

  return schools;
}

export async function action({ request }: ActionFunctionArgs) {
  const ownerId = user(await ensureUserAuthenticated(request));
  const input = z
    .object({
      profileId: z.string().min(1),
      intent: z.enum(['save', 'remove']),
    })
    .safeParse(Object.fromEntries(await request.formData()));

  if (!input.success || input.data.profileId === ownerId)
    return data({ error: 'Invalid profile.' }, { status: 400 });
  const { profileId, intent } = input.data;

  if (intent === 'remove') {
    await db
      .deleteFrom('savedProfiles')
      .where('ownerId', '=', ownerId)
      .where('profileId', '=', profileId)
      .execute();
  } else {
    const eligible = await db
      .selectFrom('students')
      .select('id')
      .where('id', 'in', [ownerId, profileId])
      .where('joinedMemberDirectoryAt', 'is not', null)
      .execute();

    if (eligible.length !== 2)
      return data({ error: 'Profile unavailable.' }, { status: 404 });
    await db
      .insertInto('savedProfiles')
      .values({ ownerId, profileId })
      .onConflict((oc) => oc.columns(['ownerId', 'profileId']).doNothing())
      .execute();
  }

  return { saved: intent === 'save' };
}

export function ErrorBoundary() {
  return <></>;
}

export default function DirectoryPage() {
  const { savedOnly } = useLoaderData<typeof loader>();
  const [params, setParams] = useSearchParams();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Text variant="2xl">Directory 🗂️</Text>
        <button
          type="button"
          aria-pressed={savedOnly}
          className="flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium hover:bg-gray-100 aria-pressed:border-primary aria-pressed:text-primary"
          onClick={() => {
            const next = new URLSearchParams(params);

            next.delete('page');
            if (savedOnly) next.delete('saved');
            else next.set('saved', '1');
            setParams(next);
          }}
        >
          <Bookmark
            size={16}
            aria-hidden="true"
            fill={savedOnly ? 'currentColor' : 'none'}
          />{' '}
          Saved profiles
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <Dashboard.SearchForm placeholder="Search by name or email..." />

        <div className="flex flex-wrap items-center gap-2">
          <SchoolFilter />
          <CompanyFilter />
          <LocationFilter />
          <LanguageFilter />
          <GraduationYearFilter />
          <HometownFilter />
          <ResetFiltersButton />
        </div>
      </div>

      <MembersGrid />
      <DirectoryPagination />
      <Outlet />
    </>
  );
}

function DirectoryPagination() {
  const { limit, members, page, totalCount } = useLoaderData<typeof loader>();

  return (
    <Pagination
      dataLength={members.length}
      page={page}
      pageSize={limit}
      totalCount={totalCount}
    />
  );
}

function MembersGrid() {
  const { members, savedOnly } = useLoaderData<typeof loader>();

  if (!members.length) {
    return (
      <div className="mt-4">
        <Text color="gray-500">
          {savedOnly
            ? 'No saved profiles to show. Bookmark a member or clear your filters.'
            : 'There were no members found.'}
        </Text>
      </div>
    );
  }

  return (
    <ul className="grid grid-cols-1 gap-2 overflow-auto @[800px]:grid-cols-2 @[1200px]:grid-cols-3">
      {members.map((member) => {
        return <MemberItem key={member.id} member={member} />;
      })}
    </ul>
  );
}

type MemberInView = SerializeFrom<typeof loader>['members'][number];

function MemberItem({ member }: { member: MemberInView }) {
  const { viewerId } = useLoaderData<typeof loader>();
  const { trackFromClient } = useMixpanelTracker();

  return (
    <li className="flex items-center gap-1">
      <Link
        className="grid min-w-0 flex-1 grid-cols-[3rem,1fr] items-center gap-4 rounded-2xl p-2 hover:bg-gray-100 sm:grid-cols-[4rem,1fr]"
        onClick={() => {
          trackFromClient({
            event: 'Directory - Profile Clicked',
            properties: undefined,
          });
        }}
        to={generatePath(Route['/directory/:id'], { id: member.id })}
      >
        <ProfilePicture
          initials={member.firstName[0] + member.lastName[0]}
          src={member.profilePicture || undefined}
          size="64"
        />

        <div>
          <Text variant="xl">
            {formatName({
              firstName: member.firstName,
              lastName: member.lastName,
              preferredName: member.preferredName,
            })}
          </Text>

          <Text className="line-clamp-2" color="gray-500" variant="sm">
            {member.headline}
          </Text>
        </div>
      </Link>
      {member.id !== viewerId && (
        <SaveProfile
          compact
          id={member.id}
          name={member.firstName + ' ' + member.lastName}
          saved={member.saved}
        />
      )}
    </li>
  );
}

// Filtering

function CompanyFilter() {
  const [searchParams] = useSearchParams();
  const { allCompanies } = useLoaderData<typeof loader>();

  const company = searchParams.get('company');

  const options: FilterValue[] = allCompanies.map((value) => {
    return {
      color: 'pink-100',
      label: value.name,
      value: value.id,
    };
  });

  const selectedValues = options.filter((value) => {
    return company === value.value;
  });

  return (
    <FilterRoot name="company" selectedValues={selectedValues}>
      <FilterTrigger icon={<Briefcase />}>Company</FilterTrigger>

      <FilterPopover>
        <FilterSearch />
        <CompanyList />
      </FilterPopover>
    </FilterRoot>
  );
}

function CompanyList() {
  const { allCompanies } = useLoaderData<typeof loader>();
  const { search } = useFilterContext();

  let filteredCompanies = allCompanies;

  if (search) {
    const regex = new RegExp(toEscapedString(search), 'i');

    filteredCompanies = allCompanies.filter((company) => {
      return regex.test(company.name);
    });
  }

  if (!filteredCompanies.length) {
    return <FilterEmptyMessage>No companies found.</FilterEmptyMessage>;
  }

  return (
    <FilterList>
      {filteredCompanies.map((company) => {
        return (
          <FilterItem
            key={company.id}
            label={`${company.name} (${company.count})`}
            value={company.id}
          />
        );
      })}
    </FilterList>
  );
}

function LanguageFilter() {
  const [searchParams] = useSearchParams();
  const { allLanguages } = useLoaderData<typeof loader>();

  const language = searchParams.get('language');

  const options: FilterValue[] = allLanguages.map((value) => {
    return {
      color: 'lime-100',
      label: value.name,
      value: value.name,
    };
  });

  const selectedValues = options.filter((value) => {
    return language === value.value;
  });

  return (
    <FilterRoot name="language" selectedValues={selectedValues}>
      <FilterTrigger icon={<Globe />}>Language</FilterTrigger>

      <FilterPopover>
        <FilterSearch />
        <LanguageList />
      </FilterPopover>
    </FilterRoot>
  );
}

function LanguageList() {
  const { allLanguages } = useLoaderData<typeof loader>();
  const { search } = useFilterContext();

  let filteredLanguages = allLanguages;

  if (search) {
    const regex = new RegExp(toEscapedString(search), 'i');

    filteredLanguages = allLanguages.filter((language) => {
      return regex.test(language.name);
    });
  }

  if (!filteredLanguages.length) {
    return <FilterEmptyMessage>No languages found.</FilterEmptyMessage>;
  }

  return (
    <FilterList>
      {filteredLanguages.map((language) => {
        return (
          <FilterItem
            key={language.name}
            label={language.name}
            value={language.name}
          />
        );
      })}
    </FilterList>
  );
}

function GraduationYearFilter() {
  const [searchParams] = useSearchParams();
  const { allGraduationYears } = useLoaderData<typeof loader>();

  const graduationYears = searchParams.getAll('graduationYear');

  const options: FilterValue[] = allGraduationYears.map((value) => {
    return {
      color: 'amber-100',
      label: value.graduationYear,
      value: value.graduationYear,
    };
  });

  const selectedValues = options.filter((value) => {
    return graduationYears.includes(value.value);
  });

  return (
    <FilterRoot multiple name="graduationYear" selectedValues={selectedValues}>
      <FilterTrigger icon={<Calendar />}>Graduation Year</FilterTrigger>

      <FilterPopover>
        <FilterList>
          {allGraduationYears.map((year) => {
            return (
              <FilterItem
                key={year.graduationYear}
                label={`${year.graduationYear} (${year.count})`}
                value={year.graduationYear}
              />
            );
          })}
        </FilterList>
      </FilterPopover>
    </FilterRoot>
  );
}

function HometownFilter() {
  const [searchParams] = useSearchParams();
  const { allHometowns } = useLoaderData<typeof loader>();

  const hometown = searchParams.get('hometown');

  const options: FilterValue[] = allHometowns.map((value) => {
    return {
      color: 'orange-100',
      label: value.name,
      value: value.name,
    };
  });

  const selectedValues = options.filter((value) => {
    return hometown === value.value;
  });

  return (
    <FilterRoot name="hometown" selectedValues={selectedValues}>
      <FilterTrigger icon={<MapPin />}>Memleket</FilterTrigger>

      <FilterPopover align="right">
        <FilterSearch />
        <HometownList />
      </FilterPopover>
    </FilterRoot>
  );
}

function HometownList() {
  const { allHometowns } = useLoaderData<typeof loader>();
  const { search } = useFilterContext();

  let filteredHometowns = allHometowns;

  if (search) {
    filteredHometowns = allHometowns.filter((hometown) => {
      return searchKey(hometown.name).includes(searchKey(search));
    });
  }

  if (!filteredHometowns.length) {
    return <FilterEmptyMessage>No hometowns found.</FilterEmptyMessage>;
  }

  return (
    <>
      <FilterList>
        {filteredHometowns.map((hometown) => {
          return (
            <FilterItem
              key={hometown.name}
              label={`${hometown.name} (${hometown.count})`}
              value={hometown.name}
            />
          );
        })}
      </FilterList>
    </>
  );
}

function LocationFilter() {
  const [searchParams] = useSearchParams();
  const { allLocations } = useLoaderData<typeof loader>();

  const location = searchParams.get('location');

  const options: FilterValue[] = allLocations.map((value) => {
    return {
      color: 'purple-100',
      label: value.name,
      value: value.coordinates,
    };
  });

  const selectedValues = options.filter((value) => {
    return location === value.value;
  });

  return (
    <FilterRoot name="location" selectedValues={selectedValues}>
      <FilterTrigger icon={<MapPin />}>Location</FilterTrigger>

      <FilterPopover align="right">
        <FilterSearch />
        <LocationList />
      </FilterPopover>
    </FilterRoot>
  );
}

function LocationList() {
  const { allLocations } = useLoaderData<typeof loader>();
  const { search } = useFilterContext();

  let filteredLocations = allLocations;

  if (search) {
    const regex = new RegExp(toEscapedString(search), 'i');

    filteredLocations = allLocations.filter((location) => {
      return regex.test(location.name);
    });
  }

  if (!filteredLocations.length) {
    return <FilterEmptyMessage>No locations found.</FilterEmptyMessage>;
  }

  return (
    <>
      <FilterList>
        {filteredLocations.map((location) => {
          return (
            <FilterItem
              key={location.coordinates}
              label={`${location.name} (${location.count})`}
              value={location.coordinates}
            />
          );
        })}
      </FilterList>

      <FilterEmptyMessage>
        Results will include members within a 25 mile radius of the selected
        location.
      </FilterEmptyMessage>
    </>
  );
}

function SchoolFilter() {
  const [searchParams] = useSearchParams();
  const { allSchools } = useLoaderData<typeof loader>();

  const school = searchParams.get('school');

  const options: FilterValue[] = allSchools.map((value) => {
    return {
      color: 'cyan-100',
      label: value.name,
      value: value.id,
    };
  });

  const selectedValues = options.filter((value) => {
    return school === value.value;
  });

  return (
    <FilterRoot name="school" selectedValues={selectedValues}>
      <FilterTrigger icon={<BookOpen />}>School</FilterTrigger>

      <FilterPopover>
        <FilterSearch />
        <SchoolList />
      </FilterPopover>
    </FilterRoot>
  );
}

function SchoolList() {
  const { allSchools } = useLoaderData<typeof loader>();
  const { search } = useFilterContext();

  let filteredSchools = allSchools;

  if (search) {
    const regex = new RegExp(toEscapedString(search), 'i');

    filteredSchools = allSchools.filter((school) => {
      return regex.test(school.name);
    });
  }

  if (!filteredSchools.length) {
    return <FilterEmptyMessage>No schools found.</FilterEmptyMessage>;
  }

  return (
    <FilterList>
      {filteredSchools.map((school) => {
        return (
          <FilterItem
            key={school.id}
            label={`${school.name} (${school.count})`}
            value={school.id}
          />
        );
      })}
    </FilterList>
  );
}
