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
export async function sendEmail(input: SendEmailInput) {
  if (!POSTMARK_API_TOKEN || POSTMARK_API_TOKEN === 'POSTMARK_API_TEST') {
    throw new Error('Email delivery is not configured yet.');
  }

  const response = await fetch(`${POSTMARK_API_URL}/email`, {
    method: 'POST',
    body: JSON.stringify(input),
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-Postmark-Server-Token': POSTMARK_API_TOKEN,
    },
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || data?.ErrorCode !== 0) {
    // The body may contain a sign-in code. Never log the payload or response.
    const error = new Error('Email delivery failed. Please try again later.');

    reportException(error, {
      status: response.status,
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
    headers: {
      Accept: 'application/json',
      'X-Postmark-Server-Token': POSTMARK_API_TOKEN,
    },
  });

  const data = await response.json();

  if (!response.ok) {
    reportException(new Error(`Failed to get Postmark bounces for: ${email}`), {
      data,
      status: response.status,
      statusText: response.statusText,
    });

    return null;
  }

  const parseResult = z.object({ TotalCount: z.number() }).safeParse(data);

  if (!parseResult.success) {
    reportException(
      new Error(`Failed to parse Postmark bounces for: ${email}`),
      data
    );

    return null;
  }

  return parseResult.data.TotalCount >= 1;
}
