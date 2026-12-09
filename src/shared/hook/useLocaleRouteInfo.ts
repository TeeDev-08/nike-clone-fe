'use client';

import { CONFIG } from '@config';
import { getLocaleAndSlugFromPathname } from '@shared/lib/localePath';
import { useParams, usePathname } from 'next/navigation';

export const useLocaleRouteInfo = () => {
  const params = useParams<{ locale?: string }>();
  const pathname = usePathname() || '/';

  const { locale: localeFromPath, slugSegments } = getLocaleAndSlugFromPathname(pathname);
  const locale = params?.locale || localeFromPath || CONFIG.DEFAULT_LOCALE;

  return {
    locale,
    pathname,
    slugSegments,
  };
};
