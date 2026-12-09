import { CONFIG } from '@config';
import { logger } from '@core/logger';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Xoá SẠCH toàn bộ cache thủ công — dùng khi cần gấp (sau fix khẩn, migrate dữ liệu Strapi hàng
// loạt...), không cần đợi TTL 900s hay webhook Strapi bắn từng phần. Khác /api/revalidate (chỉ
// xoá đúng phạm vi 1 trang/1 locale theo content-type đổi) — endpoint này xoá toàn site cùng lúc.
// Tắt mặc định (CACHE_PURGE_ENABLED=false) — trả 404 để giấu luôn sự tồn tại của endpoint.
// Xem docs/guidelines/strapi-webhook-revalidate.md.
export async function POST(request: NextRequest) {
  if (!CONFIG.CACHE_PURGE_ENABLED) {
    return NextResponse.json({ purged: false, message: 'Not found' }, { status: 404 });
  }

  // Dùng chung secret với /api/revalidate (STRAPI_WEBHOOK_REVALIDATE_SECRET) — 1 secret, 1 header,
  // 2 endpoint có 2 cờ bật/tắt độc lập (CACHE_PURGE_ENABLED riêng).
  const secret = request.headers.get('x-revalidate-secret');
  if (!CONFIG.STRAPI_WEBHOOK_REVALIDATE_SECRET || secret !== CONFIG.STRAPI_WEBHOOK_REVALIDATE_SECRET) {
    logger.error('cache-purge', 'Unauthorized purge call', { secret });
    return NextResponse.json({ purged: false, message: 'Unauthorized' }, { status: 401 });
  }

  // revalidatePath('/', 'layout') CHỈ phủ cây layout dưới [locale] (root layout thật của dự án là
  // app/[locale]/layout.tsx, không phải app/layout.tsx — đã bỏ từ trước theo quyết định kiến trúc).
  // Các route đặc biệt nằm NGANG HÀNG với [locale] (app/manifest.ts, sitemap.ts, robots.ts,
  // llms.txt/route.ts) không kế thừa tag đó, phải xoá riêng từng path — đã xác nhận bằng test thật
  // (redis-cli KEYS * sau khi gọi endpoint này vẫn còn "/manifest.webmanifest").
  revalidatePath('/', 'layout');
  revalidatePath('/manifest.webmanifest');
  revalidatePath('/sitemap.xml');
  revalidatePath('/robots.txt');
  revalidatePath('/llms.txt');

  logger.info('cache-purge', 'Purged entire cache');

  return NextResponse.json({ purged: true });
}
