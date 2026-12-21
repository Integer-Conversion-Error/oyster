import { type Kysely } from 'kysely';

export async function up(db: Kysely<any>) {
  // "hidden" controls the member calendar, which only supports virtual events.
  // Never publish existing events or third-party imports by default.
  await db.schema
    .alterTable('events')
    .addColumn('is_public', 'boolean', (column) =>
      column.notNull().defaultTo(false)
    )
    .execute();
}

export async function down(db: Kysely<any>) {
  await db.schema.alterTable('events').dropColumn('is_public').execute();
}
