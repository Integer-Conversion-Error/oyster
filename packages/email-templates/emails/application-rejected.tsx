import React from 'react';

import { Email } from './components/email';
import { type EmailTemplateData } from '../src/types';

export function ApplicationRejectedEmail({
  firstName,
  reason,
}: EmailTemplateData<'application-rejected'>) {
  return (
    <Email.Template>
      <Email.Preview>
        Unfortunately, we're unable to admit you into our community at this
        time.
      </Email.Preview>

      <Email.Main>
        <Email.Text>Hi {firstName},</Email.Text>

        <Email.Text>
          We hope this email finds you well. We are reaching out regarding the
          status of your application. Unfortunately, we're unable to admit you
          into our community at this time. {!!reason && <>{reason}</>}
        </Email.Text>

        <Email.Text>Thank you for your interest in TurkStack.</Email.Text>

        <Email.Signature />
      </Email.Main>
    </Email.Template>
  );
}

export default ApplicationRejectedEmail;
