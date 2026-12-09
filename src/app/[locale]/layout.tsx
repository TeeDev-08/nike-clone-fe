import 'antd/dist/reset.css';
import 'slick-carousel/slick/slick-theme.css';
import 'slick-carousel/slick/slick.css';
import 'tailwindcss/tailwind.css';
import '../../styles/styles.scss';

import { AntdRegistry } from '@ant-design/nextjs-registry';
import { Manrope, MTDValky } from '@assets/fonts';
import { favicon } from '@assets/images';
import { CONFIG } from '@config';
import { DeviceProvider } from '@shared/hook/useDeviceType';
import { AUTH_LOADING_SCRIPT } from '@shared/lib/authSession';
import Script from 'next/script';

import Providers from '../providers';

import { version as appVersion } from '../../../package.json';
import type { Metadata, Viewport } from 'next';
const META_CONFIG = {
  siteUrl: CONFIG.SITE_URL,
  siteName: CONFIG.SITE_NAME,
  title: CONFIG.SITE_NAME,
  description: CONFIG.SITE_DESCRIPTION,
  ogImage: '/opengraph-image.png',
  ogImageAlt: CONFIG.SITE_NAME,
};

export const metadata: Metadata = {
  metadataBase: new URL(META_CONFIG.siteUrl as string),
  title: {
    default: META_CONFIG.title,
    template: `%s | ${META_CONFIG.siteName}`,
  },
  description: META_CONFIG.description,
  icons: {
    icon: favicon,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: META_CONFIG.siteName,
  },
  openGraph: {
    title: META_CONFIG.title,
    description: META_CONFIG.description,
    url: META_CONFIG.siteUrl,
    siteName: META_CONFIG.siteName,
    type: 'website',
    locale: CONFIG.OG_LOCALE,
    images: [
      {
        url: META_CONFIG.ogImage,
        width: 512,
        height: 512,
        alt: META_CONFIG.ogImageAlt,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: META_CONFIG.title,
    description: META_CONFIG.description,
    images: [META_CONFIG.ogImage],
  },
  alternates: {
    canonical: META_CONFIG.siteUrl,
  },
  formatDetection: {
    telephone: false,
    date: false,
    email: false,
    address: false,
  },
  // Không phải SEO, chỉ để dev/QA xem nhanh bản đang chạy qua DevTools (Elements → <head>)
  other: {
    'app-version': appVersion,
  },
};

export const viewport: Viewport = {
  themeColor: CONFIG.THEME_COLOR,
};

// JSON-LD (JSON for Linking Data) — cách nhúng dữ liệu có cấu trúc (structured data) vào trang,
// theo chuẩn schema.org, để công cụ tìm kiếm (Google, Bing) hiểu ngữ nghĩa nội dung trang thay vì chỉ đọc text thô.
const buildOrganizationJsonLd = () => ({
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: META_CONFIG.siteName,
  url: META_CONFIG.siteUrl,
  description: META_CONFIG.description,
  logo: `${META_CONFIG.siteUrl}${favicon}`,
});

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<any>;
}) {
  const resolvedParams = await params;
  const locale = resolvedParams?.locale || CONFIG.DEFAULT_LOCALE;
  return (
    // suppressHydrationWarning: AUTH_LOADING_SCRIPT gắn thêm thuộc tính lên <html> trước khi React hydrate.
    <html
      lang={locale}
      className={`${MTDValky.variable} ${Manrope.variable}`}
      suppressHydrationWarning
    >
      <body>
        {/* window.__ENV__ — public/env.js LUÔN tồn tại thật (đã commit sẵn bản rỗng, không phải
            .gitignore) — nếu để .gitignore thì môi trường không chạy qua Docker (yarn start tay)
            sẽ không có file thật, request rơi vào catch-all [locale]/[[...slug]] và bị cache nhầm
            thành 1 "trang" trong Redis (đã gặp thật, xem comment trong generate-runtime-env.cjs).
            Container Docker ghi ĐÈ file này bằng giá trị thật lúc khởi động
            (scripts/generate-runtime-env.cjs). beforeInteractive đảm bảo chạy TRƯỚC mọi module Next
            khác, kể cả src/config/index.ts — CONFIG đọc được window.__ENV__ ngay lần đầu load,
            không có race. Next tự chèn script này vào <head> dù đặt ở đâu trong layout (xem docs
            next/script). */}
        <Script src="/env.js" strategy="beforeInteractive" />
        {/* Đặt đầu <body> để chạy trước khi trình duyệt vẽ nội dung phía dưới. */}
        {CONFIG.AUTH_ENABLED && <script dangerouslySetInnerHTML={{ __html: AUTH_LOADING_SCRIPT }} />}
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(buildOrganizationJsonLd()).replace(/</g, '\\u003c'),
          }}
        />
        <noscript
          dangerouslySetInnerHTML={{
            __html: `
              <iframe src="https://www.googletagmanager.com/ns.html?id=G-Z3N1ZCCMJY"
              height="0" width="0" style="display:none;visibility:hidden"></iframe>
            `,
          }}
        />
        <AntdRegistry>
          <Providers locale={locale}>
            <DeviceProvider>{children}</DeviceProvider>
          </Providers>
        </AntdRegistry>
      </body>
    </html>
  );
}
