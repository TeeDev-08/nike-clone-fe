import { CONFIG } from '@config';
import FooterPresenter from '@modules/footer/footerPresenter';
import HeaderPresenter from '@modules/header/headerPresenter';
import MenuPresenter from '@modules/menu/menuPresenter';
import SettingPagePresenter from '@modules/settingPage/settingPagePresenter';
import ViewsPresenter from '@modules/views/viewsPresenter';
import { LayoutDTO, PageViewDTO } from '@shared/types/be-driven';
import { notFound } from 'next/navigation';
import { cache } from 'react';

// Mọi path lạ đều rơi vào segment động [locale] (Chrome DevTools tự gọi /.well-known/appspecific/...,
// bot dò /wp-admin...) khiến locale thành ".well-known". Chặn ngay tại tầng data để 1 request rác
// không kéo theo 4 lệnh gọi Strapi với locale không tồn tại.
const assertSupportedLocale = (locale: string) => {
  if (!CONFIG.LOCALES.includes(locale)) {
    notFound();
  }
};

// Chỉ Strapi trả 404 mới nghĩa là "không có nội dung" → 404 thật. Lỗi khác (5xx, timeout, mất kết nối,
// token sai) là lỗi tạm/cấu hình: PHẢI ném lại. Nếu nuốt thành notFound(), lần revalidate ISR gặp
// Strapi chập chờn sẽ render ra 404 "thành công" và thay bản trang tốt đang cache; còn ném lỗi thì
// Next giữ nguyên trang cũ và thử lại ở request sau (xem docs ISR, mục xử lý lỗi khi revalidate).
// Khai báo bằng function (không phải const arrow) để TypeScript hiểu đây là điểm kết thúc luồng
// (never) và không báo "used before being assigned" ở nơi gọi.
export function notFoundOrRethrow(err: unknown): never {
  if ((err as { status?: number })?.status === 404) {
    notFound();
  }
  throw err;
}

export const getLayoutsByLocale = cache(async (locale: string): Promise<LayoutDTO> => {
  assertSupportedLocale(locale);

  const [header, footer, menu, settingPage] = await Promise.all([
    HeaderPresenter.getHeader(locale),
    FooterPresenter.getFooter(locale),
    MenuPresenter.getMenus(locale),
    SettingPagePresenter.getSettingPage(locale),
  ]);

  return {
    header,
    footer,
    menu,
    settingPage,
  };
});

export const getLandingView = cache(
  async (locale: string, slugSegments?: string[]): Promise<PageViewDTO | null> => {
    assertSupportedLocale(locale);

    const slugs = slugSegments || [];
    const slug = slugs.length > 0 ? slugs[slugs.length - 1] : CONFIG.HOME_PAGE.replace(/^\/+/, '');

    return ViewsPresenter.getViews(slug, locale);
  },
);
