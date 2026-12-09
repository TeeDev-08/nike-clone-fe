import { languageEN, languageVN } from '@assets/images';
import { CONFIG } from '@config';
import { isExternalPath, withLocalePath } from '@shared/lib/localePath';

export interface ILocales {
  code?: string;
  name?: string;
  isDefault?: boolean;
  id?: number | string;
}

export interface HeaderMedia {
  url?: string;
  alternativeText?: string | null;
  name?: string;
  width?: number | null;
  height?: number | null;
}

export interface HeaderMenuRelated {
  id?: number | string;
  documentId?: string | null;
  title?: string | null;
  slug?: string | null;
  path?: string | null;
  url?: string | null;
  __type?: string | null;
}

export interface HeaderMenuItem {
  id: string;
  title: string;
  slug: string;
  path: string;
  externalPath: string;
  link: string;
  url: string;
  type: 'WRAPPER' | 'EXTERNAL' | 'INTERNAL' | string;
  related?: HeaderMenuRelated | null;
  children: HeaderMenuItem[];
}

export interface HeaderLanguageOption {
  code: string;
  shortLabel: string;
  icon: string;
}

const LANGUAGE_LABELS: Record<string, Omit<HeaderLanguageOption, 'code'>> = {
  vi: {
    shortLabel: 'VIE',
    icon: languageVN,
  },
  en: {
    shortLabel: 'ENG',
    icon: languageEN,
  },
};

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

const asString = (value: unknown) => {
  return typeof value === 'string' ? value.trim() : '';
};

const normalizeExternalHref = (href: string) => {
  const normalized = href.replace(/^\/+(?=https?:\/\/|www\.)/i, '');

  if (normalized === '' || isExternalPath(normalized)) {
    return normalized;
  }

  if (/^www\./i.test(normalized)) {
    return `https://${normalized}`;
  }

  if (/^https?-/i.test(normalized)) {
    return normalized.replace(/^(https?)-/i, '$1://');
  }

  return normalized;
};

const isHeaderHrefExternal = (href: string) => {
  const normalized = normalizeExternalHref(href);
  return isExternalPath(normalized);
};

const getFirstPathSegment = (value: string) => {
  return value.split('/').filter(Boolean)[0] || value;
};

const normalizeMenuItem = (item: any, index: number): HeaderMenuItem | null => {
  if (!isRecord(item)) {
    return null;
  }

  const related = isRecord(item.related) ? item.related : null;
  const title = asString(item?.title);
  const slug = asString(item?.slug);
  const rawType = asString(item?.type);
  let childrenRaw: unknown[] = [];

  if (Array.isArray(item.items)) {
    childrenRaw = item.items;
  } else if (Array.isArray(item.children)) {
    childrenRaw = item.children;
  }

  const children = childrenRaw
    .map((child, childIndex) => normalizeMenuItem(child, childIndex))
    .filter(Boolean) as HeaderMenuItem[];

  return {
    id: String(item.documentId || item.id || index),
    title,
    slug,
    path: asString(item.path),
    externalPath: asString(item.externalPath),
    link: asString(item.link),
    url: asString(item.url),
    type: rawType,
    related: related
      ? {
          id: related.documentId as number | string | undefined,
          documentId: asString(related.documentId) || null,
          title: asString(related.title) || null,
          slug: asString(related.slug) || null,
          path: asString(related.path) || null,
          url: asString(related.url) || null,
          __type: asString(related.__type) || null,
        }
      : null,
    children: rawType === 'WRAPPER' ? children : [],
  };
};

export const normalizeHeaderMenu = (menuSource?: unknown): HeaderMenuItem[] => {
  if (!Array.isArray(menuSource)) {
    return [];
  }

  return menuSource.map(normalizeMenuItem).filter(Boolean) as HeaderMenuItem[];
};

export const normalizeLanguages = (): HeaderLanguageOption[] => {
  return CONFIG.LOCALES.map(code => ({
    code,
    shortLabel: LANGUAGE_LABELS[code]?.shortLabel || code.toUpperCase(),
    icon: LANGUAGE_LABELS[code]?.icon || LANGUAGE_LABELS.vi.icon,
  }));
};

/**
 * Header navigation flow:
 * - INTERNAL: go to a local page, prioritizing related.path, then related.slug, then item.path, then item.slug.
 * - EXTERNAL: open externalPath/link/url/path/slug in a new tab.
 * - WRAPPER with children: open dropdown/collapse; each child still resolves by its own type.
 * - WRAPPER without children: behave like a normal link when it has a resolvable path/slug.
 * Some navigation data can return external URLs as `/https://...` or slugified `https-...`;
 * normalizeExternalHref keeps those external instead of turning them into locale-prefixed links.
 */
export const getHeaderMenuItemRawHref = (item: HeaderMenuItem) => {
  if (item.type === 'EXTERNAL') {
    return normalizeExternalHref(
      item.externalPath || item.link || item.url || item.path || item.slug,
    );
  }

  return item.related?.path || item.related?.slug || item.related?.url || item.path || item.slug;
};

export const getHeaderMenuItemHref = (item: HeaderMenuItem, locale: string) => {
  const rawHref = getHeaderMenuItemRawHref(item);

  if (rawHref === '') {
    return '';
  }

  if (item.type === 'EXTERNAL' || isHeaderHrefExternal(rawHref)) {
    return normalizeExternalHref(rawHref);
  }

  return withLocalePath(rawHref, locale);
};

export const isHeaderMenuItemExternal = (item: HeaderMenuItem) => {
  const rawHref = getHeaderMenuItemRawHref(item);
  return item.type === 'EXTERNAL' || isHeaderHrefExternal(rawHref);
};

export const getHeaderMenuItemActiveKey = (item: HeaderMenuItem) => {
  const rawHref = getHeaderMenuItemRawHref(item);
  return getFirstPathSegment(rawHref) || item.id;
};

export const getContactPath = (headerData?: any) => {
  const pageContact = headerData?.pageContact;

  return (
    pageContact?.path ||
    pageContact?.slug ||
    pageContact?.url ||
    pageContact?.data?.attributes?.path ||
    pageContact?.data?.attributes?.slug ||
    ''
  );
};
