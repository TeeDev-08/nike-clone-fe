/// <reference lib="webworker" />
import { clientsClaim, skipWaiting } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { registerRoute, setDefaultHandler } from 'workbox-routing';
import { CacheFirst, NetworkFirst, NetworkOnly, StaleWhileRevalidate } from 'workbox-strategies';

declare const self: ServiceWorkerGlobalScope;

self.__WB_DISABLE_DEV_LOGS = true;

const MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

const NextImagePlugin = {
  cacheKeyWillBeUsed: async ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    const rawUrl = url.searchParams.get('url');

    if (rawUrl != null) {
      return url.toString();
    }

    if (['.png', '.jpg', '.gif', '.webp', '.mp4', '.mp3'].some(ext => url.pathname.endsWith(ext))) {
      return url.pathname;
    }

    return request.url;
  },
};

clientsClaim();
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
skipWaiting();

// Keep entry route fast when users open the app.
registerRoute(
  ({ request, url }) =>
    request.mode === 'navigate' &&
    (url.pathname === '/en' || url.pathname === '/vi' || url.pathname === '/'),
  new NetworkFirst({
    cacheName: 'start-url',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 4,
        maxAgeSeconds: MAX_AGE_SECONDS,
        purgeOnQuotaError: true,
      }),
    ],
  }),
  'GET',
);

registerRoute(
  /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
  new CacheFirst({
    cacheName: 'google-fonts',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 30,
        maxAgeSeconds: 365 * 24 * 60 * 60,
        purgeOnQuotaError: true,
      }),
    ],
  }),
  'GET',
);

registerRoute(
  ({ request }) => request.destination === 'image',
  new CacheFirst({
    cacheName: 'next-image',
    plugins: [
      NextImagePlugin,
      new ExpirationPlugin({
        maxEntries: 80,
        maxAgeSeconds: 30 * 24 * 60 * 60,
        purgeOnQuotaError: true,
      }),
    ],
  }),
  'GET',
);

// Runtime env: giá trị đổi mỗi lần container recreate (không đổi theo build). PHẢI đứng trước rule
// "script" bên dưới (StaleWhileRevalidate, cache 7 ngày) — Workbox khớp theo thứ tự đăng ký, rule
// sau không bao giờ chạy tới nếu rule trước đã khớp.
registerRoute(({ url }) => url.pathname === '/env.js', new NetworkOnly(), 'GET');

// Same-origin API: prefer network but fallback to short-lived cache.
registerRoute(
  ({ url, request }) =>
    request.method === 'GET' &&
    url.origin === self.location.origin &&
    url.pathname.startsWith('/api/'),
  new NetworkFirst({
    cacheName: 'internal-api-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 50,
        maxAgeSeconds: 5 * 60,
        purgeOnQuotaError: true,
      }),
    ],
  }),
  'GET',
);

// External content API: allow short fallback caching.
registerRoute(
  /http(s)?:\/\/sta-asmtc\-api\./,
  new NetworkFirst({
    cacheName: 'external-api-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 100,
        maxAgeSeconds: MAX_AGE_SECONDS,
      }),
    ],
  }),
  'GET',
);

registerRoute(
  ({ request }) => request.destination === 'script' || request.destination === 'style',
  new StaleWhileRevalidate({
    cacheName: 'static-assets',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 80,
        maxAgeSeconds: MAX_AGE_SECONDS,
      }),
    ],
  }),
  'GET',
);

setDefaultHandler(new NetworkOnly());
