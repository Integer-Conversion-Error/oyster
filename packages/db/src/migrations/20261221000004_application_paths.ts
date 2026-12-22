import { type Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>) {
  await db.schema
    .alterTable('applications')
    .addColumn('applicant_type', 'text')
    .addColumn('student_path', 'text')
    .addColumn('position', 'text')
    .addColumn('organization', 'text')
    .addColumn('evidence_url', 'text')
    .addColumn('email_verified_at', 'timestamptz')
    .addColumn('confirmation_hash', 'text')
    .addColumn('confirmation_expires_at', 'timestamptz')
    .execute();
  await db.schema
    .alterTable('applications')
    .addCheckConstraint(
      'application_paths',
      sql`
    (applicant_type is null and student_path is null) or
    (applicant_type is not null and (
      (applicant_type = 'student' and student_path is not null and student_path in ('education','internship')) or
      (applicant_type = 'professional' and student_path is null)
    ))
  `
    )
    .execute();
}

export async function down(db: Kysely<any>) {
  await db.schema
    .alterTable('applications')
    .dropConstraint('application_paths')
    .execute();
  await db.schema
    .alterTable('applications')
    .dropColumn('applicant_type')
    .dropColumn('student_path')
    .dropColumn('position')
    .dropColumn('organization')
    .dropColumn('evidence_url')
    .dropColumn('email_verified_at')
    .dropColumn('confirmation_hash')
    .dropColumn('confirmation_expires_at')
    .execute();
}
