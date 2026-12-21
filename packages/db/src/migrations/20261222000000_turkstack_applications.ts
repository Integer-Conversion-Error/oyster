import { type Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>) {
  await db.schema
    .alterTable('applications')
    .addColumn('career_stage', 'text')
    .addColumn('community_connection', 'text')
    .addColumn('turkic_backgrounds', sql`text[]`, (c) =>
      c.notNull().defaultTo(sql`'{}'::text[]`)
    )
    .addColumn('other_turkic_background', 'text')
    .alterColumn('graduation_year', (c) => c.dropNotNull())
    .execute();

  await db.schema
    .alterTable('students')
    .alterColumn('graduation_year', (c) => c.dropNotNull())
    .execute();
}

export async function down(db: Kysely<any>) {
  // Refuse to invent graduation years on rollback.
  await db.schema
    .alterTable('students')
    .alterColumn('graduation_year', (c) => c.setNotNull())
    .execute();

  await db.schema
    .alterTable('applications')
    .alterColumn('graduation_year', (c) => c.setNotNull())
    .dropColumn('other_turkic_background')
    .dropColumn('turkic_backgrounds')
    .dropColumn('community_connection')
    .dropColumn('career_stage')
    .execute();
}
