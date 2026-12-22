import React from 'react';

import { Email } from './components/email';
import { type EmailTemplateData } from '../src/types';

export function ApplicationCreatedEmail({
  firstName,
  confirmationUrl,
}: EmailTemplateData<'application-created'>) {
  return (
    <Email.Template>
      <Email.Preview>
        We've received your application and will review it shortly.
      </Email.Preview>

      <Email.Main>
        <Email.Text>Hi {firstName},</Email.Text>

        <Email.Text>
          Thank you so much for applying to join the TurkStack family. We've
          received your application and will provide you with an update soon.
        </Email.Text>

        {confirmationUrl && (
          <Email.Text>
            <Email.Link href={confirmationUrl}>
              Confirm your email address
            </Email.Link>{' '}
            within seven days to verify the address on your application. If you
            did not apply, ignore this message.
          </Email.Text>
        )}
        <Email.Signature />
      </Email.Main>
    </Email.Template>
  );
}

export default ApplicationCreatedEmail;
