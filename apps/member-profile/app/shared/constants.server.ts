import { z } from 'zod';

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
  GITHUB_OAUTH_CLIENT_ID: EnvironmentVariable,
  GITHUB_OAUTH_CLIENT_SECRET: EnvironmentVariable,
  GOOGLE_CLIENT_ID: EnvironmentVariable,
  GOOGLE_CLIENT_SECRET: EnvironmentVariable,
  GOOGLE_MAPS_API_KEY: EnvironmentVariable,
  JWT_SECRET: EnvironmentVariable,
  LINKEDIN_CLIENT_ID: EnvironmentVariable,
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
  SENTRY_DSN: EnvironmentVariable,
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
    GITHUB_OAUTH_CLIENT_ID: true,
    GITHUB_OAUTH_CLIENT_SECRET: true,
    GOOGLE_CLIENT_ID: true,
    GOOGLE_CLIENT_SECRET: true,
    GOOGLE_MAPS_API_KEY: true,
    LINKEDIN_CLIENT_ID: true,
    R2_ACCESS_KEY_ID: true,
    R2_ACCOUNT_ID: true,
    R2_BUCKET_NAME: true,
    R2_PUBLIC_BUCKET_NAME: true,
    R2_PUBLIC_BUCKET_URL: true,
    R2_SECRET_ACCESS_KEY: true,
    SENTRY_DSN: true,
  }).extend({
    ENVIRONMENT: z.literal(Environment.DEVELOPMENT),
    SMTP_HOST: EnvironmentVariable.optional(),
    SMTP_PASSWORD: EnvironmentVariable.optional(),
    SMTP_USERNAME: EnvironmentVariable.optional(),
  }),
  BaseEnvironmentConfig.extend({
    ENVIRONMENT: z.literal(Environment.PRODUCTION),
    POSTMARK_FROM_EMAIL: z.string().trim().email(),
    POSTMARK_API_TOKEN: EnvironmentVariable,
  }),
]);

export const ENV = EnvironmentConfig.parse(process.env);
