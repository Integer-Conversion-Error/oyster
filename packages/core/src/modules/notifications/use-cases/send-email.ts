import { render } from '@react-email/render';
import { match } from 'ts-pattern';

import {
  ApplicationAcceptedEmail,
  ApplicationCreatedEmail,
  ApplicationRejectedEmail,
  type EmailTemplate,
  OneTimeCodeSentEmail,
  PrimaryEmailChangedEmail,
  ReferralAcceptedEmail,
  ReferralSentEmail,
  ResumeSubmittedEmail,
  StudentAnniversaryEmail,
  StudentAttendedOnboardingEmail,
  StudentGraduationEmail,
  StudentRemovedEmail,
} from '@oyster/email-templates';

import { deliverEmail } from '@/infrastructure/transactional-email';
import { getFeatures } from '@/modules/feature-flags/queries/is-feature-flag-enabled';
import { ENVIRONMENT } from '@/shared/env';
import { getNodemailerTransporter } from '../shared/email.utils';

// Development uses local SMTP and tests never deliver email.
export async function sendEmail(input: EmailTemplate) {
  return match(ENVIRONMENT)
    .with('development', () => {
      return sendEmailWithNodemailer(input);
    })
    .with('production', () => {
      return sendProductionEmail(input);
    })
    .with('test', () => {
      // We don't want to send emails in the test environment...
      // so we do nothing here!
    })
    .exhaustive();
}

async function sendProductionEmail(input: EmailTemplate) {
  await deliverEmail(await renderProductionEmail(input));
}

// The pilot uses the production renderer without needing a live feature database.
export async function renderProductionEmail(
  input: EmailTemplate,
  loadFeatures = getFeatures
) {
  return {
    attachments: await getAttachments(input),
    html: await getHtml(input, loadFeatures),
    subject: getSubject(input),
    to: input.to,
  };
}

async function sendEmailWithNodemailer(input: EmailTemplate) {
  const transporter = getNodemailerTransporter();

  const attachments = await getAttachments(input);

  // Note: We don't need to specify the `from` field here because it'll
  // automatically default to the `SMTP_USERNAME` variable that we set.
  await transporter.sendMail({
    attachments: attachments?.map((attachment) => {
      return {
        content: attachment.content,
        contentType: attachment.contentType,
        encoding: 'base64',
        filename: attachment.name,
      };
    }),
    html: await getHtml(input),
    subject: getSubject(input),
    to: input.to,
  });

  console.log(`[${input.name}]: Email sent to "${input.to}"! 📫`);
}

async function getHtml(
  input: EmailTemplate,
  loadFeatures = getFeatures
): Promise<string> {
  const flags = [
    'application-accepted',
    'student-attended-onboarding',
    'student-removed',
    'primary-email-changed',
  ].includes(input.name)
    ? await loadFeatures()
    : undefined;
  const element = match(input)
    .with({ name: 'application-accepted' }, ({ data }) => {
      return ApplicationAcceptedEmail({
        ...data,
        externalResources: flags?.external_resources,
        slack: flags?.slack,
      });
    })
    .with({ name: 'application-created' }, ({ data }) => {
      return ApplicationCreatedEmail(data);
    })
    .with({ name: 'application-rejected' }, ({ data }) => {
      return ApplicationRejectedEmail(data);
    })
    .with({ name: 'one-time-code-sent' }, ({ data }) => {
      return OneTimeCodeSentEmail(data);
    })
    .with({ name: 'primary-email-changed' }, ({ data }) => {
      return PrimaryEmailChangedEmail({
        ...data,
        slack: flags?.slack,
        mailchimp: flags?.mailchimp,
      });
    })
    .with({ name: 'referral-accepted' }, ({ data }) => {
      return ReferralAcceptedEmail(data);
    })
    .with({ name: 'referral-sent' }, ({ data }) => {
      return ReferralSentEmail(data);
    })
    .with({ name: 'resume-submitted' }, ({ data }) => {
      return ResumeSubmittedEmail(data);
    })
    .with({ name: 'student-anniversary' }, ({ data }) => {
      return StudentAnniversaryEmail(data);
    })
    .with({ name: 'student-attended-onboarding' }, ({ data }) => {
      return StudentAttendedOnboardingEmail({
        ...data,
        externalResources: flags?.external_resources,
      });
    })
    .with({ name: 'student-graduation' }, ({ data }) => {
      return StudentGraduationEmail(data);
    })
    .with({ name: 'student-removed' }, ({ data }) => {
      return StudentRemovedEmail({
        ...data,
        externalResources: flags?.external_resources,
      });
    })
    .exhaustive();

  const html = render(element);

  return html;
}

function getSubject(input: EmailTemplate): string {
  const subject = match(input)
    .with({ name: 'application-accepted' }, () => {
      return 'Welcome to TurkStack | Next Steps';
    })
    .with({ name: 'application-created' }, () => {
      return 'Thank You for Applying to TurkStack';
    })
    .with({ name: 'application-rejected' }, () => {
      return 'Your TurkStack Application';
    })
    .with({ name: 'one-time-code-sent' }, ({ data }) => {
      return `Your One-Time Code is ${data.code}`;
    })
    .with({ name: 'primary-email-changed' }, () => {
      return 'Your Primary Email Was Changed';
    })
    .with({ name: 'referral-accepted' }, () => {
      return 'Your Referral Was Accepted!';
    })
    .with({ name: 'referral-sent' }, () => {
      return "You've Been Referred to Join TurkStack!";
    })
    .with({ name: 'resume-submitted' }, ({ data }) => {
      return `Confirmation: ${data.resumeBookName} Resume Book! ✅`;
    })
    .with({ name: 'student-anniversary' }, ({ data }) => {
      return `Happy ${data.years} Year Anniversary, ${data.firstName}! 🎉`;
    })
    .with({ name: 'student-attended-onboarding' }, () => {
      return "Onboarding Session, ✅! What's Next?";
    })
    .with({ name: 'student-graduation' }, () => {
      return "Don't lose access to TurkStack! 😰";
    })
    .with({ name: 'student-removed' }, () => {
      return 'An Update on Your TurkStack Membership';
    })
    .exhaustive();

  const subjectWithEnvironment = match(ENVIRONMENT)
    .with('development', () => `[Development] ${subject}`)
    .with('production', 'test', () => subject)
    .exhaustive();

  return subjectWithEnvironment;
}

type EmailAttachment = {
  content: string;
  contentType: 'application/pdf';
  name: string;
};

async function getAttachments(
  input: EmailTemplate
): Promise<EmailAttachment[] | undefined> {
  const attachments = await match(input)
    .with(
      { name: 'application-accepted' },
      { name: 'application-created' },
      { name: 'application-rejected' },
      { name: 'one-time-code-sent' },
      { name: 'primary-email-changed' },
      { name: 'referral-accepted' },
      { name: 'referral-sent' },
      { name: 'resume-submitted' },
      { name: 'student-anniversary' },
      { name: 'student-attended-onboarding' },
      { name: 'student-graduation' },
      { name: 'student-removed' },
      () => {
        return undefined;
      }
    )
    .exhaustive();

  return attachments;
}
