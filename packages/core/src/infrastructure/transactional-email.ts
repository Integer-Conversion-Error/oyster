import { readMailConfig } from './mail-config';
import * as postmark from './postmark';

type Message = {
  to: string;
  subject: string;
  html: string;
  attachments?: { content: string; contentType: string; name: string }[];
};

export async function deliverEmail(
  message: Message,
  config = readMailConfig()
) {
  const { to, subject, html, attachments } = message;

  if (config.EMAIL_PROVIDER === 'postmark') {
    const sender = config.POSTMARK_FROM_EMAIL;

    return postmark.sendEmail(
      {
        From: `TurkStack <${sender}>`,
        ReplyTo: sender,
        To: to,
        Subject: subject,
        HtmlBody: html,
        Attachments: attachments?.map(({ content, contentType, name }) => ({
          Content: content,
          ContentType: contentType,
          Name: name,
        })),
      },
      config.POSTMARK_API_TOKEN
    );
  }

  const sender = config.RESEND_FROM_EMAIL;
  // Never retry with another provider after a timeout. A code may already be on its way.
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization: `Bearer ${config.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: `TurkStack <${sender}>`,
      reply_to: sender,
      to: [to],
      subject,
      html,
      attachments: attachments?.map(({ content, contentType, name }) => ({
        content,
        content_type: contentType,
        filename: name,
      })),
    }),
  }).catch(() => null);

  const result = await response?.json().catch(() => null);

  if (!response?.ok || typeof result?.id !== 'string' || !result.id) {
    // Responses may include addresses, HTML or login codes. Keep those out of logs.
    throw new Error('Email delivery failed. Please try again later.');
  }
}

export async function hasEmailBounced(email: string): Promise<boolean | null> {
  // Resend suppresses delivery to hard bounces itself. A sending-only key
  // cannot read team-wide suppression data. Leave the application for review.
  if (process.env.EMAIL_PROVIDER === 'resend') return null;

  return postmark.hasEmailBounced(email);
}
