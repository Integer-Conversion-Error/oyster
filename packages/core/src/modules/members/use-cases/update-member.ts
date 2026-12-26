import { type ExpressionBuilder, type UpdateObject } from 'kysely';

import { type DB, db, point } from '@oyster/db';
import { type Student } from '@oyster/types';

type UpdateMemberData = Omit<
  UpdateObject<DB, 'students'>,
  'currentLocationCoordinates' | 'hometownCoordinates'
> &
  Partial<
    Pick<Student, 'currentLocationLatitude' | 'currentLocationLongitude'>
  >;

export async function updateMember(memberId: string, data: UpdateMemberData) {
  await db.transaction().execute(async (trx) => {
    const { currentLocationLatitude, currentLocationLongitude, ...rest } = data;

    await trx
      .updateTable('students')
      .set((eb) => ({
        ...rest,
        currentLocationCoordinates: locationCoordinates(
          eb,
          rest.currentLocation,
          currentLocationLatitude,
          currentLocationLongitude
        ),
      }))
      .where('id', '=', memberId)
      .execute();
  });
}

function locationCoordinates(
  eb: ExpressionBuilder<DB, 'students'>,
  city: UpdateMemberData['currentLocation'],
  latitude?: number | null,
  longitude?: number | null
) {
  if (city === undefined) return undefined;
  if (!city) return null;

  if (latitude != null && longitude != null) {
    return point({ x: longitude, y: latitude });
  }

  // Manual input has no coordinates. Preserve the existing point only when
  // the city is unchanged, so unrelated profile edits don't erase it.
  return eb
    .case()
    .when('currentLocation', '=', city)
    .then(eb.ref('currentLocationCoordinates'))
    .else(null)
    .end();
}
