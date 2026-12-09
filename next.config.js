/** @type {import('next').NextConfig} */
const os = require('os');

const isProd = process.env.NODE_ENV == 'production';

// Cho phép truy cập dev server bằng IP LAN (test trên điện thoại/máy khác cùng mạng). Next.js
// mặc định chỉ chấp nhận origin `localhost` cho request tới asset dev-only, chặn còn lại. Cần
// dùng kèm script `next dev --hostname 0.0.0.0` (package.json) để server thực sự bind ra ngoài.
const allowedDevOrigins = !isProd
  ? Object.values(os.networkInterfaces())
      .flat()
      .filter(address => address && address.family === 'IPv4' && !address.internal)
      .map(address => address.address)
  : undefined;

// Server Actions so sánh header Origin với Host để chống CSRF; sau reverse-proxy nếu Host proxy
// forward lên khác domain public thật, Next từ chối 403 ở production. Lấy domain trực tiếp từ
// SITE_URL — dev/staging/production mỗi nơi có .env riêng nên tự ra giá trị đúng, không hard-code
// domain của bất kỳ dự án nào trong file chung này.
// Lưu ý: giá trị này bị đóng băng lúc `yarn build` (Next nhúng thẳng cấu hình đã resolve vào
// .next/standalone/server.js dạng JSON), KHÔNG đọc lại lúc container khởi động — khác với CONFIG
// trong src/config/index.ts (đọc process.env mỗi khi module đó được import, tức mỗi lần process
// mới). Đây là giới hạn riêng của next.config.js, không liên quan gì đến việc có prefix
// NEXT_PUBLIC_ hay không.
const serverActionsAllowedOrigin = (() => {
  if (!process.env.SITE_URL) return undefined;
  try {
    return new URL(process.env.SITE_URL).host;
  } catch {
    return undefined;
  }
})();

const withPWA = require('@ducanh2912/next-pwa').default({
  dest: 'public',
  sw: 'sw.js',
  register: true,
  disable: process.env.NODE_ENV === 'development',
  // '!env.js': runtime env (scripts/generate-runtime-env.cjs) bị next-pwa tự quét vào precache
  // manifest (CacheFirst theo hash __WB_REVISION__ cố định lúc build) nếu không loại trừ — phá cơ
  // chế runtime vì nội dung đổi lúc container boot, không đổi lúc build. Route NetworkOnly riêng ở
  // service-worker.ts chỉ chặn request thường, không chặn được entry đã nằm trong precache manifest.
  publicExcludes: ['!assets/icon/**/*', '!assets/images/no-cache/**/*', '!env.js'],
  workboxOptions: {
    swSrc: 'service-worker.ts',
    exclude: [
      /^app.*-build-manifest\.json/,
      /sw\.js/,
      /.*\.(tsx|ts|jsx)/,
      /.*\.(js|css)\.map/,
      /.*\/no\-cache\//,
    ],
  },
});

const nextConfig = {
  turbopack: {},
  allowedDevOrigins,
  experimental: {
    optimizePackageImports: ['antd', '@ant-design/icons', 'lodash', 'react-feather'],
    serverActions: {
      allowedOrigins: serverActionsAllowedOrigin ? [serverActionsAllowedOrigin] : undefined,
    },
  },
  headers: async () => {
    const CSPPolicy = `
    img-src 'self' blob: data: *.amazonaws.com *.recycledepot.io *.google.com *.googleapis.com *.gstatic.com *.altacloud.biz *.altasoftware.vn *.dev.altasoftware.vn *.dev-altamedia.com *.unigons.vn *.hpt.vn;
    media-src 'self' *.amazonaws.com *.recycledepot.io data: blob: *.altacloud.biz *.altasoftware.vn *.dev.altasoftware.vn *.dev-altamedia.com *.unigons.vn *.hpt.vn;
    connect-src 'self' *.amazonaws.com *.recycledepot.io *.hpt.vn https: https://*.ipify.org;
    default-src 'self' *.amazonaws.com *.recycledepot.io blob: data: *.google.com *.googleapis.com *.gstatic.com *.altacloud.biz *.altasoftware.vn *.dev.altasoftware.vn *.dev-altamedia.com *.unigons.vn *.hpt.vn;
    base-uri 'self';
    font-src 'self' *.amazonaws.com *.recycledepot.io blob: data: *.google.com *.googleapis.com *.gstatic.com *.unigons.vn *.hpt.vn;
    form-action 'self';
    frame-src 'self' *.google.com *.googleapis.com *.gstatic.com *.youtube.com *.hpt.vn;
    frame-ancestors 'self';
    object-src 'none';
    script-src 'self' blob: data: *.google.com *.googleapis.com *.gstatic.com *.googletagmanager.com 'unsafe-inline' 'unsafe-eval' *.tailwindcss.com *.hpt.vn https: https://*.ipify.org;
    script-src-attr 'none';
    style-src 'self' https: 'unsafe-inline' *.tailwindcss.com;
  `;

    const cleanedCSPPolicy = CSPPolicy.replace(/\s{2,}/g, ' ').trim();

    if (isProd) {
      return [
        {
          source: '/(.*)',
          headers: [
            {
              key: 'Cache-Control',
              value: 'public, s-maxage=1, stale-while-revalidate=59',
            },
            {
              key: 'x-powered-by',
              value: 'Alta Software Team',
            },
            {
              key: 'Content-Security-Policy',
              value: cleanedCSPPolicy,
            },
          ],
        },
        {
          source: '/(.*.json)',
          headers: [
            {
              key: 'Content-Type',
              value: 'application/json',
            },
          ],
        },
        {
          // Runtime env (scripts/generate-runtime-env.cjs) — không cache: container mới phải thấy
          // giá trị mới ngay, không đợi hết s-maxage/stale-while-revalidate của rule '/(.*)' ở trên.
          // Đặt sau '/(.*)' vì Next áp toàn bộ header khớp, key trùng thì entry sau thắng.
          source: '/env.js',
          headers: [
            {
              key: 'Cache-Control',
              value: 'no-store',
            },
          ],
        },
      ];
    }

    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'x-powered-by',
            value: 'Alta Software Team',
          },
        ],
      },
    ];
  },
  reactStrictMode: true,
  compiler: {
    removeConsole: isProd
      ? {
          exclude: ['error'],
        }
      : undefined,
  },
  output: 'standalone',
  poweredByHeader: false,
  trailingSlash: true,
  // Redis dùng chung cho ISR/Data Cache (unstable_cache) — thay in-memory mặc định per-process.
  // cacheMaxMemorySize: 0 BẮT BUỘC đi kèm — thiếu dòng này, Next vẫn giữ 1 lớp in-memory riêng
  // từng process nằm trước Redis, tái tạo lại đúng vấn đề "mỗi worker/container tự cache riêng"
  // mà cả phương án này sinh ra để giải quyết. Xem docs/guidelines/strapi-cache-fortedigital-plan.md.
  cacheHandler: require.resolve('./cache-handler.mjs'),
  cacheMaxMemorySize: 0,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.amazonaws.com',
      },
      {
        protocol: 'https',
        hostname: '*.dev-altamedia.com',
      },
      {
        protocol: 'https',
        hostname: '*.altacloud.biz',
      },
      {
        protocol: 'https',
        hostname: '*.dev.altasoftware.vn',
      },
      {
        protocol: 'https',
        hostname: '*.unigons.vn',
      },
      {
        protocol: 'https',
        hostname: '*.hpt.vn',
      },
      {
        protocol: 'https',
        hostname: '*.pepsishop.vn',
      },
    ],
    minimumCacheTTL: 60,
  },
};

module.exports = withPWA(nextConfig);
