import { CONFIG } from '@config';
import type { MetadataRoute } from 'next';

// Bản tối thiểu — chỉ liệt kê trang chủ mỗi locale. Mở rộng đủ danh sách trang CMS cần thêm 1
// repository function kiểu "liệt kê toàn bộ slug đã publish" (chưa có trong viewsRepository.ts
// hiện tại) rồi map từng slug/locale vào đây. Không tự bịa thêm URL khi chưa có nguồn dữ liệu
// thật, tránh sitemap sai lệch với site thật.
export default function sitemap(): MetadataRoute.Sitemap {
  return CONFIG.LOCALES.map(locale => ({
    url: `${CONFIG.SITE_URL}/${locale}`,
    lastModified: new Date(),
    changeFrequency: 'daily',
    priority: locale === CONFIG.DEFAULT_LOCALE ? 1 : 0.8,
  }));
}
