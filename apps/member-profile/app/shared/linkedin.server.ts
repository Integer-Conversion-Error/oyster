import { randomBytes } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';

const keys = createRemoteJWKSet(
  new URL('https://www.linkedin.com/oauth/openid/jwks')
);

export const flowSchema = z.object({
  state: z.string().min(1),
  nonce: z.string().min(1),
  expires: z.number().refine((n) => n > Date.now()),
  type: z.enum(['student', 'professional']),
  referral: z.string().max(128).optional(),
});

export function beginFlow(
  params: URLSearchParams,
  clientId: string,
  callback: string
) {
  const flow = flowSchema.parse({
    type: params.get('type'),
    referral: params.get('r') || undefined,
    state: randomBytes(32).toString('hex'),
    nonce: randomBytes(32).toString('hex'),
    expires: Date.now() + 600000,
  });
  const url = new URL('https://www.linkedin.com/oauth/v2/authorization');
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callback,
    response_type: 'code',
    scope: 'openid profile email',
    state: flow.state,
    nonce: flow.nonce,
  }).toString();
  return { flow, url: url.href };
}

export const identitySchema = z.object({
  sub: z.string().min(1),
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  email: z.string().email().optional(),
  expires: z.number().refine((n) => n > Date.now()),
});

export async function finishFlow(
  params: URLSearchParams,
  flow: z.infer<typeof flowSchema>,
  clientId: string,
  secret: string,
  callback: string
) {
  const code = params.get('code');
  if (
    !code ||
    params.has('error') ||
    params.get('state') !== flow.state ||
    flow.expires <= Date.now()
  )
    throw Error('Sign-in expired or cancelled');
  const response = await fetch(
    'https://www.linkedin.com/oauth/v2/accessToken',
    {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({
        code,
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: secret,
        redirect_uri: callback,
      }),
    }
  );
  if (!response.ok) throw Error('LinkedIn sign-in failed');
  const tokens = z
    .object({ id_token: z.string(), access_token: z.string() })
    .parse(await response.json());
  const { payload } = await jwtVerify(tokens.id_token, keys, {
    issuer: 'https://www.linkedin.com/oauth',
    audience: clientId,
    algorithms: ['RS256'],
    requiredClaims: ['sub', 'exp', 'iat'],
  });
  if (payload.nonce !== flow.nonce) throw Error('Invalid LinkedIn response');
  const info = await fetch('https://api.linkedin.com/v2/userinfo', {
    headers: { Authorization: 'Bearer ' + tokens.access_token },
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (!info.ok) throw Error('LinkedIn profile unavailable');
  const user = await info.json();
  if (user.sub !== payload.sub) throw Error('LinkedIn profile mismatch');
  return identitySchema.parse({
    sub: user.sub,
    firstName: user.given_name,
    lastName: user.family_name,
    email: user.email_verified === true ? user.email : undefined,
    expires: Date.now() + 3600000,
  });
}
