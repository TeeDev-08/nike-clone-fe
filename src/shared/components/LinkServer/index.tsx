import { CONFIG } from '@config';
import { withLocalePath } from '@shared/lib/localePath';
import Link, { LinkProps } from 'next/link';
import React, { PropsWithChildren, useMemo } from 'react';

interface ILinkServer extends LinkProps {
  locale?: string;
  href: string;
}

const LinkServer = ({
  locale,
  href,
  children,
  ...otherProps
}: PropsWithChildren<ILinkServer>) => {
  const newHref = useMemo(() => {
    const currentLocale = locale || CONFIG.DEFAULT_LOCALE;
    return withLocalePath(href, currentLocale);
  }, [href, locale]);

  return (
    <Link href={newHref} {...otherProps}>
      {children}
    </Link>
  );
};

export default React.memo(LinkServer);
