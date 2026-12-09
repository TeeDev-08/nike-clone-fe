import { Be_Vietnam_Pro } from 'next/font/google';

// Font nội dung của màn đăng nhập. Không export qua `@assets/fonts` để không kéo font vào layout
// toàn site — import trực tiếp từ '@assets/fonts/BeVietnamPro' ở trang cần dùng.
export const BeVietnamPro = Be_Vietnam_Pro({
  variable: '--font-be-vietnam-pro',
  display: 'swap',
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
});
