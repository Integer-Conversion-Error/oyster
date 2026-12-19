import React from 'react';

import { Email } from './components/email';
import { type EmailTemplateData } from '../src/types';

export function ApplicationCreatedEmail({
  firstName,
  externalResources,
}: EmailTemplateData<'application-created'> & { externalResources?: boolean }) {
  return (
    <Email.Template>
      <Email.Preview>
        We've received your application and will review it shortly.
      </Email.Preview>

      <Email.Main>
        <Email.Text>Hi {firstName},</Email.Text>

        <Email.Text>
          Thank you so much for applying to join the ColorStack family. We've
          received your application and will provide you with an update soon.
        </Email.Text>

        {externalResources && (
          <Email.Text>
            In the meantime, be sure to follow us on{' '}
            <Email.Link href="https://www.instagram.com/colorstackorg">
              Instagram
            </Email.Link>
            ,{' '}
            <Email.Link href="https://twitter.com/colorstackorg">
              Twitter
            </Email.Link>
            , and{' '}
            <Email.Link href="https://www.linkedin.com/company/colorstack">
              LinkedIn
            </Email.Link>
            !
          </Email.Text>
        )}

        <Email.Signature />
      </Email.Main>
    </Email.Template>
  );
}

export default ApplicationCreatedEmail;
