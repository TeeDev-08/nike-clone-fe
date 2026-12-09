import { CONFIG } from '@config';
import type { MetadataRoute } from 'next';

// Thay cho public/manifest.json (đã xoá): tên, mô tả, màu, ngôn ngữ mở đầu đều lấy từ
// project.config.json qua CONFIG nên không phải sửa riêng file này khi clone dự án.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: CONFIG.SITE_NAME,
    short_name: CONFIG.SITE_NAME,
    description: CONFIG.SITE_DESCRIPTION,
    theme_color: CONFIG.THEME_COLOR,
    background_color: '#ffffff',
    display: 'standalone',
    orientation: 'portrait',
    scope: '/',
    start_url: `/${CONFIG.DEFAULT_LOCALE}`,
    icons: [
      {
        src: '/favicon/web-app-manifest-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/favicon/web-app-manifest-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
