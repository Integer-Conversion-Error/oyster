import { z } from 'zod';

import { Environment } from '@oyster/core/admin-dashboard/ui';
import { readMailConfig } from '@oyster/core/mail-config';

const EnvironmentVariable = z.string().trim().min(1);

const BaseEnvironmentConfig = z.object({
  ADMIN_DASHBOARD_URL: EnvironmentVariable,
  AIRTABLE_API_KEY: z.string().optional(),
  AIRTABLE_FAMILY_BASE_ID: z.string().optional(),
  AIRTABLE_MEMBERS_TABLE_ID: z.string().optional(),
  AIRTABLE_RESUME_BOOKS_BASE_ID: z.string().optional(),
  API_URL: EnvironmentVariable,
  DATABASE_URL: EnvironmentVariable,
  ENVIRONMENT: z.nativeEnum(Environment),
  GITHUB_TOKEN: EnvironmentVariable.optional(),
  GOOGLE_CLIENT_ID: EnvironmentVariable.optional(),
  GOOGLE_CLIENT_SECRET: EnvironmentVariable.optional(),
  GOOGLE_DRIVE_RESUME_BOOKS_FOLDER_ID: z.string().optional(),
  JWT_SECRET: EnvironmentVariable,
  REDIS_URL: EnvironmentVariable,
  SENTRY_DSN: EnvironmentVariable.optional(),
  SESSION_SECRET: EnvironmentVariable,
  STUDENT_PROFILE_URL: EnvironmentVariable,
});

const EnvironmentConfig = z.discriminatedUnion('ENVIRONMENT', [
  BaseEnvironmentConfig.partial({
    STUDENT_PROFILE_URL: true,
  }).extend({
    ENVIRONMENT: z.literal(Environment.DEVELOPMENT),
    SMTP_HOST: EnvironmentVariable.optional(),
    SMTP_PASSWORD: EnvironmentVariable.optional(),
    SMTP_USERNAME: EnvironmentVariable.optional(),
  }),
  BaseEnvironmentConfig.extend({
    ENVIRONMENT: z.literal(Environment.PRODUCTION),
  }),
]);

export const ENV = EnvironmentConfig.parse(process.env);

if (ENV.ENVIRONMENT === Environment.PRODUCTION) readMailConfig();
