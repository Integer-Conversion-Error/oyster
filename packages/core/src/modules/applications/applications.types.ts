import { z } from 'zod';

import { Application, BooleanInput, type ExtractValue } from '@oyster/types';

// Enums

export const ApplicationRejectionReason = {
  BAD_LINKEDIN: 'bad_linkedin',
  EMAIL_ALREADY_USED: 'email_already_used',
  EMAIL_BOUNCED: 'email_bounced',
  INELIGIBLE_MAJOR: 'ineligible_major',
  IS_INTERNATIONAL: 'is_international',
  LINKEDIN_ALREADY_USED: 'linkedin_already_used',
  NOT_UNDERGRADUATE: 'not_undergraduate',
  OTHER: 'other',
} as const;

export const ApplicationStatus = {
  ACCEPTED: 'accepted',
  PENDING: 'pending',
  REJECTED: 'rejected',
} as const;

export const AutoReviewJobStatus = {
  DONE: 'DONE',
  FAILED: 'FAILED',
  QUEUED: 'QUEUED',
} as const;

export type ApplicationRejectionReason = ExtractValue<
  typeof ApplicationRejectionReason
>;

export type ApplicationStatus = ExtractValue<typeof ApplicationStatus>;

export type AutoReviewJobStatus = ExtractValue<typeof AutoReviewJobStatus>;

// Use Cases

export const ApplicantType = z.enum(['student', 'professional']);
export type ApplicantType = z.infer<typeof ApplicantType>;

export const ApplicationFields = Application.pick({
  contribution: true,
  educationLevel: true,
  email: true,
  firstName: true,
  gender: true,
  goals: true,
  graduationMonth: true,
  graduationYear: true,
  lastName: true,
  linkedInUrl: true,
  major: true,
  otherDemographics: true,
  otherMajor: true,
  otherSchool: true,

  referralId: true,
  schoolId: true,
})
  .partial({
    educationLevel: true,
    major: true,
    graduationMonth: true,
    graduationYear: true,
  })
  .extend({
    applicantType: ApplicantType,
    studentPath: z.enum(['education', 'internship']).optional(),
    position: z.string().trim().max(120).optional(),
    organization: z.string().trim().max(160).optional(),
    evidenceUrl: z
      .string()
      .trim()
      .max(500)
      .url()
      .regex(/^https:\/\//i, 'Use an HTTPS link.')
      .optional()
      .or(z.literal('')),
    codeOfConduct: BooleanInput.refine(
      (value) => value,
      'Please agree to the code of conduct.'
    ),
  });

export const ApplyInput = ApplicationFields.superRefine((input, ctx) => {
  const fail = (key: keyof typeof input, message: string) =>
    ctx.addIssue({ code: 'custom', path: [key], message });
  const linkedin = URL.canParse(input.linkedInUrl)
    ? new URL(input.linkedInUrl)
    : null;
  if (
    !linkedin ||
    !/^(?:[a-z]+\.)?linkedin\.com$/.test(linkedin.hostname) ||
    !/^\/in\/[^/]+/.test(linkedin.pathname)
  )
    fail('linkedInUrl', 'Enter a LinkedIn profile URL.');
  if (input.applicantType === 'professional') {
    if (!input.position) fail('position', 'Enter your role or area of work.');
    return;
  }
  if (!input.studentPath)
    return fail('studentPath', 'Select your current situation.');
  if (input.studentPath === 'internship') {
    if (!input.organization)
      fail('organization', 'Enter your internship host.');
    if (!input.position) fail('position', 'Enter your internship role.');
    return;
  }
  if (!input.schoolId && !input.otherSchool?.trim())
    fail('schoolId', 'Select your school or enter its name under Other.');
  if (!input.major) fail('major', 'Select your field of study.');
  if (input.major === 'other' && !input.otherMajor?.trim())
    fail('otherMajor', 'Enter your field of study.');
  if (!input.educationLevel)
    fail('educationLevel', 'Select your education level.');
  if (!input.graduationMonth || !Number.isInteger(input.graduationMonth))
    fail('graduationMonth', 'Select a graduation month.');
  const now = new Date();
  const year = input.graduationYear;
  if (
    !year ||
    !Number.isInteger(year) ||
    year < now.getFullYear() ||
    year > now.getFullYear() + 10 ||
    (year === now.getFullYear() &&
      (input.graduationMonth ?? 0) < now.getMonth() + 1)
  ) {
    fail(
      'graduationYear',
      'Choose a current or future graduation date within ten years.'
    );
  }
}).transform((input) => {
  const student = input.applicantType === 'student';
  const studying = student && input.studentPath === 'education';
  return {
    ...input,
    studentPath: student ? input.studentPath : undefined,
    educationLevel: studying ? input.educationLevel : undefined,
    schoolId: studying ? input.schoolId : undefined,
    otherSchool: studying && !input.schoolId ? input.otherSchool : undefined,
    major: studying ? input.major : undefined,
    otherMajor:
      studying && input.major === 'other' ? input.otherMajor : undefined,
    graduationYear: studying ? input.graduationYear : undefined,
    graduationMonth: studying ? input.graduationMonth : undefined,
    position: studying ? undefined : input.position,
    organization: studying ? undefined : input.organization || undefined,
    evidenceUrl: input.evidenceUrl || undefined,
  };
});

export type ApplyInput = z.infer<typeof ApplyInput>;
