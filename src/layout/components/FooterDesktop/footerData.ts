export type FooterSocialIconType = 'facebook' | 'youtube' | 'tiktok' | 'instagram' | 'zalo';

export interface FooterMedia {
  url?: string;
  alternativeText?: string | null;
  name?: string;
  width?: number | null;
  height?: number | null;
}

export interface FooterSocialLink {
  id: string;
  label: string;
  href: string;
  iconType?: FooterSocialIconType;
  image?: string;
}

export interface FooterRelatedUnit {
  id: string;
  label: string;
  href: string;
}

export interface FooterViewData {
  addressLines: string;
  phoneLabel: string;
  phoneHref: string;
  socialLinks: FooterSocialLink[];
  relatedUnits: FooterRelatedUnit[];
  copyright: string;
  logo?: FooterMedia | null;
  logoMobile?: FooterMedia | null;
  visualImage?: FooterMedia | null;
}


const getPhoneHref = (phoneNumber?: string | null) => {
  if (typeof phoneNumber !== 'string' || phoneNumber.trim() === '') {
    return '';
  }

  return `tel:${phoneNumber.replace(/[^\d+]/g, '')}`;
};

const normalizeSocialLinks = (column1: any): FooterSocialLink[] => {
  return (['facebook', 'youtube', 'tiktok', 'instagram', 'zalo'] as const)
    .map(key => {
      const href = column1?.[key];
      if (typeof href !== 'string' || href.trim() === '') {
        return undefined;
      }

      return {
        id: key,
        label: key.charAt(0).toUpperCase() + key.slice(1),
        href,
        iconType: key,
      };
    })
    .filter(Boolean) as FooterSocialLink[];
};

const normalizeRelatedUnits = (column2: any): FooterRelatedUnit[] => {
  if (!Array.isArray(column2?.units)) {
    return [];
  }

  return column2.units
    .map((unit: any, index: number) => {
      const label = unit?.text;
      if (typeof label !== 'string' || label.trim() === '') {
        return undefined;
      }

      return {
        id: String(unit?.id || `unit-${index}`),
        label,
        href: typeof unit?.link === 'string' && unit.link.trim() !== '' ? unit.link : '#',
      };
    })
    .filter(Boolean) as FooterRelatedUnit[];
};

export const normalizeFooterData = (footerData?: any): FooterViewData => {
  const column1 = footerData?.footer?.column1 || {};
  const column2 = footerData?.footer?.column2 || {};
  const column3 = footerData?.footer?.column3 || {};
  const phoneLabel = typeof column1.phoneNumber === 'string' ? column1.phoneNumber : '';

  return {
    addressLines: column1.address,
    phoneLabel,
    phoneHref: getPhoneHref(phoneLabel),
    socialLinks: normalizeSocialLinks(column1),
    relatedUnits: normalizeRelatedUnits(column2),
    copyright:
      typeof footerData?.absoluteFooter?.copyRight === 'string'
        ? footerData.absoluteFooter.copyRight
        : '',
    logo: column1.logo || null,
    logoMobile: column1.logoMobile || null,
    visualImage: column3.image || null,
  };
};

export const isExternalHref = (href: string) => /^(https?:|mailto:|tel:|#)/i.test(href);
