import { redirect } from 'react-router';

import { Route } from '@/shared/constants';

// Bookmarks and older tabs may still point to the previous multi-step forms.
export function loader() {
  return redirect(Route['/onboarding']);
}

export const action = loader;
