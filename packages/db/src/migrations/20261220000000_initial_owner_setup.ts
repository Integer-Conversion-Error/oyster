import { type Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>) {
  await db.schema
    .createTable('initial_owner_setup')
    .addColumn('id', 'text', (column) => column.primaryKey())
    .addColumn('completed_at', 'timestamptz', (column) =>
      column.notNull().defaultTo(sql`now()`)
    )
    .execute();
}

export async function down(db: Kysely<any>) {
  await db.schema.dropTable('initial_owner_setup').execute();
}
