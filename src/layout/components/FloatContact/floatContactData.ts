export type FloatContactItemType = 'zalo' | 'youtube' | 'messenger' | 'tiktok';

export interface FloatContactItem {
  href: string;
  id: FloatContactItemType;
  label: string;
}

export interface FloatContactViewData {
  items: FloatContactItem[];
  phoneLabel: string;
  phoneNumber: string;
}

export interface FloatContactSource {
  zalo?: string;
  youtube?: string;
  messager?: string;
  tiktok?: string;
  phone?: string;
}

export const getPhoneHref = (phoneNumber?: string) =>
  phoneNumber ? `tel:${phoneNumber.replace(/[^\d+]/g, '')}` : '';

export const normalizeFloatContactData = (data?: FloatContactSource): FloatContactViewData => {
  const items = [
    { href: data?.zalo || '', id: 'zalo', label: 'Zalo' },
    { href: data?.youtube || '', id: 'youtube', label: 'YouTube' },
    { href: data?.messager || '', id: 'messenger', label: 'Messenger' },
    { href: data?.tiktok || '', id: 'tiktok', label: 'TikTok' },
  ].filter(item => item.href) as FloatContactItem[];

  return {
    items,
    phoneLabel: 'So dien thoai',
    phoneNumber: data?.phone || '',
  };
};
