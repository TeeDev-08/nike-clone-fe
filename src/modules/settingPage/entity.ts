export interface SettingPageInfoDTO {
  address?: string;
  email?: string;
  phoneNumber?: string;
}

export interface SettingPageDTO {
  id?: string | number;
  documentId?: string;
  zalo?: string;
  messager?: string;
  phone?: string;
  youtube?: string;
  tiktok?: string;
  info?: SettingPageInfoDTO;
}

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

const getString = (source: Record<string, unknown>, key: string) => {
  const value = source[key];
  return typeof value === 'string' ? value : undefined;
};

export const mapSettingPageDTO = (input: unknown): SettingPageDTO => {
  if (!isRecord(input)) {
    return {};
  }

  const info = isRecord(input.info) ? input.info : {};

  return {
    id: input.id as string | number | undefined,
    documentId: getString(input, 'documentId'),
    zalo: getString(input, 'zalo'),
    messager: getString(input, 'messager'),
    phone: getString(input, 'phone'),
    youtube: getString(input, 'youtube'),
    tiktok: getString(input, 'tiktok'),
    info: {
      address: getString(info, 'address'),
      email: getString(info, 'email'),
      phoneNumber: getString(info, 'phoneNumber'),
    },
  };
};
