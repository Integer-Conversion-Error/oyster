// Importing this file ensures that our application has all of the environment
// variables necessary to run. If any are missing, this file will throw an error
// and crash the application.

import { z } from 'zod';

import { Environment } from '@oyster/core/api';

const EnvironmentVariable = z.string().trim().min(1);

const BaseEnvironmentConfig = z.object({
  AIRMEET_ACCESS_KEY: z.string().optional(),
  AIRMEET_SECRET_KEY: z.string().optional(),
  AIRTABLE_API_KEY: z.string().optional(),
  AIRTABLE_EVENT_REGISTRATIONS_BASE_ID: z.string().optional(),
  AIRTABLE_FAMILY_BASE_ID: z.string().optional(),
  AIRTABLE_MEMBERS_TABLE_ID: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  API_URL: EnvironmentVariable,
  APIFY_API_TOKEN: z.string().optional(),
  BROWSER_WS_ENDPOINT: z.string().optional(),
  COHERE_API_KEY: z.string().optional(),
  DATABASE_URL: EnvironmentVariable,
  ENVIRONMENT: z.nativeEnum(Environment),
  GOOGLE_CLIENT_ID: EnvironmentVariable,
  GOOGLE_CLIENT_SECRET: EnvironmentVariable,
  GOOGLE_MAPS_API_KEY: EnvironmentVariable,
  INTERNAL_SLACK_BOT_TOKEN: z.string().optional(),
  INTERNAL_SLACK_NOTIFICATIONS_CHANNEL_ID: z.string().optional(),
  LINKEDIN_CLIENT_ID: EnvironmentVariable,
  LINKEDIN_CLIENT_SECRET: EnvironmentVariable,
  JWT_SECRET: EnvironmentVariable,
  MAILCHIMP_API_KEY: z.string().optional(),
  MAILCHIMP_AUDIENCE_ID: z.string().optional(),
  MAILCHIMP_SERVER_PREFIX: z.string().optional(),
  MIXPANEL_TOKEN: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  PINECONE_API_KEY: z.string().optional(),
  PORT: z.coerce.number(),
  POSTMARK_API_TOKEN: EnvironmentVariable,
  R2_ACCESS_KEY_ID: EnvironmentVariable,
  R2_ACCOUNT_ID: EnvironmentVariable,
  R2_BUCKET_NAME: EnvironmentVariable,
  R2_PUBLIC_BUCKET_NAME: EnvironmentVariable,
  R2_PUBLIC_BUCKET_URL: EnvironmentVariable,
  R2_SECRET_ACCESS_KEY: EnvironmentVariable,
  REDIS_URL: EnvironmentVariable,
  SENTRY_DSN: EnvironmentVariable,
  SLACK_ADMIN_TOKEN: z.string().optional(),
  SLACK_BIRTHDATE_FIELD_ID: z.string().optional(),
  SLACK_BIRTHDAYS_CHANNEL_ID: z.string().optional(),
  SLACK_BOT_TOKEN: z.string().optional(),
  SLACK_CLIENT_ID: z.string().optional(),
  SLACK_CLIENT_SECRET: z.string().optional(),
  SLACK_FEED_CHANNEL_ID: z.string().optional(),
  SLACK_SIGNING_SECRET: z.string().optional(),
  STUDENT_PROFILE_URL: EnvironmentVariable,
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_PHONE_NUMBER: z.string().optional(),
});

const EnvironmentConfig = z.discriminatedUnion('ENVIRONMENT', [
  BaseEnvironmentConfig.partial({
    GOOGLE_CLIENT_ID: true,
    GOOGLE_CLIENT_SECRET: true,
    GOOGLE_MAPS_API_KEY: true,
    LINKEDIN_CLIENT_ID: true,
    LINKEDIN_CLIENT_SECRET: true,
    POSTMARK_API_TOKEN: true,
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
  }),
]);

// Parse the environment variables into a type-safe object - will throw an
// error if it fails.
export const ENV = EnvironmentConfig.parse(process.env);
