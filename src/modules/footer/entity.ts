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

export interface FooterAbsoluteDTO {
  id?: string | number;
  copyRight?: string | null;
  [key: string]: unknown;
}

export interface FooterUnitDTO {
  id?: string | number;
  text?: string | null;
  link?: string | null;
  [key: string]: unknown;
}

export interface FooterColumn1DTO {
  id?: string | number;
  youtube?: string | null;
  facebook?: string | null;
  tiktok?: string | null;
  instagram?: string | null;
  zalo?: string | null;
  address?: string | null;
  phoneNumber?: string | null;
  logo?: StrapiMediaDTO | null;
  [key: string]: unknown;
}

export interface FooterColumn2DTO {
  id?: string | number;
  units?: FooterUnitDTO[];
  [key: string]: unknown;
}

export interface FooterColumn3DTO {
  id?: string | number;
  image?: StrapiMediaDTO | null;
  [key: string]: unknown;
}

export interface FooterContentDTO {
  id?: string | number;
  column1?: FooterColumn1DTO | null;
  column2?: FooterColumn2DTO | null;
  column3?: FooterColumn3DTO | null;
  [key: string]: unknown;
}

export interface FooterDTO {
  id?: string | number;
  documentId?: string;
  locale?: string;
  absoluteFooter?: FooterAbsoluteDTO | null;
  footer?: FooterContentDTO | null;
  [key: string]: unknown;
}


export const mapFooterDTO = (input: unknown): FooterDTO => {
  if (!isRecord(input)) {
    return {};
  }

  const footer = isRecord(input.footer) ? (input.footer as FooterContentDTO) : null;
  const absoluteFooter = isRecord(input.absoluteFooter)
    ? (input.absoluteFooter as FooterAbsoluteDTO)
    : null;

  return {
    ...input,
    id: (input.id as string | number | undefined) ?? undefined,
    documentId: typeof input.documentId === 'string' ? input.documentId : undefined,
    locale: typeof input.locale === 'string' ? input.locale : undefined,
    absoluteFooter,
    footer,
  };
};

export const mapFooterListDTO = (list: unknown): FooterDTO[] => {
  if (!Array.isArray(list)) {
    return [];
  }

  return list.map(mapFooterDTO);
};
