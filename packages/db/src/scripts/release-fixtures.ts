import { type Kysely, sql } from 'kysely';
import { strict as assert } from 'node:assert';

import { type DB } from '../shared/types';

type Database = Kysely<DB>;

// The production events branch predates the community fields. Insert the common
// columns first so this also exercises adding columns to populated tables.
export async function seedUpgrade(db: Database, community: boolean) {
  await sql`insert into student_emails (email) values
    ('owner@example.org'), ('friend@example.org')`.execute(db);
  await sql`insert into students
    (id, email, first_name, last_name, accepted_at, education_level, graduation_year,
     gender, major, other_demographics, race, profile_picture_key)
    select id, id || '@example.org', id, 'Example', now(), 'undergraduate', '2027',
           '', 'computer_science', '{}', '{}', 'members/' || id || '.png'
    from (values ('owner'), ('friend')) members(id)`.execute(db);
  await sql`insert into applications
    (id, first_name, last_name, email, education_level, graduation_year, gender,
     goals, contribution, linked_in_url, major, other_demographics, race, status)
    values ('app', 'Deniz', 'Example', 'deniz@stu.itu.edu.tr', 'undergraduate',
            2027, '', 'Learn', 'Volunteer', 'https://example.org/deniz',
            'computer_science', '{}', '{}', 'pending')`.execute(db);
  await sql`insert into events (id, name, start_time, end_time, type, hidden)
    values ('meeting', 'Çay', now(), now() + interval '1 hour', 'irl', false),
           ('private', 'Members', now(), now() + interval '1 hour', 'virtual', true)`.execute(
    db
  );
  await sql`insert into icebreaker_prompts (id, text)
    values ('release_check', 'Preserve this prompt')`.execute(db);

  if (community) {
    await sql`update students set memleket = 'İzmir', languages_spoken = '{tr,en}'
      where id = 'owner'`.execute(db);
    await sql`insert into saved_profiles (owner_id, profile_id) values ('owner', 'friend')`.execute(
      db
    );
    await sql`update applications set applicant_type = 'student', student_path = 'education',
      email_verified_at = now() where id = 'app'`.execute(db);
  } else {
    await sql`update events set is_public = true where id = 'meeting'`.execute(
      db
    );
  }
}

// A column addition is allowed. Changing an existing value, losing a row or
// introducing a duplicate in one of these tables is not.
export async function captureData(db: Database, hasCommunity: boolean) {
  const tables: Record<string, string> = {
    students: 'id',
    student_emails: 'email',
    applications: 'id',
    events: 'id',
  };

  if (hasCommunity) tables.saved_profiles = 'owner_id';

  const snapshots = await Promise.all(
    Object.entries(tables).map(async ([name, column]) => {
      const read = async () =>
        (
          await sql<{ row: Record<string, unknown> }>`
      select to_jsonb(t) as row from ${sql.table(name)} t
      order by ${sql.ref(column)}
    `.execute(db)
        ).rows;

      return { name, read, before: await read() };
    })
  );

  return async () => {
    for (const { name, read, before } of snapshots) {
      const after = await read();

      assert.equal(after.length, before.length, name + ' row count changed');
      before.forEach(({ row }, i) => {
        const current = after[i]!.row;

        for (const key of Object.keys(row)) {
          assert.deepEqual(
            current[key],
            row[key],
            name + '.' + key + ' changed'
          );
        }
      });
    }
  };
}

export async function verifyUpgrade(db: Database, community: boolean) {
  const visible = await db
    .selectFrom('events')
    .select('id')
    .where('isPublic', '=', true)
    .execute();

  // The public listing survives an events-first upgrade. A community-only
  // event must stay private even if it was visible on the member calendar.
  assert.deepEqual(visible, community ? [] : [{ id: 'meeting' }]);
  const application = await db
    .selectFrom('applications')
    .select(['applicantType', 'emailVerifiedAt'])
    .where('id', '=', 'app')
    .executeTakeFirstOrThrow();

  assert.equal(application.applicantType, community ? 'student' : null);
  assert.equal(application.emailVerifiedAt !== null, community);
  const prompt = await db
    .selectFrom('icebreakerPrompts')
    .select('text')
    .where('id', '=', 'release_check')
    .executeTakeFirstOrThrow();

  assert.equal(prompt.text, 'Preserve this prompt');
}
