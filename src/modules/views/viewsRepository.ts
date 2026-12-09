import { CONFIG } from '@config';
import strapiHttp from '@repository/strapiHttp';

import { mapPageViewDTO, mapPageViewListDTO } from './entity';

export const getViews = async (slug?: string, locale?: string) => {
  return strapiHttp.execute({
    path: '/pages',
    params: {
      populate: '*',
      locale: locale ?? CONFIG.DEFAULT_LOCALE,
      filters: {
        slug: slug || CONFIG.HOME_PAGE,
      },
    },
    showSuccess: false,
    showError: true,
    convert: response => {
      return mapPageViewDTO(response.data);
    },
  });
};

// Dùng cho generateStaticParams (ISR) — chỉ cần slug, không cần populate block/section như
// getViews, nên gọi riêng, nhẹ hơn nhiều. Lặp qua từng locale vì Strapi trả list theo 1 locale/lần.
export const getAllPageSlugs = async (): Promise<Array<{ slug: string; locale: string }>> => {
  const results = await Promise.all(
    CONFIG.LOCALES.map(locale =>
      strapiHttp
        .execute({
          path: '/pages',
          params: {
            locale,
            fields: ['slug'],
            pagination: { pageSize: 100 },
          },
          showSuccess: false,
          showError: true,
          convert: response => mapPageViewListDTO(response.data),
        })
        .then(pages =>
          pages
            .filter((page): page is { slug: string } => typeof page.slug === 'string')
            .map(page => ({ slug: page.slug, locale })),
        ),
    ),
  );

  return results.flat();
};
