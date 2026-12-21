import { type Kysely } from 'kysely';

export async function up(db: Kysely<any>) {
  await db.schema
    .alterTable('applications')
    .alterColumn('linked_in_url', (column) => column.dropNotNull())
    .execute();
}

export async function down(db: Kysely<any>) {
  // Refuse rollback if it would require inventing profile URLs for applicants.
  await db.schema
    .alterTable('applications')
    .alterColumn('linked_in_url', (column) => column.setNotNull())
    .execute();
}
