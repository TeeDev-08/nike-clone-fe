import project from '../../project.config.json';

// Runtime env (đổi được sau khi build, không cần build lại) — chỉ áp dụng cho 5 key CLIENT đọc
// (SITE_KEY, TELEMETRY_ENABLED, TELEMETRY_ENDPOINT, APP_NAME, LOGIN_PAGE), 
export const getRuntimeEnv = (key: string): string | undefined =>
  typeof window !== 'undefined' ? (window as any).__ENV__?.[key] : undefined;

export const CONFIG = {
  PROJECT_SLUG: project.slug,
  SITE_NAME: project.siteName,
  SITE_DESCRIPTION: project.description,
  OG_LOCALE: project.ogLocale,
  THEME_COLOR: project.themeColor,
  AUTH_ENABLED: project.authEnabled, // false = landing không có đăng nhập
  DEFAULT_LOCALE: project.defaultLocale,
  LOCALES: project.locales,
  HOME_PAGE: project.homePage,
  SEARCH_PAGE: '/tim-kiem',
  
  STRAPI_URL: process.env.STRAPI_URL || 'https://nhahangthuyta-cms.dev.altasoftware.vn',
  AUTH_TOKEN: process.env.TOKEN,

  STRAPI_WEBHOOK_REVALIDATE_ENABLED: process.env.STRAPI_WEBHOOK_REVALIDATE_ENABLED === 'true',
  STRAPI_WEBHOOK_REVALIDATE_SECRET: process.env.STRAPI_WEBHOOK_REVALIDATE_SECRET,

  API_BASE_URL: process.env.API_BASE_URL,
  ACCESS_TOKEN_MAX_AGE: process.env.ACCESS_TOKEN_MAX_AGE
    ? Number(process.env.ACCESS_TOKEN_MAX_AGE)
    : 60 * 60 * 24 * 7, // 7 ngày
  REFRESH_TOKEN_MAX_AGE: process.env.REFRESH_TOKEN_MAX_AGE
    ? Number(process.env.REFRESH_TOKEN_MAX_AGE)
    : 60 * 60 * 24 * 30, // 30 ngày

  CACHE_REDIS_URL: process.env.CACHE_REDIS_URL || 'redis://localhost:6379',
  CACHE_TTL_SECONDS: Number(process.env.CACHE_TTL_SECONDS) || 900,
  CACHE_PURGE_ENABLED: process.env.CACHE_PURGE_ENABLED === 'true',

  SITE_URL: process.env.SITE_URL || 'https://nhahangthuyta.dev.altasoftware.vn',

  // Runtime env (client)
  APP_NAME: getRuntimeEnv('APP_NAME') || process.env.NEXT_PUBLIC_APP_NAME || project.slug,
  LOGIN_PAGE: getRuntimeEnv('LOGIN_PAGE') || process.env.NEXT_PUBLIC_LOGIN_PAGE || '/login',
  SITE_KEY:
    getRuntimeEnv('RECAPTCHA_KEY') ||
    process.env.NEXT_PUBLIC_RECAPTCHA_KEY ||
    '6LdfDBMmAAAAAMrYoJlCIDyKYMJ6qnVrreOSbBUh',
  TELEMETRY_ENABLED:
    (getRuntimeEnv('TELEMETRY_ENABLED') ?? process.env.NEXT_PUBLIC_TELEMETRY_ENABLED) === 'true',
  TELEMETRY_ENDPOINT:
    getRuntimeEnv('TELEMETRY_ENDPOINT') ||
    process.env.NEXT_PUBLIC_TELEMETRY_ENDPOINT ||
    '/telemetry/v1/events',
  TELEMETRY_RELEASE: process.env.NEXT_PUBLIC_TELEMETRY_RELEASE || 'development',

  BUILD_UI: process.env.BUILD_UI === 'true', // chỉ render-blocks.tsx (server component) đọc
  MOBILE_WIDTH: 600,
  TABLET_WIDTH: 1024,
  API_KEY_GG_MAP:
    process.env.NEXT_PUBLIC_API_KEY_GG_MAP || 'AIzaSyCUl_Bfc4ztoB9wrIOHST6iJtAORie66Hc',
  COPYRIGHT: process.env.NEXT_PUBLIC_COPYRIGHT || 'Copyright Alta Software',
};
