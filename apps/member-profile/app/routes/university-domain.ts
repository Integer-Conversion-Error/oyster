import { type LoaderFunctionArgs } from 'react-router';
import { universityForDomain } from '@oyster/core/applications';

export function loader({ request }: LoaderFunctionArgs) {
  const domain = new URL(request.url).searchParams.get('domain') || '';
  return { domain, university: universityForDomain(domain) };
}
