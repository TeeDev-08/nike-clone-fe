const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

export interface StrapiMediaFormatDTO {
  ext?: string;
  url?: string;
  hash?: string;
  mime?: string;
  name?: string;
  path?: string | null;
  size?: number;
  width?: number;
  height?: number;
  sizeInBytes?: number;
  [key: string]: unknown;
}

export interface StrapiMediaDTO {
  id?: string | number;
  documentId?: string;
  name?: string;
  alternativeText?: string | null;
  caption?: string | null;
  width?: number | null;
  height?: number | null;
  formats?: Record<string, StrapiMediaFormatDTO> | null;
  hash?: string;
  ext?: string;
  mime?: string;
  size?: number;
  url?: string;
  previewUrl?: string | null;
  provider?: string;
  provider_metadata?: Record<string, unknown> | null;
  createdAt?: string;
  updatedAt?: string;
  publishedAt?: string;
  [key: string]: unknown;
}

export interface HeaderDTO {
  id?: string | number;
  documentId?: string;
  createdAt?: string;
  updatedAt?: string;
  publishedAt?: string;
  locale?: string;
  logo?: StrapiMediaDTO | null;
  logoMobile?: StrapiMediaDTO | null;
  pageContact?: Record<string, unknown> | null;
  localizations?: unknown[];
  strapi_stage?: unknown;
  attributes?: Record<string, unknown>;
  [key: string]: unknown;
}

export const mapHeaderDTO = (input: unknown): HeaderDTO => {
  if (!isRecord(input)) {
    return {};
  }

  return {
    ...input,
    id: (input.id as string | number | undefined) ?? undefined,
    documentId: typeof input.documentId === 'string' ? input.documentId : undefined,
    locale: typeof input.locale === 'string' ? input.locale : undefined,
    logo: isRecord(input.logo) ? (input.logo as StrapiMediaDTO) : null,
    logoMobile: isRecord(input.logoMobile) ? (input.logoMobile as StrapiMediaDTO) : null,
    pageContact: isRecord(input.pageContact) ? input.pageContact : null,
    localizations: Array.isArray(input.localizations) ? input.localizations : [],
  };
};

export const mapHeaderListDTO = (list: unknown): HeaderDTO[] => {
  if (!Array.isArray(list)) {
    return [];
  }

  return list.map(mapHeaderDTO);
};
