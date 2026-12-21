import React from 'react';

import { Email } from './components/email';
import { type EmailTemplateData } from '../src/types';

export function ApplicationAcceptedEmail({
  firstName,
  slack,
}: EmailTemplateData<'application-accepted'> & {
  slack?: boolean;
}) {
  return (
    <Email.Template>
      <Email.Preview>
        Welcome to the TurkStack family, {firstName}! ❤️ Here are your next
        steps to join our community:
      </Email.Preview>

      <Email.Main>
        <Email.Text>Hi {firstName},</Email.Text>
        <Email.Text>
          Congratulations, you've been accepted to the TurkStack family! 🎉
        </Email.Text>

        <Email.Image
          borderRadius="8px"
          height="210px"
          src="https://media2.giphy.com/media/l0HlHFRbmaZtBRhXG/giphy.gif"
          width="375px"
        />

        <Email.Text>
          Here are your next steps to help you navigate and make the most of
          your membership in our community.
        </Email.Text>

        <ol>
          <li>
            <Email.Text>
              <Email.Link
                href={
                  (process.env.STUDENT_PROFILE_URL || 'http://localhost:3000') +
                  '/onboarding'
                }
                fontWeight="bold"
              >
                Complete your TurkStack profile
              </Email.Link>
              . This should only take about 5 minutes. Upon completion, you'll
              have full access to your <b>Member Profile</b>. This is the
              powerhouse of your TurkStack membership. 💪 Take a few minutes to:
            </Email.Text>

            <ul>
              <li>
                <Email.Text marginBottom="8px" marginTop="8px">
                  <b>
                    Bookmark your{' '}
                    <Email.Link
                      href={
                        process.env.STUDENT_PROFILE_URL ||
                        'http://localhost:3000'
                      }
                      fontWeight="bold"
                    >
                      Member Profile
                    </Email.Link>
                  </b>
                  .
                </Email.Text>
              </li>
              <li>
                <Email.Text marginBottom="8px" marginTop="8px">
                  Explore upcoming events, open opportunities, resources & more.
                </Email.Text>
              </li>
            </ul>
          </li>
        </ol>

        <Email.Text>
          Welcome to the family, and I look forward to connecting with you!
          Let's grow, together.
        </Email.Text>

        <Email.Signature />

        {slack && (
          <Email.Text>
            <i>
              PS: New members will receive an invitation to join our Slack
              community after completing their live onboarding session.
            </i>
          </Email.Text>
        )}
      </Email.Main>
    </Email.Template>
  );
}

export default ApplicationAcceptedEmail;
