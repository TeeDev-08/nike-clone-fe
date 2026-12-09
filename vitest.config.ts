import { defineConfig } from 'vitest/config';

// Đợt 1 (xem docs/template-v2-plan.md Phase 8): chỉ test logic thuần, không cần DOM.
// environment: 'node' — nhẹ, nhanh. Khi thêm test component (Đợt 2) mới cần 'jsdom' +
// @testing-library/react, lúc đó có thể tách qua environmentMatchGlobs thay vì đổi hẳn ở đây.
//
// resolve.tsconfigPaths: Vite 8 tự đọc alias (@core/*, @shared/*...) từ tsconfig.json —
// không cần gói `vite-tsconfig-paths` riêng nữa.
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    css: false,
  },
});
