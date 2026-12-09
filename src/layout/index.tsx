import type { PropsWithChildren } from 'react';

export default function DefaultLayout({ children }: PropsWithChildren) {
  return (
    <div className="all-page-component" id="all-page-component">
      <div>Header</div>
      {children}
      <div>Footer</div>
    </div>
  );
}
