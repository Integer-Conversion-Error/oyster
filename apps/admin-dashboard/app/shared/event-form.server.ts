import dayjs from 'dayjs';
import {
  type ActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  redirect,
} from 'react-router';
import { z } from 'zod';

import { createEvent, getEvent, updateEvent } from '@oyster/core/events';
import { Event } from '@oyster/types';
import { validateForm } from '@oyster/ui';

import { Route } from '@/shared/constants';
import { getTimezone } from '@/shared/cookies.server';
import {
  commitSession,
  ensureUserAuthenticated,
  toast,
} from '@/shared/session.server';

const localFormat = 'YYYY-MM-DDTHH:mm';

export async function loader({ params, request }: LoaderFunctionArgs) {
  await ensureUserAuthenticated(request);
  const timezone = getTimezone(request);

  if (!params.id) return { event: null, timezone };

  const event = await getEvent(params.id, [
    'name',
    'type',
    'description',
    'isPublic',
    'startTime',
    'endTime',
  ]);

  if (!event) throw new Response(null, { status: 404 });

  return {
    timezone,
    event: {
      ...event,
      startTime: dayjs(event.startTime).tz(timezone).format(localFormat),
      endTime: dayjs(event.endTime).tz(timezone).format(localFormat),
    },
  };
}

const localTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
const EventFormData = Event.pick({
  description: true,
  name: true,
  type: true,
}).extend({
  endTime: localTime,
  startTime: localTime,
  isPublic: z.literal('1').optional().transform(Boolean),
});

export async function action({ params, request }: ActionFunctionArgs) {
  const session = await ensureUserAuthenticated(request);
  const result = await validateForm(request, EventFormData);

  if (!result.ok) {
    return data(result, { status: 400 });
  }

  const { description, isPublic, name, type } = result.data;
  const timezone = getTimezone(request);
  const start = dayjs.tz(result.data.startTime, timezone);
  const end = dayjs.tz(result.data.endTime, timezone);

  if (
    start.format(localFormat) !== result.data.startTime ||
    end.format(localFormat) !== result.data.endTime ||
    !end.isAfter(start)
  ) {
    return data(
      { error: 'Choose valid local times with the end after the start.' },
      { status: 400 }
    );
  }

  const details = {
    name,
    description,
    isPublic,
    startTime: start.toDate(),
    endTime: end.toDate(),
  };

  if (params.id) {
    const updated = await updateEvent(params.id, details);

    if (!updated) throw new Response(null, { status: 404 });
  } else {
    await createEvent({ ...details, type });
  }

  toast(session, {
    message: `${params.id ? 'Updated' : 'Created'} ${name}.`,
  });

  return redirect(Route['/events'], {
    headers: {
      'Set-Cookie': await commitSession(session),
    },
  });
}
