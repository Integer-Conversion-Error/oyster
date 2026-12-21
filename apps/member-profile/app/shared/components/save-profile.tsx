import { Bookmark } from 'react-feather';
import { useFetcher } from 'react-router';

import { cx } from '@oyster/ui';

export function SaveProfile({
  id,
  name,
  saved,
  compact = false,
}: {
  id: string;
  name: string;
  saved: boolean;
  compact?: boolean;
}) {
  const fetcher = useFetcher<{ error?: string }>();
  const active = fetcher.formData
    ? fetcher.formData.get('intent') === 'save'
    : saved;
  const label = active
    ? 'Remove ' + name + ' from saved profiles'
    : 'Save ' + name + ' to your profiles';

  return (
    <fetcher.Form
      action="/directory"
      method="post"
      className="relative shrink-0"
    >
      <input type="hidden" name="profileId" value={id} />
      <button
        type="submit"
        name="intent"
        value={active ? 'remove' : 'save'}
        disabled={fetcher.state !== 'idle'}
        title={label}
        aria-label={label}
        aria-pressed={active}
        className={cx(
          'flex items-center justify-center gap-2 rounded-lg p-2 text-sm font-medium hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-primary',
          active ? 'text-primary' : 'text-gray-600',
          !compact && 'border border-gray-300 px-3'
        )}
      >
        <Bookmark
          size={18}
          aria-hidden="true"
          fill={active ? 'currentColor' : 'none'}
        />
        {!compact && (active ? 'Saved' : 'Save profile')}
      </button>
      {fetcher.state === 'idle' && fetcher.data?.error && (
        <span
          className="absolute right-0 z-10 w-40 rounded bg-white p-2 text-sm text-red-600 shadow"
          role="alert"
        >
          {fetcher.data.error}
        </span>
      )}
    </fetcher.Form>
  );
}
