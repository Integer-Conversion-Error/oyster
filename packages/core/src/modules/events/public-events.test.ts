import { expect, test } from 'bun:test';

import { db } from '@oyster/db';

import {
  createEvent,
  deleteEvent,
  listPublicEvents,
  updateEvent,
} from './events';

const hour = 3600000;
const now = Date.now();
const details = {
  description: 'Meet the speakers.',
  name: 'Project night',
  startTime: new Date(now + hour),
  endTime: new Date(now + 2 * hour),
};

test('the public schedule includes ongoing and upcoming listings in order and omits private fields', async () => {
  const online = { ...details, type: 'virtual' as const };
  const meetup = {
    ...details,
    type: 'irl' as const,
    name: 'Çay',
    startTime: new Date(now - hour),
  };

  await createEvent({ ...online, isPublic: true });
  await createEvent({ ...meetup, isPublic: true });
  await createEvent({
    ...online,
    name: 'Ended',
    isPublic: true,
    startTime: new Date(now - 2 * hour),
    endTime: new Date(now - hour),
  });
  await createEvent({ ...online, name: 'Members only', isPublic: false });
  await db
    .insertInto('events')
    .values({
      ...online,
      name: 'Imported',
      id: 'imported',
      hidden: false,
    })
    .execute();
  await db
    .updateTable('events')
    .set({
      externalLink: 'https://example.org/meeting',
      recordingLink: 'https://example.org/recording',
    })
    .execute();

  expect(await listPublicEvents()).toEqual([meetup, online]);
});

test('edits, unlisting and deletion change the feed without a site rebuild', async () => {
  await createEvent({ ...details, type: 'irl', isPublic: false });
  const { id } = await db
    .selectFrom('events')
    .select('id')
    .executeTakeFirstOrThrow();

  expect(await listPublicEvents()).toEqual([]);
  const revised = { ...details, name: 'Community projects' };

  await updateEvent(id, { ...revised, isPublic: true });
  expect(await listPublicEvents()).toEqual([{ ...revised, type: 'irl' }]);
  await updateEvent(id, { ...revised, isPublic: false });
  expect(await listPublicEvents()).toEqual([]);
  await updateEvent(id, { ...revised, isPublic: true });
  await deleteEvent(id);
  expect(await listPublicEvents()).toEqual([]);
});
