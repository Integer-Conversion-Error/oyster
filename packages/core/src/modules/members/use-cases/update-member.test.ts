import { expect, test } from 'bun:test';

import { db } from '@oyster/db';
import { student1 } from '@oyster/db/test/constants';

import { updateMember } from './update-member';

async function location() {
  return db
    .selectFrom('students')
    .select(['currentLocation', 'currentLocationCoordinates'])
    .where('id', '=', student1.id)
    .executeTakeFirstOrThrow();
}

test('profile edits preserve matching coordinates and clear stale ones', async () => {
  await updateMember(student1.id, {
    currentLocation: 'Greenwich',
    currentLocationLatitude: 51.48,
    currentLocationLongitude: 0,
  });
  await updateMember(student1.id, { currentLocation: 'Greenwich' });
  await updateMember(student1.id, { headline: 'Developer' });
  expect((await location()).currentLocationCoordinates).toEqual({
    x: 0,
    y: 51.48,
  });

  await updateMember(student1.id, { currentLocation: 'Ottawa' });
  expect(await location()).toEqual({
    currentLocation: 'Ottawa',
    currentLocationCoordinates: null,
  });

  await updateMember(student1.id, {
    currentLocation: null,
    currentLocationLatitude: 51.48,
    currentLocationLongitude: 0,
  });
  expect(await location()).toEqual({
    currentLocation: null,
    currentLocationCoordinates: null,
  });
});
