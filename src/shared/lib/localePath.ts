import { CONFIG } from '@config';

export const isExternalPath = (path: string) => /^(https?:|mailto:|tel:|#)/i.test(path);

export const withLocalePath = (path: string | undefined, locale: string) => {
  if (path == null || path === '') {
    return `/${locale}`;
  }

  if (isExternalPath(path)) {
    return path;
  }

  const normalized = path.startsWith('/') ? path : `/${path}`;
  const localePrefix = `/${locale}`;

  if (normalized === localePrefix || normalized.startsWith(`${localePrefix}/`)) {
    return normalized;
  }

  if (normalized === '/') {
    return localePrefix;
  }

  return `${localePrefix}${normalized}`;
};

export const replaceLocaleInPathname = (
  pathname: string,
  currentLocale: string,
  nextLocale: string,
) => {
  const cleanPath = pathname || '/';
  const segments = cleanPath.split('/').filter(Boolean);

  if (segments.length > 0 && segments[0] === currentLocale) {
    segments[0] = nextLocale;
    return `/${segments.join('/')}`;
  }

  return withLocalePath(cleanPath, nextLocale);
};

export const getLocaleAndSlugFromPathname = (pathname: string) => {
  const segments = (pathname || '/').split('/').filter(Boolean);
  const firstSegment = segments[0];

  // Only treat first segment as locale when it matches supported locale keys.
  const hasLocalePrefix = firstSegment != null && CONFIG.LOCALES.includes(firstSegment);

  const locale = hasLocalePrefix ? firstSegment : CONFIG.DEFAULT_LOCALE;
  const slugSegments = hasLocalePrefix ? segments.slice(1) : segments;

  return {
    locale,
    slugSegments,
  };
};
