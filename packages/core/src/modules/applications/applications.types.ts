import { z } from 'zod';

import {
  Application,
  APPLICATION_GENDERS,
  BooleanInput,
  type ExtractValue,
} from '@oyster/types';

import { type Background, backgrounds } from './turkic-background';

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

const backgroundKeys = Object.keys(backgrounds) as [
  Background,
  ...Background[],
];

export const ApplicationFields = Application.pick({
  contribution: true,
  email: true,
  firstName: true,
  goals: true,
  lastName: true,
  linkedInUrl: true,
  referralId: true,
}).extend({
  careerStage: z.enum(['student', 'aspiring', 'professional', 'other']),
  communityConnection: z.enum(['roots', 'ally', 'private']),
  turkicBackgrounds: z
    .array(z.enum(backgroundKeys))
    .max(backgroundKeys.length)
    .default([])
    .transform((values) => Array.from(new Set(values))),
  otherTurkicBackground: z.string().trim().max(150).optional(),
  gender: z.enum(APPLICATION_GENDERS),
  codeOfConduct: BooleanInput.refine(
    (value) => value,
    'Please confirm the community agreement.'
  ),
  schoolId: Application.shape.schoolId,
  otherSchool: z.string().trim().max(180).optional(),
  major: Application.shape.major.optional(),
  otherMajor: z.string().trim().max(180).optional(),
  educationLevel: Application.shape.educationLevel.optional(),
  graduationMonth: Application.shape.graduationMonth.int().optional(),
  graduationYear: z.coerce.number().int().min(1900).max(2200).optional(),
});

export const ApplyInput = ApplicationFields.superRefine((input, ctx) => {
  function issue(key: keyof typeof input, message: string) {
    ctx.addIssue({ code: 'custom', path: [key], message });
  }

  if (
    input.communityConnection === 'roots' &&
    input.turkicBackgrounds.includes('other') &&
    !input.otherTurkicBackground
  ) {
    issue('otherTurkicBackground', 'Enter your background or uncheck Other.');
  }

  if (input.careerStage === 'student') {
    if (!input.schoolId && !input.otherSchool)
      issue('schoolId', 'Select a school or enter its name under Other.');
    if (!input.major) issue('major', 'Select your field of study.');
    if (input.major === 'other' && !input.otherMajor)
      issue('otherMajor', 'Enter your field of study.');
    if (!input.educationLevel)
      issue('educationLevel', 'Select an education level.');
    if (!input.graduationMonth) issue('graduationMonth', 'Choose a month.');
    if (!input.graduationYear) issue('graduationYear', 'Choose a year.');
  }
}).transform((input) => {
  const student = input.careerStage === 'student';
  const selected =
    input.communityConnection === 'roots' ? input.turkicBackgrounds : [];

  return {
    ...input,
    turkicBackgrounds: selected,
    otherTurkicBackground: selected.includes('other')
      ? input.otherTurkicBackground
      : undefined,
    educationLevel: (student && input.educationLevel) || ('other' as const),
    major: (student && input.major) || ('other' as const),
    graduationMonth: student ? input.graduationMonth : undefined,
    graduationYear: student ? input.graduationYear : undefined,
    schoolId: student ? input.schoolId : undefined,
    otherSchool: student && !input.schoolId ? input.otherSchool : undefined,
    otherMajor:
      student && input.major === 'other' ? input.otherMajor : undefined,
  };
});

export type ApplyInput = z.infer<typeof ApplyInput>;
