import { db } from '@oyster/db';

import { job } from '@/infrastructure/bull';
import { type GetBullJobData } from '@/infrastructure/bull.types';

type StudentCreatedInput = GetBullJobData<'student.created'>;

export async function onMemberCreated(input: StudentCreatedInput) {
  const student = await db
    .selectFrom('students')
    .select(['email', 'firstName', 'id', 'lastName'])
    .where('id', '=', input.studentId)
    .executeTakeFirstOrThrow();

  job('student.engagement.backfill', {
    email: student.email,
    studentId: student.id,
  });

  job('airtable.record.create.member', {
    studentId: student.id,
  });

  job('mailchimp.add', {
    email: student.email,
    firstName: student.firstName,
    lastName: student.lastName,
  });
}
