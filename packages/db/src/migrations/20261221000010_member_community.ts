import { type Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>) {
  await db.schema
    .alterTable('students')
    .addColumn('memleket', 'text')
    .addColumn('languages_spoken', sql`text[]`, (col) =>
      col.notNull().defaultTo(sql`'{}'`)
    )
    .addColumn('turkiye_connections', sql`text[]`, (col) =>
      col.notNull().defaultTo(sql`'{}'`)
    )
    .execute();
}

export async function down(db: Kysely<any>) {
  await db.schema
    .alterTable('students')
    .dropColumn('turkiye_connections')
    .dropColumn('languages_spoken')
    .dropColumn('memleket')
    .execute();
}
