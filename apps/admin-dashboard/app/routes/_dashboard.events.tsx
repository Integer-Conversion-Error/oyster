import dayjs from 'dayjs';
import { Camera, Edit, Plus, RefreshCw, Trash2, Upload } from 'react-feather';
import {
  generatePath,
  Link,
  type LoaderFunctionArgs,
  Outlet,
  useLoaderData,
} from 'react-router';

import { ListSearchParams } from '@oyster/core/admin-dashboard/ui';
import { listEvents } from '@oyster/core/events';
import { useFeatures } from '@oyster/core/feature-flags/ui';
import { type Event, EventType } from '@oyster/types';
import {
  Button,
  Dashboard,
  Dropdown,
  Pagination,
  Pill,
  type SerializeFrom,
  Table,
  type TableColumnProps,
  useSearchParams,
} from '@oyster/ui';
import { toTitleCase } from '@oyster/utils';

import { Route } from '@/shared/constants';
import { getTimezone } from '@/shared/cookies.server';
import { ensureUserAuthenticated } from '@/shared/session.server';

export async function loader({ request }: LoaderFunctionArgs) {
  await ensureUserAuthenticated(request);

  const url = new URL(request.url);

  const timezone = getTimezone(request);

  const searchParams = ListSearchParams.parse({
    ...Object.fromEntries(url.searchParams),
    timezone,
  });

  const { events: _events, totalEvents } = await listEvents(searchParams, [
    'events.endTime',
    'events.id',
    'events.isPublic',
    'events.name',
    'events.startTime',
    'events.type',
    (eb) => {
      return eb
        .selectFrom('eventAttendees')
        .select(eb.fn.countAll<string>().as('count'))
        .whereRef('eventAttendees.eventId', '=', 'events.id')
        .as('attendees');
    },
    (eb) => {
      return eb
        .selectFrom('eventRegistrations')
        .select(eb.fn.countAll<string>().as('count'))
        .whereRef('eventRegistrations.eventId', '=', 'events.id')
        .as('registrations');
    },
  ]);

  const formatter = new Intl.NumberFormat();

  const events = _events.map(
    ({ attendees, endTime, registrations, startTime, ...event }) => {
      return {
        ...event,
        attendees: formatter.format(Number(attendees)),
        date: dayjs(startTime).tz(timezone).format('MM/DD/YY'),
        ended: endTime <= new Date(),
        endTime: dayjs(endTime).tz(timezone).format('h:mm A'),
        registrations: formatter.format(Number(registrations)),
        startTime: dayjs(startTime).tz(timezone).format('h:mm A'),
      };
    }
  );

  return {
    events,
    totalEvents,
  };
}

export default function EventsPage() {
  const flags = useFeatures();

  return (
    <>
      <Dashboard.Title>Events</Dashboard.Title>

      <Dashboard.Subheader>
        <Dashboard.SearchForm placeholder="Search by name..." />

        <div className="ml-auto flex items-center gap-2">
          {flags.airmeet && (
            <Button.Slot variant="secondary">
              <Link to={Route['/events/sync-airmeet-event']}>
                <RefreshCw size={16} /> Sync Airmeet Event
              </Link>
            </Button.Slot>
          )}
          <Button.Slot>
            <Link to={Route['/events/create']}>
              <Plus size={16} /> Create Event
            </Link>
          </Button.Slot>
        </div>
      </Dashboard.Subheader>

      <EventsTable />
      <EventsPagination />
      <Outlet />
    </>
  );
}

type EventInView = SerializeFrom<typeof loader>['events'][number];

function EventsTable() {
  const { events } = useLoaderData<typeof loader>();

  const columns: TableColumnProps<EventInView>[] = [
    {
      displayName: 'Event',
      size: '400',
      render: (event) => (
        <Link
          className="hover:underline"
          to={generatePath(Route['/events/:id/edit'], { id: event.id })}
        >
          {event.name}
        </Link>
      ),
    },
    {
      displayName: 'Public website',
      size: '160',
      render: (event) => {
        if (event.ended) return 'Ended';

        return event.isPublic ? (
          <Pill color="lime-100">Listed</Pill>
        ) : (
          'Unlisted'
        );
      },
    },
    {
      displayName: '# of Registrations',
      size: '160',
      render: (event) => event.registrations,
    },
    {
      displayName: '# of Attendees',
      size: '160',
      render: (event) => event.attendees,
    },
    {
      displayName: 'Type',
      size: '160',
      render: (event) => {
        const type = event.type as Event['type'];

        return type === 'irl' ? (
          <Pill color="lime-100">IRL</Pill>
        ) : (
          <Pill color="purple-100">{toTitleCase(event.type)}</Pill>
        );
      },
    },
    {
      displayName: 'Date',
      size: '160',
      render: (event) => event.date,
    },
    {
      displayName: 'Time',
      render: (event) => `${event.startTime} - ${event.endTime}`,
      size: '200',
    },
    {
      size: '48',
      sticky: true,
      render: (event) => <EventDropdown {...event} />,
    },
  ];

  return (
    <Table columns={columns} data={events} emptyMessage="No events found." />
  );
}

function EventsPagination() {
  const [searchParams] = useSearchParams(ListSearchParams);

  const { events, totalEvents } = useLoaderData<typeof loader>();

  return (
    <Pagination
      dataLength={events.length}
      page={searchParams.page}
      pageSize={searchParams.limit}
      totalCount={totalEvents}
    />
  );
}

function EventDropdown({ id, type }: EventInView) {
  return (
    <Dropdown.Root>
      <Table.Dropdown>
        <Dropdown.List>
          <Dropdown.Item>
            <Link
              preventScrollReset
              to={generatePath(Route['/events/:id/edit'], { id })}
            >
              <Edit /> Edit Event
            </Link>
          </Dropdown.Item>
          {type === EventType.IRL && (
            <Dropdown.Item>
              <Link
                preventScrollReset
                to={generatePath(Route['/events/:id/check-in'], { id })}
              >
                <Camera /> Check-In QR Code
              </Link>
            </Dropdown.Item>
          )}
          <Dropdown.Item>
            <Link
              preventScrollReset
              to={generatePath(Route['/events/:id/import'], { id })}
            >
              <Upload /> Import Attendees
            </Link>
          </Dropdown.Item>
          <Dropdown.Item>
            <Link
              preventScrollReset
              to={generatePath(Route['/events/:id/add-recording'], { id })}
            >
              <Upload /> Add Recording
            </Link>
          </Dropdown.Item>
          <Dropdown.Item>
            <Link
              preventScrollReset
              to={generatePath(Route['/events/:id/delete'], { id })}
            >
              <Trash2 /> Delete Event
            </Link>
          </Dropdown.Item>
        </Dropdown.List>
      </Table.Dropdown>

      <Table.DropdownOpenButton />
    </Dropdown.Root>
  );
}
