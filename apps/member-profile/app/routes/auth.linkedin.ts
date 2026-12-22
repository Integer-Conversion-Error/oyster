import { redirect, type LoaderFunctionArgs } from 'react-router';
import { isFeatureFlagEnabled } from '@oyster/core/member-profile/server';
import { ENV } from '@/shared/constants.server';
import {
  beginFlow,
  finishFlow,
  flowSchema,
  LinkedInSignInError,
} from '@/shared/linkedin.server';
import { commitSession, getSession } from '@/shared/session.server';

export async function loader({ request }: LoaderFunctionArgs) {
  const { LINKEDIN_CLIENT_ID: clientId, LINKEDIN_CLIENT_SECRET: secret } = ENV;
  if (
    !clientId ||
    !secret ||
    !(await isFeatureFlagEnabled('family_application'))
  )
    return redirect('/apply');
  const callback = new URL('/auth/linkedin', ENV.STUDENT_PROFILE_URL).href;
  const session = await getSession(request);
  const params = new URL(request.url).searchParams;
  const send = async (to: string) =>
    redirect(to, {
      headers: {
        'Set-Cookie': await commitSession(session),
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    });
  if (
    params.get('start') === '1' &&
    !params.has('code') &&
    !params.has('error')
  ) {
    if (
      !['student', 'professional'].includes(params.get('type') || '') ||
      (params.get('r')?.length ?? 0) > 128
    )
      return redirect('/apply');
    const { flow, url } = beginFlow(params, clientId, callback);
    session.unset('linkedinIdentity');
    session.set('linkedinFlow', flow);
    return send(url);
  }
  const result = flowSchema.safeParse(session.get('linkedinFlow'));
  session.unset('linkedinFlow');
  if (!result.success) {
    console.warn('LinkedIn signup failed: missing or expired session');
    return send('/apply?linkedin=retry');
  }
  const flow = result.data;
  const next = new URLSearchParams({ type: flow.type });
  if (flow.referral) next.set('r', flow.referral);
  try {
    session.set(
      'linkedinIdentity',
      await finishFlow(params, flow, clientId, secret, callback)
    );
  } catch (error) {
    console.warn(
      'LinkedIn signup failed:',
      error instanceof LinkedInSignInError
        ? error.message
        : error instanceof Error
          ? error.name
          : 'Unknown error'
    );
    session.unset('linkedinIdentity');
    next.set('linkedin', 'retry');
  }
  return send('/apply?' + next);
}
