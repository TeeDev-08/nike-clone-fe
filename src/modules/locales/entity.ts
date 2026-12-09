import { LocaleDTO } from '@shared/types/be-driven';

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

export const mapLocaleDTO = (input: unknown): LocaleDTO => {
  if (!isRecord(input)) {
    return {};
  }

  // Spread trước, ép kiểu ghi đè SAU — khớp thứ tự dùng ở footer/header/views entity.ts. Spread
  // sau (như bản cũ) làm input gốc ghi đè lại field vừa ép kiểu, mất tác dụng validate.
  return {
    ...input,
    id: (input.id as string | number | undefined) ?? undefined,
    code: typeof input.code === 'string' ? input.code : undefined,
    name: typeof input.name === 'string' ? input.name : undefined,
    isDefault: typeof input.isDefault === 'boolean' ? input.isDefault : undefined,
  };
};

export const mapLocaleListDTO = (list: unknown): LocaleDTO[] => {
  if (!Array.isArray(list)) {
    return [];
  }

  return list.map(mapLocaleDTO);
};
