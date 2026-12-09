export interface PricingPackageDTO {
  id?: string | number;
  link?: string | null;
  name?: string | null;
  price?: string | null;
  unit?: string | null;
}

export interface PricingPackagesBlockDTO {
  __component?: 'block.pricing-packages';
  description?: string | null;
  id?: string | number;
  packages?: PricingPackageDTO[];
  subTitle?: string | null;
  title?: string | null;
}

export interface WeddingServicePackageItem {
  featured?: boolean;
  href?: string;
  id: string;
  price: string;
  title: string;
  unit: string;
}

export interface WeddingServicePackageViewData {
  description: string;
  eyebrow: string;
  items: WeddingServicePackageItem[];
  title: string;
}

const normalizeItem = (item: PricingPackageDTO, index: number): WeddingServicePackageItem => {
  const title = typeof item?.name === 'string' ? item.name : '';
  const price = typeof item?.price === 'string' ? item.price : '';
  const unit = typeof item?.unit === 'string' ? item.unit : '';
  const href = typeof item?.link === 'string' && item.link.trim() !== '' ? item.link : undefined;

  return {
    featured: index === 1,
    href,
    id: String(item?.id || `wedding-service-package-${index}`),
    price,
    title,
    unit,
  };
};

export const normalizeWeddingServicePackageData = (
  data?: PricingPackagesBlockDTO | any,
): WeddingServicePackageViewData => {
  const source = data?.attributes || data || {};
  const rawItems = Array.isArray(source?.packages) ? source.packages : [];

  return {
    description: typeof source?.description === 'string' ? source.description : '',
    eyebrow: typeof source?.subTitle === 'string' ? source.subTitle : '',
    items: rawItems.map(normalizeItem).slice(0, 3),
    title: typeof source?.title === 'string' ? source.title : '',
  };
};
