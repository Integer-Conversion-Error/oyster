import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';
import { randomBytes } from 'node:crypto';
import {
  createCookie,
  createSession,
  type LoaderFunctionArgs,
  redirect,
} from 'react-router';

import { getAdmin } from '@oyster/core/admins';

import { ENV } from '@/shared/constants.server';
import { commitSession, getSession, SESSION } from '@/shared/session.server';

// Keep the code exchange and session on the admin origin. Never take a
// destination or an admin/member context from the OAuth response.
const attempt = createCookie('admin_google_signin', {
  httpOnly: true,
  sameSite: 'lax',
  secure: ENV.ENVIRONMENT !== 'development',
  path: '/auth/google',
  maxAge: 600,
  secrets: [ENV.SESSION_SECRET],
});

export async function loader({ request }: LoaderFunctionArgs) {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = ENV;

  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
    throw new Response('Not Found', { status: 404 });
  }

  const callback = new URL('/auth/google', ENV.ADMIN_DASHBOARD_URL);
  const google = new OAuth2Client(
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    callback.href
  );
  const params = new URL(request.url).searchParams;
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
  });

  if (!params.size) {
    const state = randomBytes(32).toString('base64url');
    const nonce = randomBytes(32).toString('base64url');
    const { codeVerifier, codeChallenge } =
      await google.generateCodeVerifierAsync();
    const url = new URL(
      google.generateAuthUrl({
        scope: ['openid', 'email'],
        state,
        prompt: 'select_account',
        code_challenge_method: CodeChallengeMethod.S256,
        code_challenge: codeChallenge,
      })
    );

    url.searchParams.set('nonce', nonce);
    headers.append(
      'Set-Cookie',
      await attempt.serialize({
        state,
        nonce,
        codeVerifier,
        expires: Date.now() + 600_000,
      })
    );

    return redirect(url.href, { headers });
  }

  const session = await getSession(request);
  const saved = await attempt.parse(request.headers.get('Cookie'));

  headers.append('Set-Cookie', await attempt.serialize('', { maxAge: 0 }));

  async function fail(message: string) {
    session.flash('error', message);
    headers.append('Set-Cookie', await commitSession(session));

    return redirect('/login', { headers });
  }

  const code = params.get('code');

  if (
    !saved ||
    saved.expires <= Date.now() ||
    saved.state !== params.get('state') ||
    !code ||
    params.has('error')
  ) {
    return fail('Google sign-in was cancelled or expired. Please try again.');
  }

  let email: string;

  try {
    const { tokens } = await google.getToken({
      code,
      codeVerifier: saved.codeVerifier,
    });

    if (!tokens.id_token) throw new Error('Missing ID token');
    const ticket = await google.verifyIdToken({
      idToken: tokens.id_token,
      audience: GOOGLE_CLIENT_ID,
    });
    const profile = ticket.getPayload();

    if (
      !profile?.email ||
      profile.email_verified !== true ||
      profile.nonce !== saved.nonce ||
      (!profile.email.endsWith('@gmail.com') && !profile.hd)
    ) {
      return fail('Please use a verified Gmail or Google Workspace account.');
    }

    email = profile.email.toLowerCase();
  } catch {
    // Provider errors can contain codes, tokens and the client secret.
    return fail('Google could not verify your sign-in. Please try again.');
  }

  const admin = await getAdmin({
    select: ['admins.id', 'admins.email'],
    where: { email },
  });

  if (!admin || admin.email.toLowerCase() !== email) {
    return fail('This Google account does not have dashboard access.');
  }

  const authenticated = createSession();

  authenticated.set(SESSION.USER_ID, admin.id);
  headers.append('Set-Cookie', await commitSession(authenticated));

  return redirect('/', { headers });
}
