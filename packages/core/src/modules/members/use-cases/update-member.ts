import { type UpdateObject } from 'kysely';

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
      .set({
        ...rest,
        ...(currentLocationLatitude &&
          currentLocationLongitude && {
            currentLocationCoordinates: point({
              x: currentLocationLongitude,
              y: currentLocationLatitude,
            }),
          }),
      })
      .where('id', '=', memberId)
      .execute();
  });
}
