import { db } from '@oyster/db';
import { id } from '@oyster/utils';

import { AddAdminInput, AdminRole } from './admins.types';

const OwnerList = AddAdminInput.pick({
  email: true,
  firstName: true,
  lastName: true,
})
  .strict()
  .array()
  .min(1);

function readOwners(value: string) {
  try {
    const owners = OwnerList.parse(JSON.parse(value));

    if (new Set(owners.map((owner) => owner.email)).size === owners.length) {
      return owners;
    }
  } catch {
    // Keep the private owner list out of validation errors.
  }

  throw new Error('Invalid INITIAL_OWNERS. Expected unique emails and names.');
}

export async function bootstrapOwners(value: string | undefined) {
  if (!value) {
    const completed = await db
      .selectFrom('initialOwnerSetup')
      .select('id')
      .where('id', '=', 'owners')
      .executeTakeFirst();

    if (completed) {
      return 0;
    }

    const owner = await db
      .selectFrom('admins')
      .select('id')
      .where('role', '=', AdminRole.OWNER)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();

    if (!owner) {
      throw new Error(
        'Set INITIAL_OWNERS before starting a new admin dashboard.'
      );
    }

    return 0;
  }

  return db.transaction().execute(async (trx) => {
    // Concurrent starts wait on this key. Failure rolls it back with the owners.
    const firstRun = await trx
      .insertInto('initialOwnerSetup')
      .values({ id: 'owners' })
      .onConflict((oc) => oc.column('id').doNothing())
      .returning('id')
      .executeTakeFirst();

    if (!firstRun) {
      return 0;
    }

    const owners = readOwners(value);
    let created = 0;

    for (const owner of owners) {
      const matches = await trx
        .selectFrom('admins')
        .select(['role', 'deletedAt'])
        .where((eb) => eb(eb.fn<string>('lower', ['email']), '=', owner.email))
        .forUpdate()
        .execute();

      if (matches.length) {
        if (
          matches.length !== 1 ||
          matches[0].role !== AdminRole.OWNER ||
          matches[0].deletedAt
        ) {
          throw new Error(
            'Initial owner conflicts with an existing admin. No changes made.'
          );
        }

        continue;
      }

      await trx
        .insertInto('admins')
        .values({ ...owner, id: id(), role: AdminRole.OWNER })
        .execute();
      created++;
    }

    return created;
  });
}
