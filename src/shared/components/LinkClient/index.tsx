'use client';

import { CONFIG } from '@config';
import { LanguageSelector } from '@modules/setting/settingStore';
import { withLocalePath } from '@shared/lib/localePath';
import Link, { LinkProps } from 'next/link';
import React, { PropsWithChildren, useMemo } from 'react';
import { useSelector } from 'react-redux';

interface ILinkClient extends LinkProps {
  href: string;
}

const LinkClient = ({ href, children, ...otherProps }: PropsWithChildren<ILinkClient>) => {
  const language = useSelector(LanguageSelector);

  const newHref = useMemo(() => {
    const currentLocale = language || CONFIG.DEFAULT_LOCALE;
    return withLocalePath(href, currentLocale);
  }, [href, language]);

  return (
    <Link href={newHref} {...otherProps}>
      {children}
    </Link>
  );
};

export default React.memo(LinkClient);
