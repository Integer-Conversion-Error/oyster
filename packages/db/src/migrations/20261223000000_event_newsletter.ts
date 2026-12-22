import { type Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>) {
  await db.schema
    .createTable('event_newsletter')
    .addColumn('email', 'text', (column) => column.primaryKey())
    .addColumn('language', 'text', (column) => column.notNull())
    .addColumn('requested_at', 'timestamptz', (column) =>
      column.notNull().defaultTo(sql`now()`)
    )
    .addColumn('confirmed_at', 'timestamptz')
    .addColumn('confirmation_token', 'uuid', (column) => column.unique())
    .addColumn('unsubscribe_token', 'uuid', (column) =>
      column.notNull().unique()
    )
    .execute();
}

export async function down(db: Kysely<any>) {
  await db.schema.dropTable('event_newsletter').execute();
}
