import { z } from 'zod';

import { Student } from './student';
import { Email } from './types';

// Enums

const ApplicationStatus = {
  ACCEPTED: 'accepted',
  PENDING: 'pending',
  REJECTED: 'rejected',
} as const;

// Schemas

export const Application = Student.pick({
  acceptedAt: true,
  createdAt: true,
  educationLevel: true,
  firstName: true,
  fullName: true,
  gender: true,
  graduationYear: true,
  id: true,
  lastName: true,
  linkedInUrl: true,
  major: true,
  otherMajor: true,
  otherSchool: true,
  schoolId: true,
})
  .required({ linkedInUrl: true })
  .partial({ acceptedAt: true })
  .extend({
    contribution: z.string().trim().min(1),
    email: Email,
    goals: z.string().trim().min(1),
    graduationMonth: z.coerce.number().min(1).max(12),
    referralId: z.string().trim().min(1).optional(),
    rejectedAt: z.coerce.date().optional(),
    reviewedById: z.string().trim().min(1).optional(),
    status: z.nativeEnum(ApplicationStatus),
  });

// Types

export type Application = z.infer<typeof Application>;
