import { CONFIG } from '@config';
import ViewsPresenter from '@modules/views/viewsPresenter';

import { resolveContentTypeKind, StrapiWebhookPayload } from './entity';

// generateStaticParams (xem [[...slug]]/page.tsx) tạo 2 route tĩnh riêng biệt cho trang chủ mỗi
// locale: "/{locale}" (slug: []) VÀ "/{locale}/{HOME_PAGE}" (slug thật từ Strapi, vd "trang-chu")
// — cùng nội dung nhưng là 2 cache entry khác nhau trong Redis. Phải revalidate cả 2 khi trang chủ
// đổi, chỉ xoá 1 cái sẽ để lại cache cũ ở cái còn lại.
const buildPagePaths = (locale: string, slug: string): string[] => {
  if (slug === CONFIG.HOME_PAGE) {
    return [`/${locale}`, `/${locale}/${slug}`];
  }
  return [`/${locale}/${slug}`];
};

// Không tự gọi revalidatePath() ở đây — hàm này chỉ tính TOÁN path cần revalidate, để route
// handler (nơi thật sự import 'next/cache') mới thực hiện side-effect, giữ hàm này test được bằng
// unit test thuần (mock getAllPageSlugs, không cần mock next/cache).
export const resolveRevalidationPaths = async (payload: StrapiWebhookPayload): Promise<string[]> => {
  const kind = resolveContentTypeKind(payload);

  if (kind === 'ignored') {
    return [];
  }

  if (kind === 'page') {
    const locale = payload.entry?.locale ?? CONFIG.DEFAULT_LOCALE;
    const slug = payload.entry?.slug;
    if (!slug) {
      return [];
    }
    return buildPagePaths(locale, slug);
  }

  // kind === 'shared' (Header/Footer/Menu/SettingPage) — không gắn với 1 trang cụ thể, phải
  // revalidate toàn bộ trang của đúng locale bị đổi. Nếu payload không có locale (single-type
  // chưa bật i18n), coi như ảnh hưởng tất cả locale.
  const pages = await ViewsPresenter.getAllPageSlugs();
  const targetLocale = payload.entry?.locale;
  const affectedPages = targetLocale ? pages.filter(page => page.locale === targetLocale) : pages;
  const affectedLocales = targetLocale ? [targetLocale] : CONFIG.LOCALES;

  const paths = new Set<string>();
  affectedLocales.forEach(locale => paths.add(`/${locale}`));
  affectedPages.forEach(page => buildPagePaths(page.locale, page.slug).forEach(path => paths.add(path)));

  return Array.from(paths);
};
