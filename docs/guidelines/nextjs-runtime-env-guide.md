# Runtime env cho biến client (`window.__ENV__`) — không cần build lại khi đổi giá trị

> File này mô tả cơ chế đã triển khai để đổi giá trị các biến `NEXT_PUBLIC_*` **sau khi build**,
> không cần build lại image — dùng cho các biến CLIENT thật sự cần đọc (reCAPTCHA site key,
> telemetry endpoint/toggle, app name, login page). Các biến server-only (`STRAPI_URL`, `SITE_URL`,
> `API_BASE_URL`, secret...) **không** nằm trong cơ chế này — đọc thẳng `process.env` lúc runtime
> như bình thường, không cần giải pháp gì thêm vì Node đọc `process.env` mỗi lần container khởi
> động, không bị Next inline lúc build.

## 1. Vấn đề gốc

Next.js inline **tất cả** biến `NEXT_PUBLIC_*` vào bundle client ngay lúc `next build` (thay thế
bằng giá trị literal trong code, giống `#define` của C). Hệ quả: đổi 1 giá trị (ví dụ đổi
reCAPTCHA site key giữa các môi trường, hoặc bật/tắt telemetry) bắt buộc phải build lại + deploy
lại toàn bộ image — không "build once, run anywhere" được như các image Docker thông thường.

## 2. Phương án đã loại bỏ — và lý do

**`connection()` trong root layout** (ép route thành dynamic, đọc `process.env` mỗi request) —
**KHÔNG dùng**, vì `connection()` (hoặc bất kỳ API nào kéo request vào dynamic rendering:
`cookies()`, `headers()`, `searchParams` không cẩn thận...) đặt trong root layout sẽ ép **toàn bộ
site** thành dynamic — phá ISR/Full Route Cache (Redis) đang là cơ chế cache chính của dự án (xem
[strapi-cache-fortedigital-plan.md](strapi-cache-fortedigital-plan.md)). Đánh đổi không đáng: chỉ để
đổi được vài biến client mà mất toàn bộ lợi ích cache.

**Route Handler sống** (`app/api/env/route.ts` trả JSON, fetch lúc client mount) — cũng loại, vì:
- Tốn 1 round-trip network mỗi lần load trang (dù có thể cache), chậm hơn thuần load `<script>` gắn
  liền HTML.
- Có nguy cơ FOUC/race nếu component cần giá trị này render trước khi fetch xong (ví dụ reCAPTCHA
  site key dùng ngay lúc mount).

## 3. Phương án đã chọn — file tĩnh kiểu Vite+nginx (`generate-env.sh`)

Một script Node thuần chạy **đúng 1 lần lúc container khởi động** (không phải mỗi request), ghi đè
`public/env.js` — 1 file JS tĩnh chứa `window.__ENV__ = {...}`. Next phục vụ file này như static
asset bình thường (không qua route handler, không qua React render) → **HTML vẫn tĩnh 100%, ISR/
`generateStaticParams`/Redis cache không bị đụng tới**. Thiếu biến hoặc file rỗng thì tự rơi về giá
trị build-time đã inline sẵn (`process.env.NEXT_PUBLIC_*` lúc build) — không bao giờ lỗi.

```
Request → GET /env.js → Next serve static file (không qua React/route handler)
                              ↓
                    window.__ENV__ = { RECAPTCHA_KEY: "...", ... }
                              ↓
          CONFIG (src/config/index.ts) đọc getRuntimeEnv(key) trước, process.env.NEXT_PUBLIC_*
          sau — chỉ tính 1 LẦN lúc module load (server: window luôn undefined; client: script đã
          chạy trước nhờ beforeInteractive)
```

## 4. Các file liên quan

| File | Vai trò |
|---|---|
| `scripts/generate-runtime-env.cjs` | Đọc `ALLOWLIST`, đọc `process.env` sống của container, ghi `public/env.js`. JS thuần (`fs`/`path` only) — image production đã gỡ `npm/yarn/npx`, chỉ còn `node`. |
| `public/env.js` | File tĩnh, **commit sẵn bản rỗng thật** (`window.__ENV__={};`) — không `.gitignore`. Đảm bảo file luôn tồn tại ở mọi môi trường (dev, `yarn start` tay, Docker), tránh rơi vào catch-all route (xem mục 6). |
| `Dockerfile` (dòng 27, 33-35) | `COPY` script vào image; `CMD` chạy `node scripts/generate-runtime-env.cjs && pm2-runtime ecosystem.config.cjs` — script chạy ở PID 1, **trước** khi `pm2-runtime` fork nhiều worker (tránh N worker cùng ghi 1 file). |
| `src/app/[locale]/layout.tsx` (dòng 121) | `<Script src="/env.js" strategy="beforeInteractive" />` — đảm bảo file được tải và chạy **trước mọi module Next khác**, kể cả `src/config/index.ts` phía client. |
| `src/config/index.ts` (`getRuntimeEnv`, dòng 5-6) | Helper đọc `window.__ENV__?.[key]`, `undefined` nếu không có `window` (server) hoặc thiếu key. Dùng ngay trong object literal `CONFIG`, không qua module/hàm trung gian nào khác. |
| `next.config.js` (dòng 108-119) | Header riêng cho `/env.js`: `Cache-Control: no-store` — override rule chung `/(.*)`  (đặt **sau** trong mảng, key trùng thì entry sau thắng) để container mới thấy giá trị mới ngay, không đợi CDN/browser cache hết hạn. |
| `service-worker.ts` (dòng 88) | `registerRoute(({url}) => url.pathname === '/env.js', new NetworkOnly(), 'GET')` — đặt **trước** rule chung `destination === 'script'` (dòng 125, `StaleWhileRevalidate`) vì Workbox khớp theo thứ tự đăng ký; thiếu rule riêng thì PWA sẽ cache `env.js` tới 7 ngày. Chỉ chặn request thường đi qua fetch handler — **không** chặn được việc file bị đưa vào precache manifest lúc build (xem dòng `publicExcludes` bên dưới). |
| `next.config.js` (`publicExcludes`, trong `withPWA(...)`) | `next-pwa` tự quét toàn bộ `public/**` để đưa vào **precache manifest** (`workbox-precache-v2`, `CacheFirst` theo hash `__WB_REVISION__` cố định lúc build) — phải thêm `'!env.js'` vào mảng này để loại trừ, nếu không thì dù có rule `NetworkOnly` ở service-worker vẫn bị precache đè lên (xem mục 6, bug đã gặp). |
| `src/config/index.test.ts` | Test `getRuntimeEnv` (4 case, `vi.stubGlobal('window', ...)`). |

## 5. Allowlist hiện tại (`scripts/generate-runtime-env.cjs`)

Chỉ đúng các key đã xác nhận CLIENT đọc — không có key nào chỉ-server đọc lọt vào đây (rò rỉ secret
ra `public/env.js` là file public, ai cũng `curl` xem được):

| `envVar` (build-time, giữ nguyên tên `NEXT_PUBLIC_*`) | `key` trong `window.__ENV__` | Dùng ở |
|---|---|---|
| `NEXT_PUBLIC_RECAPTCHA_KEY` | `RECAPTCHA_KEY` | `CONFIG.SITE_KEY` |
| `NEXT_PUBLIC_TELEMETRY_ENABLED` | `TELEMETRY_ENABLED` | `CONFIG.TELEMETRY_ENABLED` |
| `NEXT_PUBLIC_TELEMETRY_ENDPOINT` | `TELEMETRY_ENDPOINT` | `CONFIG.TELEMETRY_ENDPOINT` |
| `NEXT_PUBLIC_APP_NAME` | `APP_NAME` | `CONFIG.APP_NAME` |
| `NEXT_PUBLIC_LOGIN_PAGE` | `LOGIN_PAGE` | `CONFIG.LOGIN_PAGE` |

`NEXT_PUBLIC_TELEMETRY_RELEASE` **cố ý không** đưa vào allowlist — biến này gắn với commit SHA lúc
build (release tracking), đổi runtime không có ý nghĩa, phải build-time.

### Thêm 1 biến mới vào cơ chế này

1. Thêm cặp `{ envVar: 'NEXT_PUBLIC_X', key: 'X' }` vào `ALLOWLIST` trong
   `scripts/generate-runtime-env.cjs`.
2. Thêm dòng `X: getRuntimeEnv('X') || process.env.NEXT_PUBLIC_X || '<fallback>'` vào `CONFIG` trong
   `src/config/index.ts` — **giữ đúng thứ tự ưu tiên**: runtime trước, build-time env sau, hardcode
   fallback cuối cùng.
3. Không cần sửa `Dockerfile`/`layout.tsx`/`next.config.js`/`service-worker.ts` — các file này đã
   generic theo cơ chế, không hardcode tên biến.

## 6. Lưu ý / hạn chế đã biết

- **`public/env.js` phải luôn là file thật, không `.gitignore`.** Từng thử `.gitignore` file này rồi
  chỉ sinh lúc container khởi động — gặp bug thật: khi chạy `yarn start` tay (không qua Docker, ví
  dụ dev tự build local để test) thì file không tồn tại, request `GET /env.js` không khớp static
  file nào, rơi vào catch-all `[locale]/[[...slug]]` (đọc nhầm `locale="env.js"`), gọi
  `notFound()` bên trong nhưng **vẫn bị cache lại thành 1 "trang" hoàn chỉnh trong Redis** (key
  `/env.js`) — vì `notFound()` là 1 lần render hoàn tất bình thường dưới góc nhìn ISR, không phải
  lỗi ném ra. Đã fix bằng cách commit sẵn 1 bản rỗng thật, bỏ khỏi `.gitignore`, xoá `.dockerignore`
  (không còn lý do chặn file này vào image — ngược lại giờ MUỐN nó có mặt để Docker ghi đè lúc
  boot). Test case chặn tái phát: xem
  [strapi-cache-fortedigital-rollout-5days.md](../plans/strapi-cache-fortedigital-rollout-5days.md)
  case C2/C3.
- **Không dùng regex literal chứa ký tự U+2028/U+2029 trực tiếp trong `.cjs`.** Hàm
  `escapeForInlineScript` cần escape 2 ký tự này (line/paragraph separator theo spec JS — một số
  JS engine hiểu nhầm là xuống dòng khi nhúng thẳng vào `<script>`), nhưng gõ thẳng ký tự Unicode đó
  vào giữa dấu `/regex/` trong source làm hỏng cú pháp ngay tại chỗ gõ (`SyntaxError: Invalid
  regular expression`) — vì chúng CŨNG là line-terminator theo spec, kể cả nằm trong literal. Fix:
  dùng `String.fromCharCode(0x2028)`/`(0x2029)` + `.split().join()` thay vì `.replace(/.../g)`.
- **`beforeInteractive` là bắt buộc, không phải tối ưu.** Nếu đổi sang `afterInteractive` hoặc
  `lazyOnload`, `CONFIG` (module-level, tính 1 lần lúc import) có thể đã chạy xong với
  `window.__ENV__` chưa tồn tại → rơi về giá trị build-time vĩnh viễn cho tới lần reload sau, dù
  file `env.js` đã tải xong sau đó. Không có cơ chế tự re-tính lại `CONFIG` sau khi script tải
  xong.
- **`CACHE-CONTROL: no-store` cho `/env.js` là cố ý, không phải quên tối ưu.** Vì đã bỏ chi phí "mỗi
  request chạm Node" (giờ chỉ là static file), không còn lý do đánh đổi độ trễ lấy hiệu năng —
  container mới (redeploy) phải thấy giá trị mới ngay, không đợi `stale-while-revalidate` của rule
  chung.
- **Nhiều worker `pm2-runtime` (cluster mode, `ecosystem.config.cjs`) không tự chạy script này** —
  cố ý đặt ở `Dockerfile CMD` (PID 1, chạy 1 lần trước `pm2-runtime`), không đặt trong
  `ecosystem.config.cjs` — nếu đặt nhầm chỗ, N worker sẽ cùng ghi đè file này song song lúc fork.
- **Đây KHÔNG phải cơ chế feature-flag runtime hay A/B test.** Giá trị chỉ đổi khi **container
  khởi động lại** (đọc `process.env` sống của container tại thời điểm đó), không đổi giữa các
  request khi container đang chạy. Muốn đổi giá trị: đổi biến môi trường ở tầng orchestration
  (docker-compose/K8s) rồi restart container — không cần build lại image.
- **File `public/env.js` là public, không được thêm secret vào allowlist.** Bất kỳ ai cũng
  `curl <site>/env.js` xem được nội dung. Đã tự audit: không có key server-only nào trong
  `ALLOWLIST` hiện tại (mục 5).
- **`NEXT_PUBLIC_*` vẫn phải giữ nguyên tên/giá trị lúc build cho các key trong allowlist** — đây là
  fallback an toàn khi `window.__ENV__` thiếu key (ví dụ `public/env.js` chưa được Docker ghi đè,
  hoặc dev chạy `yarn dev`/`yarn start` tay không qua entrypoint script).
- **`env.js` bị `next-pwa` tự đưa vào precache manifest nếu không loại trừ tường minh.** Bug thật đã
  gặp: kiểm tra Network tab thấy `env.js` ghi "(ServiceWorker)" tưởng do rule `NetworkOnly`, nhưng
  vào DevTools → Application → **Cache Storage** → `workbox-precache-v2` vẫn thấy entry
  `/env.js?__WB_REVISION__=...` — tức `next-pwa` đã quét `public/**` lúc build và đưa `env.js` vào
  precache (`CacheFirst`, hash cố định theo nội dung lúc build), **độc lập** với rule
  `NetworkOnly` runtime ở `service-worker.ts`. 2 cơ chế khác tầng: `registerRoute` chặn request
  thường qua fetch handler, còn precache injects trực tiếp vào Cache Storage lúc SW install, chạy
  trước và không đi qua `registerRoute` để bị chặn. Hậu quả nếu không fix: trình duyệt có thể phục
  vụ `env.js` từ precache thay vì network, giữ nguyên giá trị lúc build cache lần đầu — phá cơ chế
  runtime dù mọi phần khác đều đúng. Fix: thêm `'!env.js'` vào `publicExcludes` trong
  `next.config.js` (mục 4). **Lưu ý khi kiểm tra**: tab Network hiện "(ServiceWorker)" cho MỌI
  request đi qua fetch handler của SW, kể cả khi strategy là `NetworkOnly` (SW vẫn "chạm" vào
  request dù chỉ forward thẳng ra network) — không phải bằng chứng đã bị cache. Phải xác nhận bằng
  Cache Storage panel, không phải Network tab.

## 7. Test case

| # | Kịch bản | Kết quả mong đợi | Pass/Fail |
|---|---|---|---|
| T1 | `yarn build`, kiểm tra output route `/[locale]/[[...slug]]` | Vẫn là route tĩnh (`●`), **không** thành dynamic (`ƒ`) — xác nhận cơ chế không phá ISR | ✅ |
| T2 | `yarn typecheck`/`yarn test` | Sạch; `src/config/index.test.ts` (4 case `getRuntimeEnv`) pass | ✅ |
| T3 | `yarn dev` hoặc `yarn build && yarn start` (không qua Docker), `curl -s http://localhost:3000/env.js` | Trả `200`, nội dung đúng bản rỗng đã commit: `window.__ENV__={};` | ✅ |
| T4 | Sau T3, mở trang bất kỳ, DevTools Console gõ `window.__ENV__` | Trả `{}` (object rỗng, không `undefined`, không lỗi) | ✅ |
| T5 | Sau T3, kiểm tra 1 giá trị client cụ thể (ví dụ site key reCAPTCHA hiển thị đúng ở trang có form) | Rơi về giá trị `NEXT_PUBLIC_*` lúc build (fallback) — không lỗi, không rỗng | ✅ |
| T6 | `docker build` image, chạy 2 container **từ cùng 1 image**, khác `NEXT_PUBLIC_TELEMETRY_ENDPOINT` lúc `docker run`/compose (không build lại) | `curl /env.js` của 2 container trả 2 giá trị **khác nhau**; `curl /vi` (HTML) của 2 container **giống hệt nhau** — chứng minh đúng "build once, run anywhere" | ✅ |
| T7 | `docker exec <container> cat /app/public/env.js` | Nội dung khớp đúng biến môi trường đã set cho container đó, không phải bản rỗng | ✅ |
| T8 | `curl -I http://localhost:3000/env.js` | Header `Cache-Control: no-store` — không phải `s-maxage=1, stale-while-revalidate=59` của rule chung | ✅ |
| T9 | Không set bất kỳ `NEXT_PUBLIC_*` nào trong allowlist khi chạy container | Container lên bình thường, client rơi về giá trị build-time/hardcode fallback, **không** lỗi console, không crash | ✅ |
| T10 | Build production thật (`next-pwa` chỉ bật ở production). DevTools → **Application → Cache Storage** (không phải tab Network — xem mục 6) → mở từng cache (`workbox-precache-v2`, `static-assets`, `next-image`, `start-url`...) | **Không** cache nào chứa entry `/env.js` (có hoặc không kèm `?__WB_REVISION__=...`) | ✅ |
| T11 | Xoá tay `public/env.js` khỏi máy dev (mô phỏng quên commit), `yarn start` tay, `redis-cli KEYS "*"` sau khi gọi `/env.js` | **Không** xuất hiện key `/env.js` trong Redis — nếu xuất hiện nghĩa là đã tái phát bug catch-all (mục 6, ý 1) | ✅ |
| T12 | Restart 1 container (không đổi biến môi trường) nhiều lần liên tiếp | `public/env.js` trong container luôn được ghi lại giống hệt lần trước — idempotent, không tích luỹ/append sai | ✅ |

Case T1, T2, T8, T10 nên chạy trong CI/trước mỗi lần merge lên `main`. Case T6, T7, T9 nên chạy lại
mỗi khi thêm biến mới vào allowlist (mục 5, bước "Thêm 1 biến mới").
