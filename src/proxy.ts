import { CONFIG } from '@config';
import { getLocaleAndSlugFromPathname, withLocalePath } from '@shared/lib/localePath';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

// TODO: điền đúng path cần bắt buộc đăng nhập khi có trang thật (vd. /profile, /don-hang)
const PROTECTED_PATH_SEGMENTS: string[] = ['/profile'];

export function proxy(request: NextRequest) {
  // Thay cho src/app/page.tsx (đã xóa) — dời redirect "/" -> "/{locale}" ra khỏi page component,
  // để app/page.tsx không còn tồn tại và app/[locale]/layout.tsx trở thành root layout hợp lệ
  // duy nhất (đúng pattern i18n Next.js: "root layout can be under a dynamic segment").
  if (request.nextUrl.pathname === '/') {
    return NextResponse.redirect(new URL(`/${CONFIG.DEFAULT_LOCALE}`, request.url));
  }

  // Chrome DevTools tự gọi path này khi DevTools đang mở (dò cấu hình Workspace) — không phải
  // request thật của user. Không chặn được Chrome gửi request, chỉ chặn được việc nó rơi vào
  // segment [locale] (locale=".well-known") kéo theo 4 lệnh gọi Strapi thừa + log lỗi ồn ào.
  // Trả 200 rỗng để Chrome coi như "không có gì", im lặng luôn.
  if (request.nextUrl.pathname === '/.well-known/appspecific/com.chrome.devtools.json') {
    return NextResponse.json({});
  }

  if (!CONFIG.AUTH_ENABLED) return;

  const hasSession = Boolean(request.cookies.get('token')?.value);
  const isLoginPage = request.nextUrl.pathname.includes(CONFIG.LOGIN_PAGE);
  const isProtected = PROTECTED_PATH_SEGMENTS.some(p => request.nextUrl.pathname.includes(p));

  // Giữ nguyên locale đang dùng khi redirect — path không có prefix locale sẽ bị "/" đá về DEFAULT_LOCALE
  // hoặc rơi nhầm vào [locale]/(landing) (vd. "/login" bị hiểu là locale = "login").
  const { locale } = getLocaleAndSlugFromPathname(request.nextUrl.pathname);

  if (hasSession && isLoginPage) {
    return NextResponse.redirect(new URL(withLocalePath('/', locale), request.url));
  }
  if (!hasSession && isProtected) {
    return NextResponse.redirect(new URL(withLocalePath(CONFIG.LOGIN_PAGE, locale), request.url));
  }
}

// matcher phải là chuỗi tĩnh (Next phân tích lúc build) nên không dùng được CONFIG.LOGIN_PAGE ở đây.
export const config = {
  matcher: [
    '/',
    '/.well-known/appspecific/com.chrome.devtools.json',
    '/:locale/profile/:path*',
    '/:locale/login',
    '/:locale/dang-nhap',
  ],
};
