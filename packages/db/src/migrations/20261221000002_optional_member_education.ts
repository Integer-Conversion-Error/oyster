import { type Kysely } from 'kysely';

const tables = ['applications', 'students'];
const fields = ['education_level', 'major', 'graduation_year'];

export async function up(db: Kysely<any>) {
  for (const table of tables) {
    for (const field of fields) {
      await db.schema
        .alterTable(table)
        .alterColumn(field, (col) => col.dropNotNull())
        .execute();
    }
  }
}

export async function down(db: Kysely<any>) {
  for (const table of tables) {
    for (const field of fields) {
      await db.schema
        .alterTable(table)
        .alterColumn(field, (col) => col.setNotNull())
        .execute();
    }
  }
}
