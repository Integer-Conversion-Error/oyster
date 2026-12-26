import { randomInt } from 'node:crypto';
import { match } from 'ts-pattern';

import { db } from '@oyster/db';
import { MemberStatus } from '@oyster/types';
import { id } from '@oyster/utils';

import { job } from '@/infrastructure/bull';
import { sendEmail } from '@/modules/notifications/use-cases/send-email';
import { IS_DEVELOPMENT } from '@/shared/env';
import type {
  OneTimeCode,
  SendOneTimeCodeInput,
} from '../authentication.types';

export async function sendOneTimeCode({
  email,
  purpose,
}: SendOneTimeCodeInput) {
  const entity = await match(purpose)
    .with('admin_login', () => {
      return db
        .selectFrom('admins')
        .select(['admins.id', 'admins.firstName'])
        .where('admins.deletedAt', 'is', null)
        .where('admins.email', 'ilike', email)
        .executeTakeFirst();
    })
    .with('student_login', 'add_student_email', () => {
      return db
        .selectFrom('studentEmails')
        .leftJoin('students', 'students.id', 'studentEmails.studentId')
        .select(['students.id', 'students.firstName', 'students.status'])
        .where('studentEmails.deletedAt', 'is', null)
        .where((eb) =>
          eb(eb.fn('lower', ['studentEmails.email']), '=', email.toLowerCase())
        )
        .executeTakeFirst();
    })
    .exhaustive();

  const hasStudentStatus = entity && 'status' in entity;

  if (hasStudentStatus && entity.status !== MemberStatus.ACTIVE) {
    throw new Error(
      `This account is inactive. Please contact the TurkStack team for support.`
    );
  }

  if (!entity) {
    throw new Error(
      purpose === 'admin_login'
        ? `There was no admin found with this email (${email}).`
        : `There was no member found with this email (${email}).`
    );
  }

  const entityKey: keyof OneTimeCode = match(purpose)
    .with('admin_login', () => {
      return 'adminId' as const;
    })
    .with('student_login', 'add_student_email', () => {
      return 'studentId' as const;
    })
    .exhaustive();

  const oneTimeCode = await db
    .insertInto('oneTimeCodes')
    .returning(['id', 'value'])
    .values({
      [entityKey]: entity.id,
      email,
      id: id(),
      purpose,
      value: randomInt(1_000_000).toString().padStart(6, '0'),
    })
    .executeTakeFirstOrThrow();

  job(
    'one_time_code.expire',
    { oneTimeCodeId: oneTimeCode.id },
    { delay: 1000 * 60 * 10 }
  );

  if (!IS_DEVELOPMENT) {
    try {
      await sendEmail({
        to: email,
        name: 'one-time-code-sent',
        data: {
          code: oneTimeCode.value,
          firstName: entity.firstName!,
        },
      });
    } catch (error) {
      await db
        .deleteFrom('oneTimeCodes')
        .where('id', '=', oneTimeCode.id)
        .execute();
      throw error;
    }
  }

  return {
    id: oneTimeCode.id,
  };
}
