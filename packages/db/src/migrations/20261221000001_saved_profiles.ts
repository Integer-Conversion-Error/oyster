import { type Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>) {
  await db.schema
    .createTable('saved_profiles')
    .addColumn('owner_id', 'text', (col) =>
      col.notNull().references('students.id').onDelete('cascade')
    )
    .addColumn('profile_id', 'text', (col) =>
      col.notNull().references('students.id').onDelete('cascade')
    )
    .addColumn('saved_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`)
    )
    .addPrimaryKeyConstraint('saved_profiles_pk', ['owner_id', 'profile_id'])
    .addCheckConstraint(
      'saved_profiles_other_member',
      sql`owner_id <> profile_id`
    )
    .execute();
}

export async function down(db: Kysely<any>) {
  await db.schema.dropTable('saved_profiles').execute();
}
