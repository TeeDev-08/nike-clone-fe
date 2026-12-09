<!-- ENCODING: UTF-8 -->
# Kế hoạch nâng cấp Landing Page Template lên Next.js mới nhất

Cập nhật: **2026-04-09**

## 1) Mục tiêu
- Nâng template lên **Next.js 16.2.3** (latest tại thời điểm lập kế hoạch).
- Chuẩn hóa cấu trúc để dễ mở rộng, dễ onboarding và dễ bảo trì.
- Đồng bộ dependency lên bản mới, tách nhóm `safe update` và `breaking update`.
- Giảm technical debt (router lai Pages/App, config cũ, package không còn phù hợp).

## 2) Hiện trạng dự án (audit nhanh)

### 2.1 Stack hiện tại
- Next.js: `^16.1.1`
- React / React DOM: `^19.2.3`
- TypeScript: `^5.9.3`
- Router: đang dùng **lai** giữa `src/pages/*` và `src/app/*`
- CSS: SCSS + Tailwind 3.3.1
- State: Redux Toolkit + redux-persist

### 2.2 Vấn đề kỹ thuật đang tồn tại
- Script `npm run lint` đang gọi `next lint` và bị lỗi với Next 16 (CLI không còn command này như trước).
- Script `export: next export` không còn phù hợp với Next mới.
- `tsconfig.json` có `ignoreDeprecations: "6.0"` -> `npx tsc --noEmit` bị lỗi.
- Build hiện tại fail do asset 404 không tồn tại:
  - `src/pages/404/styles.scss` đang trỏ tới `../../shared/assets/background/404bg.png`.
- Có cảnh báo: `i18n configuration in next.config.js is unsupported in App Router` (do dự án đang có `src/app` song song `src/pages`).
- Có package legacy/ít cập nhật: `next-pwa@5.6.0` (phát hành cũ), `nextjs-progressbar@0.0.16`.
- Có package có dấu hiệu không cần thiết/không dùng: `next-images`, `optimize-css-assets-webpack-plugin`, `terser-webpack-plugin`.
- Alias `@assets/*` đang trỏ vào `public/assets/*`; trong `public` đang chứa cả file code `.ts/.tsx` (không tốt cho kiến trúc).
- `src/pages/index.tsx` và `src/pages/[...slug]/index.tsx` trùng lặp logic gần như 100%.

## 3) Mục tiêu kiến trúc sau nâng cấp
- Chốt 1 router: **App Router** (không song song `pages`).
- Server-first rendering:
  - Data fetch ở server component / route handler.
  - Giảm phụ thuộc `getServerSideProps` và state global không cần thiết.
- SEO/Metadata theo App Router (`generateMetadata`) thay vì `next/head` ở từng page.
- Provider pattern rõ ràng:
  - `src/app/providers.tsx` gồm Redux, Persist, Intl, Antd ConfigProvider.
- Tách rõ 3 khu vực:
  - `src/app` (routing + entry point)
  - `src/features` (business blocks)
  - `src/shared` (ui, hooks, lib, api)

## 4) Đề xuất cấu trúc thư mục

```text
src/
  app/
    [locale]/
      (landing)/
        [[...slug]]/
          page.tsx
      not-found.tsx
      layout.tsx
    api/
      customers/route.ts
      get-header/route.ts
    providers.tsx
    globals.scss
  features/
    header/
    footer/
    landing-blocks/
  shared/
    api/
    ui/
    hooks/
    lib/
    types/
  assets/
    images/
    icons/
    fonts/
```

## 5) Lộ trình nâng cấp (theo phase)

## Phase 0 - Ổn định baseline (P0)
Mục tiêu: dự án build được trước khi nâng cấp lớn.

Checklist:
- Sửa lỗi asset 404 (`src/pages/404/styles.scss`) để build pass.
- Sửa `tsconfig.json`:
  - bỏ `ignoreDeprecations: "6.0"` (hoặc đặt giá trị hợp lệ theo TS version).
  - đổi `target` từ `es5` lên `ES2022`.
- Chuẩn hóa scripts:
  - `dev`: `next dev`
  - `build`: `next build`
  - `start`: `next start`
  - `lint`: `eslint .`
  - thêm `typecheck`: `tsc --noEmit`
  - bỏ script `export` nếu không build static.
- Chọn 1 package manager duy nhất (`yarn` hoặc `pnpm`), cam kết lockfile.

Exit criteria:
- `yarn lint`, `yarn typecheck`, `yarn build` pass trên branch baseline.

## Phase 1 - Nâng cấp dependency an toàn (P1)
Mục tiêu: cập nhật các gói có rủi ro thấp trước.

Dependencies (safe/low risk):
- `next` -> `^16.2.3`
- `react`, `react-dom` -> `^19.2.5`
- `antd` -> `^6.3.5`
- `@ant-design/icons` -> `^6.1.1`
- `axios` -> `^1.15.0`
- `dayjs` -> `^1.11.20`
- `lodash` -> `^4.18.1`
- `react-google-recaptcha-v3` -> `^1.11.0`
- `react-slick` -> `^0.31.0`
- `sass` -> `^1.99.0`

Dev dependencies (safe/low risk):
- `eslint-config-next` -> `^16.2.3`
- `prettier` -> `^3.8.1`
- `postcss` -> `^8.5.9`
- `autoprefixer` -> `^10.4.27`
- `@types/react` -> `^19.2.14`
- `@types/lodash` -> `^4.17.24`
- `@types/leaflet` -> `^1.9.21`
- `@types/react-slick` -> `^0.23.13`
- `@types/redux-logger` -> `^3.0.13`
- `workbox-*` -> `^7.4.0`

Ghi chú:
- `@types/node`: khuyến nghị `^22.x` để đồng bộ Node LTS runtime (dù latest là `25.5.2`).

## Phase 2 - Breaking update và thay thế package (P1/P2)
Mục tiêu: xử lý package có breaking change/legacy.

### 2.1 Package cần thay thế/loại bỏ
- Bỏ `nextjs-progressbar` (rất cũ).
  - Thay bằng `next-nprogress-bar@^2.4.7` hoặc dùng `app/loading.tsx`.
- Bỏ `uuidv4`.
  - Dùng `crypto.randomUUID()` (ưu tiên) hoặc `uuid@^13.0.0`.
- Bỏ `react-leaflet`, `react-leaflet-google-layer` (không dùng trong source hiện tại).
- Bỏ `slick-carousel` (không có import CSS/JS trong source hiện tại).
- Bỏ `next-images` (không cần với Next hiện tại).
- Bỏ `optimize-css-assets-webpack-plugin`, `terser-webpack-plugin` (Next đã tự tối ưu).
- Bỏ `dotenv` ở runtime app (Next đã hỗ trợ env qua `.env*`).

### 2.2 Package có breaking changes cần migration plan
- `react-intl`: `6.x` -> `10.x` (kiểm tra API message formatting).
- `tailwindcss`: `3.3.1` -> `4.2.2` (nếu chọn latest ngay).
- `typescript`: `5.9.3` -> `6.0.2`.
- `eslint`: `9.x` -> `10.x` (kiểm tra plugin compatibility trong CI).

Khuyến nghị thực tế:
- Chia thành 2 PR:
  1. Breaking packages liên quan UI/i18n.
  2. Tailwind 4 + toolchain (nếu cần).

## Phase 3 - Chuyển đổi sang App Router hoàn toàn (P1)
Mục tiêu: bỏ `src/pages`, thống nhất vào `src/app`.

Checklist:
- Tạo route chính:
  - `src/app/[locale]/(landing)/[[...slug]]/page.tsx`
  - `src/app/[locale]/not-found.tsx`
- Chuyển logic `getServerSideProps` sang server component + helper fetch server-side.
- Chuyển SEO:
  - bỏ `next/head` trong page.
  - dùng `generateMetadata`.
- Chuyển `_app.tsx` thành `src/app/providers.tsx`.
- Chuyển `_document.tsx` qua metadata + `app/layout.tsx`.
- Bỏ duplicate route logic (`index.tsx` và `[...slug]`).
- Bỏ config `i18n` khỏi `next.config` (App Router path locale sẽ xử lý bằng segment + middleware).

Exit criteria:
- Không còn `src/pages` cho routing chính.
- Build không còn warning i18n unsupported.

## Phase 4 - Tối ưu cấu trúc và DX (P2)
Mục tiêu: dễ code hơn, dễ maintain hơn.

Checklist:
- Di chuyển code trong `public/assets/*.ts(x)` sang `src/assets/*`.
- Chuẩn hóa import alias, xóa alias không dùng (`@components/*`, `@routers/*`, ... nếu không tồn tại).
- Gộp config format/lint:
  - chỉ giữ 1 file Prettier (`.prettierrc.json`).
  - bỏ file duplicate `prettierrc.json`.
- Bật `reactStrictMode: true`.
- Bỏ `--webpack` khỏi scripts, ưu tiên Turbopack.
- Thêm script chất lượng:
  - `check`: lint + typecheck + build.

## Phase 5 - PWA và hiệu năng (P2)
Mục tiêu: giữ PWA ổn định trong bối cảnh Next mới.

Lựa chọn đề xuất:
- Nếu tiếp tục PWA: thay `next-pwa` bằng `@ducanh2912/next-pwa@^10.2.9` hoặc `@serwist/next@^9.5.7`.
- Nếu không cần PWA bắt buộc: tạm bỏ SW để giảm độ phức tạp, tập trung app/router migration trước.

Checklist:
- Xác định chiến lược cache API/static asset rõ ràng.
- Đo lại Core Web Vitals sau migration.

## 6) Bảng dependency mục tiêu (tổng hợp)

## 6.1 Dependencies
| Package | Hiện tại | Mục tiêu | Hành động |
|---|---:|---:|---|
| next | ^16.1.1 | ^16.2.3 | Upgrade |
| react | ^19.2.3 | ^19.2.5 | Upgrade |
| react-dom | ^19.2.3 | ^19.2.5 | Upgrade |
| antd | ^6.1.1 | ^6.3.5 | Upgrade |
| @ant-design/icons | ^6.1.0 | ^6.1.1 | Upgrade |
| axios | ^1.13.2 | ^1.15.0 | Upgrade |
| dayjs | ^1.11.7 | ^1.11.20 | Upgrade |
| lodash | ^4.17.21 | ^4.18.1 | Upgrade |
| react-google-recaptcha-v3 | ^1.10.1 | ^1.11.0 | Upgrade |
| react-slick | ^0.29.0 | ^0.31.0 | Upgrade |
| sass | ^1.97.1 | ^1.99.0 | Upgrade |
| react-intl | ^6.4.1 | ^10.1.1 | Breaking upgrade |
| react-leaflet | ^4.2.1 | remove | Loại bỏ (không dùng) |
| react-leaflet-google-layer | ^2.2.0 | remove | Loại bỏ (không dùng) |
| next-pwa | ^5.6.0 | replace | Thay bằng giải pháp PWA mới |
| nextjs-progressbar | ^0.0.16 | remove | Thay bằng `next-nprogress-bar`/`loading.tsx` |
| uuidv4 | ^6.2.13 | remove | Dùng `crypto.randomUUID()`/`uuid` |
| @reduxjs/toolkit | ^2.11.2 | ^2.11.2 | Giữ nguyên |
| react-redux | ^9.2.0 | ^9.2.0 | Giữ nguyên |
| redux-logger | ^3.0.6 | ^3.0.6 | Giữ nguyên |
| redux-persist | ^6.0.0 | ^6.0.0 | Giữ nguyên |
| redux-persist-transform-filter | ^0.0.22 | ^0.0.22 | Giữ nguyên |
| leaflet | 1.9.4 | remove* | Loại bỏ sau khi gỡ import CSS/SCSS liên quan |
| react-feather | ^2.0.10 | ^2.0.10 | Giữ nguyên |
| slick-carousel | ^1.8.1 | remove | Loại bỏ (không dùng) |

## 6.2 DevDependencies
| Package | Hiện tại | Mục tiêu | Hành động |
|---|---:|---:|---|
| eslint-config-next | ^16.1.0 | ^16.2.3 | Upgrade |
| eslint | ^9.39.1 | ^10.2.0 | Breaking upgrade |
| typescript | ^5.9.3 | ^6.0.2 | Breaking upgrade |
| prettier | ^3.3.3 | ^3.8.1 | Upgrade |
| postcss | 8.4.22 | ^8.5.9 | Upgrade |
| autoprefixer | 10.4.14 | ^10.4.27 | Upgrade |
| tailwindcss | 3.3.1 | 4.2.2 | Breaking upgrade |
| @tailwindcss/typography | ^0.5.9 | remove | Loại bỏ (không cấu hình trong tailwind.config.js) |
| @trivago/prettier-plugin-sort-imports | ^4.3.0 | ^6.0.2 | Upgrade |
| @types/file-saver | ^2.0.7 | remove | Loại bỏ (không dùng) |
| @types/node | 18.15.11 | ^22.x (khuyến nghị) | Upgrade theo Node runtime |
| @types/react | ^19.2.7 | ^19.2.14 | Upgrade |
| @types/lodash | ^4.14.194 | ^4.17.24 | Upgrade |
| @types/leaflet | ^1.7.9 | remove* | Loại bỏ sau khi gỡ `leaflet` |
| @types/react-slick | ^0.23.10 | ^0.23.13 | Upgrade |
| @types/redux-logger | ^3.0.9 | ^3.0.13 | Upgrade |
| eslint-plugin-format | ^1.0.2 | remove | Loại bỏ (không cấu hình trong ESLint) |
| eslint-plugin-jsx-a11y | ^6.10.2 | remove | Loại bỏ (không cấu hình trong ESLint) |
| eslint-plugin-playwright | ^2.4.0 | remove | Loại bỏ (không cấu hình trong ESLint) |
| eslint-plugin-react-hooks | ^7.0.1 | remove | Loại bỏ (không cấu hình trong ESLint) |
| eslint-plugin-react-refresh | ^0.4.24 | remove | Loại bỏ (không cấu hình trong ESLint) |
| eslint-plugin-storybook | ^10.1.4 | remove | Loại bỏ (không cấu hình trong ESLint) |
| eslint-plugin-tailwindcss | ^4.0.0-beta.0 | remove | Loại bỏ (không cấu hình trong ESLint) |
| next-images | ^1.8.5 | remove | Loại bỏ |
| optimize-css-assets-webpack-plugin | ^6.0.1 | remove | Loại bỏ |
| terser-webpack-plugin | ^5.3.16 | remove | Loại bỏ |
| dotenv | ^16.0.3 | remove | Loại bỏ (runtime) |
| workbox-core | ^7.1.0 | ^7.4.0 | Upgrade |
| workbox-expiration | ^7.0.0 | ^7.4.0 | Upgrade |
| workbox-precaching | ^7.0.0 | ^7.4.0 | Upgrade |
| workbox-range-requests | ^7.0.0 | remove | Loại bỏ (không import trong service-worker.ts) |
| workbox-routing | ^7.1.0 | ^7.4.0 | Upgrade |
| workbox-strategies | ^7.1.0 | ^7.4.0 | Upgrade |

## 7) Thứ tự triển khai đề xuất (PR plan)
1. PR-01: Baseline fix + scripts + tsconfig + build xanh.
2. PR-02: Safe dependency upgrades.
3. PR-03: Breaking deps (intl/map/tailwind/typescript/eslint).
4. PR-04: App Router migration và i18n theo locale segment.
5. PR-05: PWA strategy + performance tuning.
6. PR-06: Refactor cấu trúc source + clean dead code.

## 8) Rủi ro chính và giải pháp
- Risk: Breaking do `react-intl` 10.x.
  - Giải pháp: migration theo module, snapshot text/format test.
- Risk: Tailwind 4 migration ảnh hưởng style.
  - Giải pháp: chạy visual regression cho landing sections.
- Risk: PWA plugin cũ không ổn định trên Next mới.
  - Giải pháp: thay plugin mới, test offline/cache trên staging.
- Risk: Chuyển Pages -> App Router làm sai SEO.
  - Giải pháp: đối chiếu metadata trước/sau, kiểm tra canonical/robots/OG.

## 9) Definition of Done
- Build, lint, typecheck pass trên CI.
- Không còn cảnh báo i18n unsupported (App Router).
- Không còn package legacy đã xác định cần remove.
- Không còn logic duplicate route `index` và `[...slug]`.
- Web vitals không giảm so với baseline (LCP/CLS/INP).

---

Nếu cần, bước tiếp theo là tạo ngay PR-01 (baseline fix) theo đúng kế hoạch trên.

## 10) Kế hoạch nâng cấp cơ chế BE-driven UI (Core + Modules + Render)

Mục tiêu phần này: chuẩn hóa luồng dữ liệu từ BE sang UI, giảm lỗi runtime khi BE đổi schema, và giúp việc thêm block mới từ CMS nhanh hơn.

## Phase A - Ổn định nền tảng dữ liệu (P0)
Checklist:
- Sửa toàn bộ import hỏng trong `modules/authentication` để không chặn `typecheck`.
- Thống nhất contract trả về từ `strapiHttp.execute` (không thay đổi shape theo `isInternalApi`).
- Tạo kiểu dữ liệu chuẩn cho `Page`, `Block`, `Layout` thay cho `any` ở `pages` và `render`.
- Chuyển các `Entity` hiện tại từ `Object.assign` sang mapper có validate dữ liệu đầu vào.

Kết quả mong đợi:
- Build + typecheck pass ổn định.
- Không còn nhánh xử lý shape response đặc biệt theo từng repository.

## Phase B - Chuẩn hóa module Repository/Presenter/Entity (P1)
Checklist:
- Tạo chuẩn `Repository -> Mapper -> Presenter` thống nhất cho tất cả module (`views`, `header`, `footer`, `cookie`, `customers`).
- Mỗi repository trả về DTO rõ ràng, presenter chỉ giữ logic business (không trộn convert response transport).
- Loại bỏ sai lệch mapping entity (ví dụ module `customers` đang dùng nhầm `HeaderEntity`).
- Thêm kiểu lỗi chuẩn (`AppError`) cho HTTP layer và propagate thống nhất lên UI.

Kết quả mong đợi:
- Cùng một pattern ở mọi module.
- Dữ liệu BE vào UI có type guard rõ ràng.

## Phase C - Nâng cấp Render Engine cho block động (P1)
Checklist:
- Tách registry block thành dạng map theo `componentKey` để lookup O(1), không dùng `find` tuyến tính.
- Thêm `UnknownBlock` fallback component khi BE gửi block chưa có renderer.
- Log cảnh báo có cấu trúc (block key, page slug, locale) khi không tìm thấy manifest.
- Tách registry desktop/mobile rõ ràng theo từng nhóm block, tránh dùng chung danh sách khi implementation khác nhau.
- Bổ sung cơ chế version cho block (`blockKey@v1`) để hỗ trợ migration schema an toàn.

Kết quả mong đợi:
- Không còn hiện tượng “mất block im lặng”.
- Thêm block mới chỉ cần đăng ký manifest + component, không sửa logic lõi.

## Phase D - Tối ưu truy vấn dữ liệu từ BE (P1/P2)
Checklist:
- Thay `populate: 'deep'` bằng populate có chọn lọc theo từng block/layout.
- Tách query cho `layout` (header/footer/locales) và `page blocks` để cache hợp lý.
- Chuẩn hóa key cache theo `slug + locale`.
- Xây helper query builder để tránh hardcode chuỗi populate lặp lại.

Kết quả mong đợi:
- Giảm payload response.
- Dễ kiểm soát khi schema Strapi mở rộng.

## Phase E - Quan sát và an toàn vận hành (P2)
Checklist:
- Thêm telemetry cho render pipeline:
  - số block render thành công.
  - số block fallback `UnknownBlock`.
  - thời gian resolve dữ liệu theo slug.
- Thêm test:
  - unit test cho mapper entity.
  - contract test cho repository (mock response Strapi).
  - snapshot test cho render theo block data mẫu.
- Định nghĩa rõ quy trình rollout block mới từ BE (feature flag hoặc schema version).

Kết quả mong đợi:
- Có số liệu theo dõi chất lượng cơ chế BE-driven UI.
- Giảm regressions khi nâng cấp schema hoặc thêm block mới.

## Danh sách việc cần làm ngay (đề xuất triển khai tuần tự)
1. Fix import lỗi và chuẩn hóa `strapiHttp` response contract.
2. Tạo type `Block` + `PageViewDTO` + mapper cho module `views`.
3. Cài `UnknownBlock` + log cảnh báo trong `RenderPageDesktop`/`RenderPageMobile`.
4. Chuyển `componentsDesktop/componentsMobile` sang map registry.
5. Sửa `customersRepository` dùng đúng `CustomersEntity`.
6. Giảm `populate: 'deep'` cho `views/header/footer/cookie` theo danh sách field thực dùng.
7. Bổ sung test tối thiểu cho mapper và render fallback.

## Definition of Done cho phần BE-driven UI
- Không còn import hỏng trong `core/modules/render`.
- Không còn `any` ở các điểm giao tiếp chính giữa BE data và renderer.
- Không còn `return null` khi thiếu renderer, thay bằng `UnknownBlock` có log.
- Repository trả dữ liệu typed, presenter không xử lý transport shape đặc biệt.
- Query Strapi không dùng `populate: 'deep'` tràn lan ở các route chính.
- Có test và telemetry cơ bản cho render pipeline.

## 11) Kế hoạch loại bỏ package không dùng

Nguyên tắc:
- Chỉ loại bỏ các package không có import/require trong source code, config và script hiện tại.
- Các package build-time cốt lõi (ví dụ `react-dom`, `postcss`, `autoprefixer`, `sass`, `typescript`, `eslint`) không loại bỏ dù ít import trực tiếp.

### 11.1 Có thể loại bỏ ngay (đã xác nhận không dùng)

Dependencies:
- `react-leaflet`
- `react-leaflet-google-layer`
- `slick-carousel`

DevDependencies:
- `@tailwindcss/typography`
- `@types/file-saver`
- `dotenv`
- `eslint-plugin-format`
- `eslint-plugin-jsx-a11y`
- `eslint-plugin-playwright`
- `eslint-plugin-react-hooks`
- `eslint-plugin-react-refresh`
- `eslint-plugin-storybook`
- `eslint-plugin-tailwindcss`
- `next-images`
- `optimize-css-assets-webpack-plugin`
- `terser-webpack-plugin`
- `workbox-range-requests`

### 11.2 Có thể loại bỏ sau khi dọn code liên quan
- `leaflet`
- `@types/leaflet`

Điều kiện:
- Gỡ import `leaflet` CSS trong `_app.tsx`.
- Xóa style override liên quan leaflet trong `src/styles/body.scss`.

### 11.3 Cách triển khai trong roadmap
1. Tạo PR riêng `chore/dependency-cleanup`.
2. Gỡ nhóm package “loại bỏ ngay”.
3. Chạy `lint`, `typecheck`, `build`.
4. Nếu ổn định, tiếp tục gỡ nhóm `leaflet` ở bước sau.
5. Cập nhật lại lockfile và tài liệu setup.

## 12) Kế hoạch triển khai từng bước (Runbook thực thi)

Mục tiêu phần này: bạn có thể triển khai tuần tự theo từng bước, mỗi bước đều có đầu ra rõ ràng và có thể dừng lại an toàn.

### Bước 0 - Chuẩn bị nhánh và baseline
Mục tiêu:
- Tạo điểm xuất phát sạch để dễ so sánh trước/sau.

Việc cần làm:
- Tạo branch mới từ nhánh đang làm việc.
- Chụp trạng thái hiện tại: build lỗi gì, typecheck lỗi gì, lint lỗi gì.

Lệnh gợi ý:
```bash
git checkout -b chore/upgrade-nextjs-step-by-step
yarn -v
node -v
yarn typecheck
yarn lint
yarn build
```

Tiêu chí hoàn thành:
- Có log baseline của 3 lệnh `typecheck`, `lint`, `build` để đối chiếu.

### Bước 1 - Sửa lỗi chặn nâng cấp (blocking fixes)
Mục tiêu:
- Loại bỏ các lỗi chắc chắn chặn build/typecheck trước khi nâng package.

Việc cần làm:
- Sửa import hỏng trong `modules/authentication`.
- Sửa asset 404 ở trang `404`.
- Sửa `tsconfig` để `typecheck` chạy được.
- Chuẩn hóa script trong `package.json`:
  - `lint` dùng `eslint .`
  - thêm `typecheck`
  - bỏ `export` nếu không dùng static export.

Tiêu chí hoàn thành:
- `yarn typecheck` chạy được (dù có thể còn warning hoặc lỗi business).
- `yarn build` không còn fail vì lỗi file thiếu hoặc config sai rõ ràng.

### Bước 2 - Dọn package không dùng (round 1)
Mục tiêu:
- Giảm nhiễu dependency trước khi nâng cấp version.

Việc cần làm:
- Gỡ nhóm package “loại bỏ ngay” ở mục 11.1.
- Cập nhật lockfile.

Lệnh gợi ý:
```bash
yarn remove react-leaflet react-leaflet-google-layer slick-carousel
yarn remove @tailwindcss/typography @types/file-saver dotenv
yarn remove eslint-plugin-format eslint-plugin-jsx-a11y eslint-plugin-playwright
yarn remove eslint-plugin-react-hooks eslint-plugin-react-refresh eslint-plugin-storybook eslint-plugin-tailwindcss
yarn remove next-images optimize-css-assets-webpack-plugin terser-webpack-plugin workbox-range-requests
```

Tiêu chí hoàn thành:
- `yarn install` thành công.
- `yarn typecheck`, `yarn lint`, `yarn build` không phát sinh lỗi mới do thiếu package vừa gỡ.

### Bước 3 - Nâng nhóm package an toàn (safe upgrades)
Mục tiêu:
- Nâng các gói ít rủi ro để giảm chênh lệch phiên bản.

Việc cần làm:
- Nâng theo danh sách Phase 1.
- Không trộn nâng package breaking ở bước này.

Tiêu chí hoàn thành:
- 3 lệnh `typecheck/lint/build` xanh sau khi nâng nhóm an toàn.

### Bước 4 - Chuẩn hóa HTTP layer và contract dữ liệu từ BE
Mục tiêu:
- Thống nhất shape dữ liệu trả về, giảm `any`.

Việc cần làm:
- Refactor `strapiHttp.execute` trả về 1 contract nhất quán.
- Bỏ nhánh xử lý đặc biệt `isInternalApi` nếu có thể.
- Tạo kiểu DTO cho `views`, `header`, `footer`, `cookie`.

Tiêu chí hoàn thành:
- Repository các module chính trả về kiểu dữ liệu rõ ràng.
- Không cần xử lý nhiều nhánh shape trong presenter/page.

### Bước 5 - Refactor modules theo pattern cố định
Mục tiêu:
- Mọi module dùng chung cấu trúc `Repository -> Mapper -> Presenter`.

Việc cần làm:
- Sửa mapping sai (ví dụ `customersRepository` dùng đúng entity của customers).
- Chuyển các `Entity` từ `Object.assign` sang mapper có kiểm tra dữ liệu đầu vào.
- Thêm kiểu lỗi `AppError` cho luồng API.

Tiêu chí hoàn thành:
- Không còn entity “rỗng” chỉ làm pass-through.
- Có mapper/transform rõ ràng cho dữ liệu BE.

### Bước 6 - Nâng cấp render engine cho BE-driven UI
Mục tiêu:
- Tránh mất block im lặng khi BE trả về component chưa đăng ký.

Việc cần làm:
- Đổi registry từ array + `find` sang object map.
- Thêm `UnknownBlock` fallback.
- Log có cấu trúc khi thiếu renderer (`blockKey`, `slug`, `locale`).
- Tách registry desktop/mobile rõ ràng.

Tiêu chí hoàn thành:
- Không còn `return null` im lặng khi thiếu manifest.
- Có thể theo dõi block chưa hỗ trợ qua log.

### Bước 7 - Giảm phụ thuộc `populate: 'deep'`
Mục tiêu:
- Giảm payload và giảm coupling vào schema BE.

Việc cần làm:
- Chuyển query `populate: 'deep'` sang populate chọn lọc theo block/layout.
- Tách query layout và query page blocks.

Tiêu chí hoàn thành:
- Payload response giảm rõ rệt.
- Query ổn định hơn khi schema mở rộng.

### Bước 8 - Nâng nhóm package breaking
Mục tiêu:
- Hoàn tất nâng nền tảng lên mặt bằng mới.

Việc cần làm:
- Nâng `react-intl`, `tailwindcss`, `typescript`, `eslint` theo kế hoạch.
- Xử lý tương thích plugin lint/format.

Tiêu chí hoàn thành:
- Build/lint/typecheck xanh với version mới.
- Không còn warning lớn liên quan toolchain.

### Bước 9 - Chuyển đổi hoàn toàn sang App Router
Mục tiêu:
- Thống nhất kiến trúc routing.

Việc cần làm:
- Chuyển route động landing sang `src/app/[locale]/(landing)/[[...slug]]/page.tsx`.
- Chuyển `_app`, `_document` sang `app/layout`, `providers`.
- Chuyển SEO từ `next/head` sang metadata API.

Tiêu chí hoàn thành:
- Không còn routing chính trong `src/pages`.
- Không còn cảnh báo `i18n unsupported in App Router`.

### Bước 10 - Dọn package không dùng (round 2)
Mục tiêu:
- Gỡ nốt package còn lại phụ thuộc code legacy.

Việc cần làm:
- Gỡ `leaflet` và `@types/leaflet` sau khi xóa import/style liên quan.

Tiêu chí hoàn thành:
- Không còn import `leaflet` trong codebase.
- Build xanh sau khi gỡ.

### Bước 11 - PWA migration
Mục tiêu:
- Ổn định chiến lược offline/cache trên Next mới.

Việc cần làm:
- Chọn `@ducanh2912/next-pwa` hoặc `@serwist/next`.
- Refactor service worker theo plugin mới.
- Kiểm tra cache strategy cho asset và API.

Tiêu chí hoàn thành:
- PWA chạy ổn định ở môi trường staging.
- Không có lỗi SW đăng ký/cập nhật.

### Bước 12 - Đóng gói release
Mục tiêu:
- Chốt chất lượng trước khi merge/deploy.

Việc cần làm:
- Chạy full check: `lint`, `typecheck`, `build`.
- Chạy kiểm thử regression cho landing blocks chính.
- Cập nhật tài liệu setup/deploy.

Tiêu chí hoàn thành:
- Merge được với độ tin cậy cao.
- Team khác có thể pull về chạy ngay theo tài liệu mới.

### Bước 13 - Tạo file tài liệu cấu trúc template cho AI (sau nâng cấp)
Mục tiêu:
- Tạo tài liệu chuẩn để AI đọc codebase nhanh và đúng ngữ cảnh sau khi toàn bộ nâng cấp đã hoàn tất.

Việc cần làm:
- Tạo file `AI_TEMPLATE_STRUCTURE.md` ở root (cùng cấp `package.json`).
- Ghi rõ các phần bắt buộc:
  - Tổng quan kiến trúc (`pages/app`, `core`, `modules`, `render`, `shared`).
  - Sơ đồ luồng dữ liệu BE -> FE (Repository -> Presenter -> Render block).
  - Danh sách block UI và manifest mapping (`__component` -> component).
  - Danh sách route chính và chiến lược i18n.
  - Quy ước code (alias import, cách thêm module mới, cách thêm block mới).
  - Lệnh chuẩn để chạy dự án (`dev`, `build`, `lint`, `typecheck`).
  - Danh sách file “điểm vào” cần đọc trước khi sửa code.
- Thêm mục “Cập nhật tài liệu” để yêu cầu update file này khi thay đổi cấu trúc lớn.

Lệnh gợi ý:
```bash
touch AI_TEMPLATE_STRUCTURE.md
```

Tiêu chí hoàn thành:
- File `AI_TEMPLATE_STRUCTURE.md` tồn tại và đủ các mục trên.
- Khi đưa file này cho AI mới, AI có thể mô tả đúng luồng dữ liệu và cấu trúc chính của dự án.
