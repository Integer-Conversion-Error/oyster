import { z } from 'zod';

const address = z.string().trim().email();
const key = z.string().trim().min(1);

const MailConfig = z.discriminatedUnion('EMAIL_PROVIDER', [
  z.object({
    EMAIL_PROVIDER: z.literal('resend'),
    RESEND_API_KEY: key.regex(/^re_[A-Za-z0-9_-]+$/),
    RESEND_FROM_EMAIL: address,
  }),
  z.object({
    EMAIL_PROVIDER: z.literal('postmark'),
    POSTMARK_API_TOKEN: key,
    POSTMARK_FROM_EMAIL: address,
  }),
]);

export function readMailConfig(
  env: Record<string, string | undefined> = process.env
) {
  // Existing installations use Postmark until explicitly switched.
  return MailConfig.parse({
    POSTMARK_FROM_EMAIL: env.POSTMARK_FROM_EMAIL,
    POSTMARK_API_TOKEN: env.POSTMARK_API_TOKEN,
    RESEND_FROM_EMAIL: env.RESEND_FROM_EMAIL,
    RESEND_API_KEY: env.RESEND_API_KEY,
    EMAIL_PROVIDER: env.EMAIL_PROVIDER ?? 'postmark',
  });
}
