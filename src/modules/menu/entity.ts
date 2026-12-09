export type MenuType = 'WRAPPER' | 'EXTERNAL';

export interface MenuDTO {
  id: string;
  title: string;
  slug: string;
  path: string;
  type: MenuType;
  items: MenuDTO[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

export const mapMenuDTO = (input: any, index = 0): MenuDTO | null => {
  if (!isRecord(input)) {
    return null;
  }

  return {
    id: input.documentId as string,
    title: input?.title as string,
    slug: input?.slug as string,
    path: input?.path as string,
    type: input?.type as any,
    items: input?.items as any,
  };
};

export const mapMenuListDTO = (input: unknown): MenuDTO[] => {
  if (!Array.isArray(input)) {
    return [];
  }

  return input.map((item, index) => mapMenuDTO(item, index)).filter(Boolean) as MenuDTO[];
};
