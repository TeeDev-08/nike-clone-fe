import Link from 'next/link';
import React, { useMemo } from 'react';

import { CONFIG } from '@config';
import { withLocalePath } from '@shared/lib/localePath';

export interface ILink {
  locale?: string;
  slug?: string;
  title?: string;
}

interface ILinkComponent {
  className?: string;
  data?: ILink;
  titleLink?: string;
  locale?: string;
  path?: string;
  href?: string;
  handleOnClick?: () => void;
  target?: React.HTMLAttributeAnchorTarget | undefined;
}

const LinkComponent = ({
  data,
  titleLink,
  locale,
  path,
  handleOnClick,
  ...otherProps
}: ILinkComponent) => {
  
  const href = useMemo(() => {
    const currentLocale = locale || CONFIG.DEFAULT_LOCALE;
    return withLocalePath(path ? path : data?.slug || otherProps.href || '/', currentLocale);
  }, [data?.slug, locale, otherProps.href, path]);

  return (
    <Link onClick={handleOnClick} href={href} {...otherProps}>
      {titleLink || data?.title}
    </Link>
  );
};

export default React.memo(LinkComponent);
