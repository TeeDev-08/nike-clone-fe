import { Oswald as OswaldFont } from 'next/font/google';

// Font hiển thị (tiêu đề) của màn đăng nhập. Không export qua `@assets/fonts` để không kéo font
// vào layout toàn site — import trực tiếp từ '@assets/fonts/Oswald' ở trang cần dùng.
export const Oswald = OswaldFont({
  variable: '--font-oswald',
  display: 'swap',
  subsets: ['latin', 'vietnamese'],
});
