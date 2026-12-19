import React from 'react';

import { Email } from './components/email';
import { type EmailTemplateData } from '../src/types';

export function PrimaryEmailChangedEmail({
  firstName,
  newEmail,
  previousEmail,
  slack,
  mailchimp,
}: EmailTemplateData<'primary-email-changed'> & {
  slack?: boolean;
  mailchimp?: boolean;
}) {
  return (
    <Email.Template>
      <Email.Preview>
        Heads up - your ColorStack primary email changed!
      </Email.Preview>

      <Email.Main>
        <Email.Text>Hi {firstName},</Email.Text>

        <Email.Text>
          Your ColorStack primary email has changed from <b>{previousEmail}</b>{' '}
          to <b>{newEmail}</b>.
        </Email.Text>

        <ul>
          {mailchimp && (
            <li>
              <Email.Text>
                You can expect future weekly newsletters to be sent to{' '}
                <b>{newEmail}</b>.
              </Email.Text>
            </li>
          )}

          {slack && (
            <li>
              <Email.Text>
                We've also updated your Slack account to use <b>{newEmail}</b>,
                so you should see an email from Slack notifying you of this
                update.
              </Email.Text>
            </li>
          )}
        </ul>

        <Email.Text>
          If you didn't request this change, please email us at{' '}
          <Email.Link href="mailto:membership@colorstack.org">
            membership@colorstack.org
          </Email.Link>
          .
        </Email.Text>

        <Email.Signature />
      </Email.Main>
    </Email.Template>
  );
}

export default PrimaryEmailChangedEmail;
