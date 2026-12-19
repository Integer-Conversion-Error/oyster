import { type PropsWithChildren } from 'react';

import { cx } from '../utils/cx';

export const Public = () => {};

type PublicContentProps = PropsWithChildren<{
  layout?: 'md' | 'lg';
}>;

Public.Content = function Content({
  children,
  layout = 'md',
}: PublicContentProps) {
  return (
    <section
      className={cx(
        'mx-auto flex w-full max-w-full flex-col gap-4 rounded-xl bg-white p-5 shadow-xl',
        '@container',
        layout === 'lg' ? 'sm:max-w-[600px] sm:p-6' : 'sm:max-w-[400px] sm:p-7'
      )}
    >
      {children}
    </section>
  );
};

Public.Layout = function Layout({ children }: PropsWithChildren) {
  return (
    <main className="grid min-h-screen grid-cols-1 place-items-center bg-primary p-4 sm:p-8">
      {children}
    </main>
  );
};
