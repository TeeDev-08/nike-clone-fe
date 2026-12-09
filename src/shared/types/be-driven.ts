export interface AppErrorDetails {
  [key: string]: unknown;
}

export interface BlockDTO {
  id?: string | number;
  __component: string;
  blockKey?: string;
  version?: string | number;
  blocks?: BlockDTO[];
  [key: string]: unknown;
}

// Strapi v5: media trả object phẳng (không còn { data: { attributes: {...} } } kiểu v4).
export interface SeoImageDTO {
  url?: string;
  width?: number;
  height?: number;
  alternativeText?: string | null;
  [key: string]: unknown;
}

export interface SeoDTO {
  metaTitle?: string;
  metaDescription?: string;
  keywords?: string;
  metaRobots?: string;
  canonicalURL?: string;
  metaImage?: SeoImageDTO;
  [key: string]: unknown;
}

export interface PageViewDTO {
  id?: string | number;
  documentId?: string;
  title?: string;
  slug?: string;
  locale?: string;
  seo?: SeoDTO | null;
  dynamicZone?: BlockDTO[];
  [key: string]: unknown;
}

export interface LocaleDTO {
  id?: string | number;
  code?: string;
  name?: string;
  isDefault?: boolean;
  [key: string]: unknown;
}

export interface LayoutDTO {
  header?: Record<string, unknown>;
  footer?: Record<string, unknown>;
  menu?: unknown[];
  settingPage?: unknown;
  locales?: LocaleDTO[];
}
