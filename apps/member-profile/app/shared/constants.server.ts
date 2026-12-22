import { z } from 'zod';

import { readMailConfig } from '@oyster/core/mail-config';
import { Environment } from '@oyster/core/member-profile/ui';

const EnvironmentVariable = z.string().trim().min(1);

const BaseEnvironmentConfig = z.object({
  AIRTABLE_API_KEY: z.string().optional(),
  AIRTABLE_FAMILY_BASE_ID: z.string().optional(),
  AIRTABLE_MEMBERS_TABLE_ID: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  API_URL: EnvironmentVariable,
  APIFY_API_TOKEN: z.string().optional(),
  BROWSER_WS_ENDPOINT: z.string().optional(),
  COHERE_API_KEY: z.string().optional(),
  DATABASE_URL: EnvironmentVariable,
  ENVIRONMENT: z.nativeEnum(Environment),
  GITHUB_OAUTH_CLIENT_ID: EnvironmentVariable.optional(),
  GITHUB_OAUTH_CLIENT_SECRET: EnvironmentVariable.optional(),
  GOOGLE_CLIENT_ID: EnvironmentVariable.optional(),
  GOOGLE_CLIENT_SECRET: EnvironmentVariable.optional(),
  GOOGLE_MAPS_API_KEY: EnvironmentVariable.optional(),
  JWT_SECRET: EnvironmentVariable,
  LINKEDIN_CLIENT_SECRET: EnvironmentVariable.optional(),
  LINKEDIN_CLIENT_ID: EnvironmentVariable.optional(),
  MIXPANEL_TOKEN: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  PINECONE_API_KEY: z.string().optional(),
  R2_ACCESS_KEY_ID: EnvironmentVariable,
  R2_ACCOUNT_ID: EnvironmentVariable,
  R2_BUCKET_NAME: EnvironmentVariable,
  R2_PUBLIC_BUCKET_NAME: EnvironmentVariable,
  R2_PUBLIC_BUCKET_URL: EnvironmentVariable,
  R2_SECRET_ACCESS_KEY: EnvironmentVariable,
  REDIS_URL: EnvironmentVariable,
  SENTRY_DSN: EnvironmentVariable.optional(),
  SESSION_SECRET: EnvironmentVariable,
  SLACK_ANNOUNCEMENTS_CHANNEL_ID: z.string().optional(),
  SLACK_BOT_TOKEN: z.string().optional(),
  SLACK_CLIENT_ID: z.string().optional(),
  SLACK_FEED_CHANNEL_ID: z.string().optional(),
  SLACK_TEAM_ID: z.string().optional(),
  STUDENT_PROFILE_URL: EnvironmentVariable,
});

const EnvironmentConfig = z.discriminatedUnion('ENVIRONMENT', [
  BaseEnvironmentConfig.partial({
    R2_ACCESS_KEY_ID: true,
    R2_ACCOUNT_ID: true,
    R2_BUCKET_NAME: true,
    R2_PUBLIC_BUCKET_NAME: true,
    R2_PUBLIC_BUCKET_URL: true,
    R2_SECRET_ACCESS_KEY: true,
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
