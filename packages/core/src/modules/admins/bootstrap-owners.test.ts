import { expect, test } from 'bun:test';

import { db } from '@oyster/db';

import { bootstrapOwners } from './bootstrap-owners';

const alex = { firstName: 'Alex', lastName: 'Lee', email: 'Alex@example.com' };
const sam = { firstName: 'Sam', lastName: 'Roy', email: 'sam@example.com' };
const owners = JSON.stringify([alex, sam]);

test('concurrent deployments create the owners only once', async () => {
  const counts = await Promise.all([
    bootstrapOwners(owners),
    bootstrapOwners(owners),
  ]);

  expect(counts.sort()).toEqual([0, 2]);
  const rows = await db
    .selectFrom('admins')
    .select(['email', 'role', 'deletedAt'])
    .orderBy('email')
    .execute();

  expect(rows).toEqual([
    { email: 'alex@example.com', role: 'owner', deletedAt: null },
    { email: 'sam@example.com', role: 'owner', deletedAt: null },
  ]);
});

test('later starts respect demotions and removals even with the original list', async () => {
  await bootstrapOwners(owners);
  await db
    .updateTable('admins')
    .set({ role: 'admin' })
    .where('email', '=', sam.email)
    .execute();
  await db
    .deleteFrom('admins')
    .where('email', '=', 'alex@example.com')
    .execute();
  expect(await bootstrapOwners(owners)).toBe(0);
  expect(await bootstrapOwners(undefined)).toBe(0);
  expect(
    await db.selectFrom('admins').select(['email', 'role']).execute()
  ).toEqual([{ email: sam.email, role: 'admin' }]);
});

test('conflicts roll back the whole batch and allow a corrected retry', async () => {
  await db
    .insertInto('admins')
    .values({
      ...sam,
      id: 'existing',
      email: sam.email.toUpperCase(),
      role: 'owner',
      deletedAt: new Date(),
    })
    .execute();
  const error = await bootstrapOwners(owners).catch(
    (err: Error) => err.message
  );

  expect(error).toContain('conflicts');
  expect(await db.selectFrom('admins').select('id').execute()).toEqual([
    { id: 'existing' },
  ]);
  await db
    .updateTable('admins')
    .set({ deletedAt: null })
    .where('id', '=', 'existing')
    .execute();
  expect(await bootstrapOwners(owners)).toBe(1);
});

test('empty or invalid settings cannot initialize a fresh database', async () => {
  for (const value of [
    undefined,
    'bad json',
    '[]',
    JSON.stringify([alex, { ...alex, email: 'alex@example.com' }]),
  ]) {
    const error = await bootstrapOwners(value).catch(
      (err: Error) => err.message
    );

    expect(error).toContain('INITIAL_OWNERS');
  }

  expect(await bootstrapOwners(owners)).toBe(2);
});
