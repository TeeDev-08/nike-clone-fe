export interface AboutUsMediaDTO {
  id?: number | string;
  documentId?: string | null;
  name?: string | null;
  alternativeText?: string | null;
  width?: number | null;
  height?: number | null;
  url?: string | null;
}

export interface AboutUsBlockDTO {
  __component?: 'block.intro-us' | string;
  id?: number | string;
  subTitle?: string | null;
  title?: string | null;
  description?: string | null;
  type?: string | null;
  style?: string | null;
  image1?: AboutUsMediaDTO | null;
  image2?: AboutUsMediaDTO | null;
}

export interface AboutUsImageData {
  alt: string;
  height?: number;
  src: string;
  width?: number;
}

export interface AboutUsViewData {
  eyebrow: string;
  title: string;
  description: string;
  style: string;
  image1: AboutUsImageData | null;
  image2: AboutUsImageData | null;
}

const asString = (value: unknown, fallback = '') => {
  return typeof value === 'string' && value.trim() !== '' ? value : fallback;
};

const getImage = (image?: AboutUsMediaDTO | null): AboutUsImageData | null => {
  const src = asString(image?.url);

  if (!src) {
    return null;
  }

  return {
    alt: asString(image?.alternativeText, asString(image?.name)),
    height: typeof image?.height === 'number' ? image.height : undefined,
    src,
    width: typeof image?.width === 'number' ? image.width : undefined,
  };
};

export const normalizeAboutUsData = (data?: AboutUsBlockDTO | null): AboutUsViewData => {
  const source = data || {};

  return {
    eyebrow: asString(source.subTitle),
    title: asString(source.title),
    description: asString(source.description),
    style: asString(source.style),
    image1: getImage(source.image1),
    image2: getImage(source.image2),
  };
};
