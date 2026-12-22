import { z } from 'zod';

import { reportException } from '@/infrastructure/sentry';

// Environment Variables

const POSTMARK_API_TOKEN = process.env.POSTMARK_API_TOKEN as string;
const POSTMARK_API_URL = 'https://api.postmarkapp.com';

// Core

type PostmarkAttachment = {
  Content: string;
  ContentType: string;
  Name: string;
};

type SendEmailInput = {
  Attachments?: Array<PostmarkAttachment>;
  From: string;
  HtmlBody: string;
  ReplyTo: string;
  Subject: string;
  To: string;
};

/**
 * Sends an email using Postmark.
 *
 * @param input - The input to send the email with.
 *
 * @see https://postmarkapp.com/developer/api/email-api#send-a-single-email
 */
export async function sendEmail(input: SendEmailInput, token: string) {
  if (!token || token === 'POSTMARK_API_TEST') {
    throw new Error('Email delivery is not configured yet.');
  }

  const response = await fetch(`${POSTMARK_API_URL}/email`, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify(input),
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-Postmark-Server-Token': token,
    },
  }).catch(() => null);

  const data = await response?.json().catch(() => null);

  if (!response?.ok || data?.ErrorCode !== 0) {
    // The body may contain a sign-in code. Never log the payload or response.
    const error = new Error('Email delivery failed. Please try again later.');

    reportException(error, {
      status: response?.status,
      errorCode:
        typeof data?.ErrorCode === 'number' ? data.ErrorCode : undefined,
    });
    throw error;
  }
}

/**
 * Returns `true` if the email has bounced at least once on Postmark. Returns
 * `null` if we couldn't determine. Returns `false` if the email has never
 * bounced.
 *
 * @param email - The email to check.
 * @returns Whether the email has bounced at least once on Postmark.
 *
 * @see https://postmarkapp.com/developer/api/bounce-api#bounces
 */
export async function hasEmailBounced(email: string): Promise<boolean | null> {
  const url = new URL(`${POSTMARK_API_URL}/bounces`);

  url.searchParams.set('count', '1');
  url.searchParams.set('emailFilter', email);
  url.searchParams.set('inactive', 'true');
  url.searchParams.set('offset', '0');

  const response = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
    headers: {
      Accept: 'application/json',
      'X-Postmark-Server-Token': POSTMARK_API_TOKEN,
    },
  }).catch(() => null);

  const data = await response?.json().catch(() => null);
  const parseResult = z
    .object({ TotalCount: z.number().int().nonnegative() })
    .safeParse(data);

  if (!response?.ok || !parseResult.success) {
    // The URL contains the applicant's address and the response can include
    // the entire rejected message. Only report the HTTP status.
    reportException(new Error('Postmark bounce lookup failed.'), {
      status: response?.status,
    });

    return null;
  }

  return parseResult.data.TotalCount >= 1;
}
