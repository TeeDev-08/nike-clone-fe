import { BlockDTO, PageViewDTO } from '@shared/types/be-driven';

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

const mapBlock = (value: unknown): BlockDTO | null => {
  if (!isRecord(value)) {
    return null;
  }

  const component = value.__component;
  if (typeof component !== 'string' || component.trim() === '') {
    return null;
  }

  const childrenRaw = Array.isArray(value.blocks)
    ? value.blocks
    : Array.isArray(value.innerBlocks)
      ? value.innerBlocks
      : Array.isArray(value.dynamicZone)
        ? value.dynamicZone
        : [];

  const children = childrenRaw.map(mapBlock).filter(Boolean) as BlockDTO[];

  return {
    ...value,
    __component: component,
    blocks: children,
  };
};

const getPageSource = (input: unknown): Record<string, unknown> | null => {
  if (Array.isArray(input)) {
    return isRecord(input[0]) ? input[0] : null;
  }

  if (!isRecord(input)) {
    return null;
  }

  return input;
};

export const mapPageViewDTO = (input: unknown): PageViewDTO | null => {
  const page = getPageSource(input);

  if (!page) {
    return null;
  }

  const source = isRecord(page.attributes) ? page.attributes : page;
  const blocksRaw = Array.isArray(source.dynamicZone)
    ? source.dynamicZone
    : Array.isArray(source.blocks)
      ? source.blocks
      : [];
  const blocks = blocksRaw.map(mapBlock).filter(Boolean) as BlockDTO[];

  return {
    ...source,
    id: (page.id as string | number | undefined) ?? (source.id as string | number | undefined),
    documentId: typeof source.documentId === 'string' ? source.documentId : undefined,
    title: typeof source.title === 'string' ? source.title : undefined,
    slug: typeof source.slug === 'string' ? source.slug : undefined,
    locale: typeof source.locale === 'string' ? source.locale : undefined,
    seo: isRecord(source.seo) ? (source.seo as PageViewDTO['seo']) : null,
    dynamicZone: blocks,
  };
};

export const mapPageViewListDTO = (list: unknown): PageViewDTO[] => {
  if (!Array.isArray(list)) {
    return [];
  }

  return list.map(mapPageViewDTO).filter(Boolean) as PageViewDTO[];
};
