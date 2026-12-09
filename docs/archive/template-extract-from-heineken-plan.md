# Template FE v2 — Kế hoạch tách & nâng cấp

> Tài liệu kế hoạch cho team FE. Tách một **template sạch** từ project Heineken (project này giữ nguyên, đang chạy prod).
> Ngày lập: 2026-09-10 · Cập nhật: 2026-09-10 · Thời lượng dự kiến: **5–7 ngày**.
>
> **Cách dùng:** đây là **báo cáo** — team mang sang repo template, so sánh với hiện trạng rồi tự sửa. Các "Phase" là hạng mục cần chỉnh, không phải lệnh thực thi tự động.

---

## 1. Bối cảnh & mục tiêu

- Project Heineken **không cũ về stack** (Next 16 stable + React 19). Vấn đề nằm ở **pattern & kỷ luật**: error handling, test, cache strategy, chỗ lưu token, ranh giới server/client.
- **Không rebuild project Heineken.** Thay vào đó tách một **template mới** = skeleton + 1 reference mỗi loại, **fix sẵn 7 vấn đề** để project sau không kế thừa lại.
- Template **không cần** đầy đủ 41 block / 12 module như project hoàn thiện.

### 7 vấn đề template phải giải quyết sẵn

| # | Vấn đề | Xử lý trong template |
|---|---|---|
| 1 | Lỗi API làm app "crack", khó debug | Central logger + `error.tsx` + tách loại lỗi |
| 2 | Thiếu unit test | Vitest + RTL + example tests + CI gate |
| 3 | Lỗi API không về 404 đúng | `middleware` + `not-found` + tách `NotFoundError` / `UpstreamError` |
| 4 | Profile lưu localStorage | Access token in-memory, session/refresh = HttpOnly cookie |
| 5 | Cache chưa tối ưu (pages→app) | `use cache` + `cacheComponents` + `revalidateTag` qua Strapi webhook |
| 6 | Không truy cập bằng IP để test | `.env` flag tắt Turnstile + doc `--hostname 0.0.0.0` |
| 7 | SEO + use server/client chưa ổn | `<html lang>` động, hreflang, fix OG image v5, header server-render |

---

## 2. Quyết định đã chốt

| Điểm | Quyết định |
|---|---|
| Stack | **Giữ nguyên**: Next 16 stable + React 19 + RTK + antd 6 + SCSS + Tailwind 3.4 + Strapi |
| Layout | **Có header + footer** trong template |
| Auth | **Username/password** → Route Handler server-side → Strapi (`/api/auth/local`) → trả `access_token` + `refresh_token`. Access token gắn header `Authorization: Bearer` cho call user-scoped; CMS + call đặc biệt vẫn dùng **Strapi service token**. Luồng đổi theo dự án — template chỉ là 1 reference dễ thay. |
| Cache | Chuyển sang **`use cache` (Next 16, `cacheComponents: true`)** — không dùng `unstable_cache` wrapper nữa |
| PWA | **Giữ như hiện tại** (bật mặc định, workbox `service-worker.ts`) |
| Route groups | Template có **`(landing)`** + **`(auth)`** (trang đăng nhập demo) — không có `(policy)` / `(onlyHeader)` |
| Báo cáo | File `.md` này + checklist tick — team tự port sang repo template |

---

## 3. Stack chi tiết

```
next            16.2.x (stable, KHÔNG canary)
react/react-dom 19.2.x
typescript      5.9
@reduxjs/toolkit 2.11 + react-redux 9.2
antd            6.3 + @ant-design/nextjs-registry
sass            1.99   (SCSS, ưu tiên CSS Module cho style mới)
tailwindcss     3.4    (nâng từ 3.3, KHÔNG nhảy v4)
axios           1.x    (HTTP layer)
react-slick     0.31   (+ slick-carousel — GIỮ, dùng nhiều)
redux-persist   6.x    (+ redux-persist-transform-filter — GIỮ, whitelist field)
Strapi          v5 ONLY (flat response shape — không còn v4 `.data.attributes`)
Bundler         Turbopack cho CẢ dev + build
Test            Vitest + @testing-library/react + jsdom
Observability   @vercel/otel + @opentelemetry/api-logs (đã có)
PWA             @ducanh2912/next-pwa + workbox (giữ)
```

**Không đưa vào template** (project-specific): `xlsx`, `html2canvas`, `dom-to-image`, `leaflet`, `swiper`, `framer-motion`, `react-fast-marquee`, `react-otp-input`, `@vercel/otel` extras nếu không dùng. `redux-logger` chỉ bật ở dev.

**Giữ lại theo yêu cầu team:** `react-slick` + `slick-carousel` (dùng nhiều), `redux-persist-transform-filter` (whitelist field khi persist — vẫn dùng cho `settingStore` và mở rộng sau).

---

## 4. Giữ / Bỏ / Viết lại

### Copy nguyên (đã sạch, portable)

- [ ] `src/render/types/index.ts` — manifest registry (`buildManifestRegistry`, `resolveManifestByBlockKey`, `createManifestKey`)
- [ ] `src/app/[locale]/(landing)/render-blocks.tsx` — `renderChildren`, `getBlockKey` (bỏ param `device`, xem Phase 3)
- [ ] `src/render/RenderPageDesktop` + `RenderPageMobile` → **gộp làm 1** `RenderBlock`
- [ ] `src/render/components/shared/UnknownBlock`
- [ ] `src/core/repository/strapiHttp.ts` / `internalHttp.ts` / `authHttp.ts` (+ structured error log)
- [ ] `src/shared/lib/app-error.ts` (`AppError`)
- [ ] `src/modules/*/entity.ts` mappers — làm **reference pattern** (chỉ giữ `views`, `header`, `footer`, `auth`)
- [ ] `src/shared/hook/useTranslate` (`useAltaIntl`), `src/shared/lib/localePath.ts`, `strapi-query.ts`
- [ ] `src/instrumentation.ts` + `src/shared/lib/requestTracing.ts`
- [ ] `src/app/sitemap.ts` + `robots.ts` (rút gọn)
- [ ] tsconfig path aliases, eslint flat config, prettier + import-sort

### Bỏ khỏi template

- [ ] 39/41 render block — **giữ 2 mẫu**: 1 static (`BlockContent` kiểu CkEditor), 1 data-driven (`BlockService`)
- [ ] modules: `events`, `telemetry` (export), `search`, `users`, `gift`, `menu`, `settingPage`, `cookie`, `locales`
- [ ] `PersistStore` BroadcastChannel "remember-me" hack
- [ ] Presenter layer rỗng (`const XPresenter = { ...XRepository }`)
- [ ] `src/app/[locale]/(onlyHeader)`, `(policy)` route groups (project-specific) — template giữ `(landing)` + `(auth)` demo

### Viết lại

- [ ] `next.config.js` (xem Phase 1)
- [ ] `src/config/index.ts` — bỏ default trỏ `nhahangthuyta`, thêm env validation
- [ ] `src/core/store/redux.ts` — tối giản, giữ `redux-persist` + `redux-persist-transform-filter` (whitelist), persist `settingStore.language`; bỏ BroadcastChannel
- [ ] Module `auth` — luồng HttpOnly server-side (xem Phase 5)
- [ ] `src/app/**` routing skeleton + `middleware.ts` + `error.tsx` + `not-found.tsx`
- [ ] Data layer: `unstable_cache` wrapper → `use cache` + `cacheTag`
- [ ] `src/core/logger` — mới

---

## 5. Kiến trúc target — khác gì template hiện tại

| Khía cạnh | Template hiện tại | Template v2 |
|---|---|---|
| Cache | `unstable_cache` wrapper + React `cache()` 2 lớp, tags không dùng, TTL 30–60s | `use cache` + `cacheComponents: true`, `cacheTag` + `revalidateTag` qua **Strapi webhook** |
| Dynamic rendering | `cookies()` trong `[locale]/layout` → cả cây dynamic | Static shell (`use cache` ở layout + page) + **dynamic island** (`<Suspense>` bọc component đọc `cookies()`) |
| Auth storage | `token` + `refreshToken` + `user` trong localStorage (redux-persist) | Access token **in-memory**; session/refresh = **HttpOnly + Secure + SameSite=Lax cookie**; client chỉ giữ `user` tối thiểu |
| Auth login | Client gọi Strapi (OTP) trực tiếp | **Route Handler** `/api/auth/login` (username/password) → Strapi `/api/auth/local` → set cookie + trả `accessToken` (memory) |
| Error | `try { ... } catch { notFound() }` nuốt hết | Tách `NotFoundError` → `notFound()`; còn lại → `throw` → `error.tsx`; log structured trước khi throw |
| Device | `useDeviceType` client `useState` → hydrate mismatch, 2 registry | **CSS responsive**, 1 registry, bỏ quyết định layout theo JS |
| `<html lang>` | Hardcode `"en"` | `lang={locale}` từ `[locale]/layout` |
| Bundler | Turbopack dev / webpack build (khác pipeline) | Turbopack cả 2 |
| Presenter | Layer rỗng | Bỏ; module export trực tiếp từ `repository.ts` |
| Test | 2 harness `tsc + node` | Vitest + RTL + CI gate |

### Luồng auth v2 (reference — username/password)

```
[Client] form username / password
   └─> POST /api/auth/login                       (Route Handler, server-side)
          ├─ Strapi POST /api/auth/local          { identifier, password }
          ├─ Strapi trả { jwt(access), refreshToken, user }
          ├─ Set-Cookie access_token   HttpOnly, Secure, SameSite=Lax, Max-Age ~15m
          ├─ Set-Cookie refresh_token  HttpOnly, Secure, SameSite=Lax, Path=/api/auth, Max-Age 7d / 30d(remember)
          └─ return { accessToken, user: { id, name, avatar } }      ← body

[Client] authState (memory) = accessToken          ← KHÔNG localStorage
         axios request interceptor → header  Authorization: Bearer <accessToken>

[RSC / server] đọc cookie access_token trực tiếp → gọi Strapi user-scoped server-side

Refresh
  • Client 401        → POST /api/auth/refresh → Route Handler đọc refresh cookie
                       → Strapi refresh → rotate 2 cookie → trả accessToken mới → retry 1 lần
  • Hard reload       → memory trống → gọi /api/auth/refresh khi mount (nếu còn refresh cookie)
  ⚠️ RSC KHÔNG set được cookie → refresh chỉ ở Route Handler / middleware / server action

Logout: POST /api/auth/logout → clear 2 cookie (+ Strapi revoke nếu có)
"remember me" = khác Max-Age của refresh_token
```

### HTTP layer — token nào gắn vào đâu

| Client | Dùng cho | Header token | Ghi chú |
|---|---|---|---|
| `strapiHttp` | server-only: CMS (pages/header/footer) + **call đặc biệt** | `Authorization: Bearer <STRAPI_SERVICE_TOKEN>` (`process.env.TOKEN`) | Không bao giờ user token; **không import ở client** |
| `internalHttp` | client → Next Route Handler `/api/*` | *không* (cookie tự đi kèm) | Route Handler tự đọc `access_token` cookie |
| `authHttp` | call **user-scoped** | request interceptor: client → `Bearer <accessToken in memory>`; server → đọc cookie `access_token` | response interceptor: 401 → `/api/auth/refresh` → retry 1 lần |

> "Call đặc biệt vẫn dùng token Strapi" → route qua `strapiHttp` (service token), **không** phải `authHttp`.

---

## 6. Kế hoạch 10 phase

> Mỗi phase: **1 nhánh → PR nhỏ (<300 dòng nếu có thể) → test theo checklist Phần 7 → merge → phase kế**.
> Không gộp 2 phase vào 1 PR. Không "làm hết rồi test".

### Phase 0 — Scaffold sạch · ~0.5 ngày
- [ ] `create-next-app` Next 16 stable, TS, App Router, `src/`
- [ ] Copy tooling: tsconfig (path alias), eslint flat config, prettier + `@trivago/prettier-plugin-sort-imports`
- [ ] Tailwind 3.4 + postcss + autoprefixer + sass
- [ ] antd 6 + `@ant-design/nextjs-registry`
- [ ] `package.json` scripts: `dev`/`build`/`start`/`lint`/`typecheck`/`test`/`check` — **build dùng Turbopack** (bỏ `--webpack`)
- [ ] `.gitignore` chặn `.env*` (không chỉ `.env*.local`)
- **Done:** `yarn dev` + `yarn build` xanh, trang mẫu chạy

### Phase 1 — Config & security layer · ~0.5 ngày
- [ ] `src/config/index.ts`: bỏ default `nhahangthuyta`; **validate env lúc boot** — throw rõ nếu server thiếu `STRAPI_URL` / `TOKEN` (schema nhỏ tự viết, không thêm lib)
- [ ] Tách `NEXT_PUBLIC_*` (client) vs server-only; viết `.env.example` đầy đủ
- [ ] `next.config.js`:
  - [ ] `cacheComponents: true` (bật `use cache`)
  - [ ] Bỏ header `Cache-Control: public, s-maxage=1` global
  - [ ] CSP: bỏ bare `https:` trong `script-src`/`connect-src`; `unsafe-eval` chỉ `!isProd`; giữ whitelist domain nội bộ
  - [ ] `images.remotePatterns`: liệt kê cụ thể, bỏ `hostname: '**'`
  - [ ] `poweredByHeader: false`, `output: 'standalone'`, `reactStrictMode: true` (giữ)
  - [ ] PWA giữ nguyên `withPWA(...)`
- **Done:** boot thiếu env → fail có message rõ; `curl -I /` không còn `s-maxage=1`

### Phase 2 — HTTP layer + data pattern · ~0.75 ngày
- [ ] Copy 3 HTTP client; thêm **structured error log** (path, method, status, requestId/traceId) **trước khi** reject
- [ ] **Bỏ presenter layer**: module export trực tiếp từ `src/modules/<feature>/repository.ts`
- [ ] Reference module `views/`: `entity.ts` (mapper `mapPageViewDTO`) + `repository.ts`
- [ ] `repository.ts` dùng `use cache` + `cacheTag('cms:pages')` + `cacheLife(...)` — args là primitive (`slug`, `locale`) ✓
- **Done:** `getView('slug','vi')` trả data; `getView('slug-sai')` → `null`; entity test xanh

#### Chuẩn hóa Strapi v5 — bỏ hết dấu vết v4

Strapi v5: response **flat**, không còn `{ data: { id, attributes: {...} } }`, media là object phẳng `{ url, width, height, alternativeText, formats }`. Các chỗ v4 còn sót trong repo hiện tại phải **xóa nhánh v4, chỉ giữ v5**:

- [ ] `page.tsx` + `policy/page.tsx`: `views?.seo?.metaImage?.data?.attributes?.url` → **`views.seo.metaImage.url`**
- [ ] `modules/views/entity.ts`: `const source = isRecord(page.attributes) ? page.attributes : page` → bỏ, dùng thẳng `page`
- [ ] `modules/search/entity.ts` (×2): `isRecord(input.attributes) ? input.attributes : input` → bỏ nhánh `.attributes`
- [ ] `modules/cookie/entity.ts`: field `attributes` passthrough → bỏ
- [ ] `shared/helper/functions.tsx`: helper check `'attributes' in object` → bỏ (không còn dùng)
- [ ] Rà mọi mapper: media field đọc trực tiếp `.url` / `.formats.large.url`, **không** `.data.attributes`
- [ ] `strapiHttp` giữ `response.data.data ?? response.data` (đây là unwrap `{data}` chung, không phải v4 attributes) — **không đụng**
- [ ] populate: v5 dùng `populate` object / `pLevel` (plugin populate-deep) — giữ như hiện tại, chỉ bỏ nhánh đọc response kiểu v4
- **Done:** `grep -rn "\.attributes" src/` chỉ còn OTel/tracing (không phải Strapi); `grep -rn "data.attributes" src/` = 0

### Phase 3 — Render manifest + 2 block mẫu · ~0.75 ngày
- [ ] Copy `render/types`, `render-blocks`, `UnknownBlock`
- [ ] **Chốt device = CSS responsive**: gộp desktop/mobile registry làm 1; `renderChildren` bỏ param `device`; bỏ `RenderPageDesktop`/`Mobile` → `RenderBlock`
- [ ] **`src/shared/lib/rich-text.ts` — verify + sanitize HTML editor trước khi gán DOM** (xem spec bên dưới)
- [ ] Block mẫu 1 (static): `BlockContent` — render HTML CMS **qua `sanitizeHtml()`**, không `dangerouslySetInnerHTML` trực tiếp ở bất kỳ đâu
- [ ] Block mẫu 2 (data-driven): `BlockService`
- [ ] `manifest.ts` convention (`{name, version, loader: dynamic(() => import('./index'))}`) + `manifests/index.ts`
- **Done:** `__component` lạ → `UnknownBlock`; 2 block render với `data={}` / `null` / thiếu field → không throw; payload `<script>`, `onerror=`, `javascript:` href → bị loại; grep repo: 0 chỗ `dangerouslySetInnerHTML` không đi qua `sanitizeHtml`

#### Spec `sanitizeHtml()` — verify dữ liệu editor trước khi vào DOM

- [ ] Lib: `isomorphic-dompurify` (chạy cả server RSC lẫn client)
- [ ] API: `sanitizeHtml(dirty: string, opts?: { allowIframe?: boolean }): string`
- [ ] Bước **verify** trước khi sanitize:
  - `typeof dirty === 'string'` và độ dài < ngưỡng (vd 200KB) → nếu không: trả `''` + log warn
  - reject sớm nếu chứa `<script`, `<style`, `on\w+=` (regex thô) → vẫn chạy tiếp DOMPurify nhưng log để biết CMS đẩy content bẩn
- [ ] Cấu hình DOMPurify:
  - `ALLOWED_TAGS`: text formatting + heading + list + `a` `img` `blockquote` `table`... (whitelist, không blacklist)
  - `ALLOWED_ATTR`: `href` `src` `alt` `title` `target` `rel` `class` `colspan` `rowspan`
  - `ALLOWED_URI_REGEXP`: chỉ `https?:` `mailto:` `tel:` `#` — chặn `javascript:` `data:` (trừ `data:image/` nếu cần)
  - hook `afterSanitizeAttributes`: `a[target=_blank]` → ép `rel="noopener noreferrer"`
  - `allowIframe` (mặc định `false`): chỉ khi bật mới cho `<iframe>` với `src` thuộc whitelist domain (youtube, vimeo)
- [ ] Component helper `<RichText html={...} />` bọc sẵn `sanitizeHtml` + `dangerouslySetInnerHTML` — **các block chỉ dùng cái này**
- [ ] Test: XSS payload list (script tag, img onerror, svg onload, `javascript:` href, `<a target>` thiếu rel) → verify output sạch

### Phase 4 — Routing skeleton + error/404 · ~0.75 ngày
- [ ] `app/layout.tsx` (root), `app/[locale]/layout.tsx`, `(landing)/[[...slug]]/page.tsx`, `app/page.tsx` (redirect locale mặc định)
- [ ] `(auth)/layout.tsx` + `(auth)/login/page.tsx` — **trang đăng nhập demo** (form username/password → `POST /api/auth/login` → redirect về `?next=` hoặc `/`), route group không header/footer landing
- [ ] **`middleware.ts`**: validate `locale ∈ ['vi','en']` → redirect/rewrite; guard `(auth)` (đã login → redirect khỏi `/login`); (tùy) chặn bot cơ bản
- [ ] **`error.tsx`** ở root + `(landing)` — có `reset()` + nút report
- [ ] **`not-found.tsx`** ở root + `[locale]`
- [ ] Tách lỗi tầng data: `NotFoundError` → `notFound()`; `UpstreamError`/khác → `throw` → `error.tsx`
- [ ] `generateMetadata` khi throw → `return {}` (KHÔNG `notFound()`)
- **Done:** slug sai → 404 styled; tắt Strapi → 500 + `error.tsx` + reset chạy; `/fr/...` → redirect `/vi/...`

### Phase 5 — State + Auth reference · ~1–1.5 ngày ⭐ khó nhất
- [ ] `src/core/store/redux.ts` tối giản: `settingStore` slice, `redux-persist` + `redux-persist-transform-filter` whitelist **chỉ `language`**; bỏ `PersistStore` BroadcastChannel hack (giữ `PersistGate` đơn giản)
- [ ] `src/core/auth/authState.ts`: `accessToken` **in-memory** (module singleton) + `setAccessToken` / `getAccessToken` / `clear`; KHÔNG persist
- [ ] Route Handlers (server-side, gọi Strapi):
  - [ ] `POST /api/auth/login` → validate input → Strapi `POST /api/auth/local` `{ identifier, password }` → set cookie `access_token` (Max-Age ~15m) + `refresh_token` (Path=`/api/auth`, Max-Age 7d / 30d nếu remember), cả 2 HttpOnly/Secure/SameSite=Lax → return `{ accessToken, user }`
  - [ ] `POST /api/auth/refresh` → đọc `refresh_token` cookie → Strapi refresh → **rotate** cả 2 cookie → return `{ accessToken }`
  - [ ] `POST /api/auth/logout` → clear 2 cookie (+ Strapi revoke nếu có)
  - [ ] `GET /api/auth/me` → đọc `access_token` cookie → Strapi `/api/users/me`
- [ ] `authHttp` interceptors:
  - [ ] request: client → `Authorization: Bearer ${getAccessToken()}`; server → đọc cookie `access_token`
  - [ ] response: `401` → gọi `/api/auth/refresh` một lần → cập nhật `authState` → retry request gốc; refresh fail → `logout()`
- [ ] Client mount: nếu `authState` trống nhưng còn `refresh_token` cookie → gọi `/api/auth/refresh` khôi phục session (hard reload)
- [ ] RSC helper `getServerUser()` — đọc cookie `access_token`, gọi `/api/users/me`, dedup theo request (`React.cache`)
- [ ] Trang `(auth)/login` demo: form username/password, hiển thị lỗi từ `/api/auth/login`, sau login redirect `?next=` (mặc định `/`)
- [ ] `"remember me"` = khác `Max-Age` của `refresh_token`
- **Done:** login → DevTools thấy `access_token` + `refresh_token` **HttpOnly**; `localStorage` **không có token/user đầy đủ**; reload giữ session; API user-scoped có header `Authorization: Bearer`; CMS call vẫn dùng service token; logout xóa sạch; `localStorage.getItem('access_token')` → `null`

### Phase 6 — Cache (`use cache`) + revalidate · ~0.75–1 ngày
- [ ] `cacheComponents: true` (đã ở Phase 1) — xác nhận defaults: **mọi thứ dynamic trừ khi `use cache`**
- [ ] Data layer (`views`, `header`, `footer` repository): `'use cache'` + `cacheTag('cms:<model>')` + `cacheLife('minutes'|'hours')`
- [ ] Layout + page landing: `'use cache'` ở top → static shell
- [ ] **Dynamic island**: header user-menu + age-gate + cookie-consent → `<Suspense>` bọc component đọc `cookies()` **ngoài** scope `use cache`
- [ ] `app/api/revalidate/route.ts`: nhận Strapi webhook (verify `x-webhook-secret`) → `revalidateTag('cms:<model>')`
- [ ] `generateStaticParams` cho locales
- [ ] Cấu hình Strapi webhook (doc trong README)
- **Done:** sửa content Strapi + gọi webhook → refresh trang thấy **ngay**; `next build` → landing là static shell; không có `cookies()` nào bên trong `use cache` (build không hang)

> ⚠️ `cacheComponents` thay đổi default toàn app. Đúng cho template mới (thiết kế từ đầu), nhưng mọi page/layout phải viết theo pattern static-shell + Suspense island. Xem `node_modules/next/dist/docs/01-app/02-guides/migrating-to-cache-components.md`.

### Phase 7 — SEO + i18n · ~0.75 ngày
- [ ] `<html lang={locale}>` từ `[locale]/layout`
- [ ] `generateMetadata`: `alternates.languages` (hreflang vi/en) + `canonical` per locale
- [ ] **Fix OG image**: đọc shape Strapi **v5 flat** `seo.metaImage.url` (không phải v4 `.data.attributes.url`)
- [ ] `sitemap.ts` + `robots.ts` gọn
- [ ] `useAltaIntl` + locale files **tối giản**: chỉ key khung (`nav.*`, `error.*`, `notFound.*`, `common.*`)
- [ ] **1 nguồn sự thật locale = URL**; `settingStore.language` chỉ cache, sync từ URL server-side
- [ ] `LanguageSwitch`: `window.location.assign` (full reload) hoặc `router.push` + `router.refresh`
- **Done:** view-source `/vi` → `lang="vi"`, `/en` → `lang="en"` + `<link hreflang>`; OG image URL hợp lệ (Facebook debugger); Lighthouse SEO ≥ 95

### Phase 8 — Logger + Testing infra · ~0.75 ngày
- [ ] `src/core/logger`: wrap `console` + OTel Logs API (`@opentelemetry/api-logs`), luôn kèm `requestId`/`traceId`, `level`, `context`
- [ ] Copy `instrumentation.ts` + `requestTracing.ts`
- [ ] **Vitest + @testing-library/react + jsdom** — bỏ 2 harness `tsc + node`
- [ ] Example tests:
  - [ ] `entity.mapPageViewDTO` — **v5 flat only** (data đủ / thiếu / null / array); không còn case `.attributes`
  - [ ] `sanitizeHtml` — bộ XSS payload + verify (non-string, quá dài, iframe on/off)
  - [ ] `resolveManifestByBlockKey` + `getBlockKey` (có `@v`, không version, lạ)
  - [ ] `AppError.fromUnknown` (axios error / plain / string)
  - [ ] `localePath` helpers
  - [ ] smoke: 2 block mẫu render `data={}` không throw
  - [ ] smoke: mọi manifest trong registry load được
- [ ] `yarn check` = `lint && typecheck && test && build`
- **Done:** `yarn test` xanh; `yarn check` fail khi cố tình break 1 mapper; CI gate

### Phase 9 — Security pass + docs · ~0.5 ngày
- [ ] Dockerfile: `USER node` non-root
- [ ] Rà toàn bộ `dangerouslySetInnerHTML` → dùng helper `sanitizeHtml`
- [ ] `AGENTS.md` + `docs/architecture/AI_TEMPLATE_STRUCTURE.md` viết lại cho template v2
- [ ] `README.md`: env, cách **thêm 1 block**, cách **thêm 1 module**, cách bật/tắt PWA, cách test LAN, cấu hình Strapi webhook
- [ ] LAN test: `.env` flag `NEXT_PUBLIC_TURNSTILE_ENABLED=false` + doc `next dev --hostname 0.0.0.0` (+ mkcert HTTPS optional)
- **Done:** `docker build` + `docker run` chạy user `node`; member ngoài team làm theo README thêm được 1 block

---

## 7. Checklist test lại

### 7.1 Theo từng phase (regression)

**Phase 1 — config**
- [ ] Bỏ 1 env bắt buộc → app fail, message chỉ rõ biến nào
- [ ] `curl -I /` → không có `Cache-Control: s-maxage=1`
- [ ] Response header prod: CSP không có bare `https:` trong `script-src`; không có `unsafe-eval`

**Phase 2 — data**
- [ ] `getView('slug-ton-tai','vi')` → data đúng
- [ ] `getView('slug-khong-ton-tai')` → `null`
- [ ] Strapi trả 500 → reject `AppError` + có 1 dòng log structured (path/method/status/requestId)
- [ ] `grep -rn "data.attributes" src/` = 0; `grep -rn "\.attributes" src/` chỉ còn OTel/tracing
- [ ] Media từ CMS: mapper đọc `.url` / `.formats.*.url` trực tiếp, render ra ảnh đúng
- [ ] OG image (`seo.metaImage.url`) hiện đúng trong `<meta property="og:image">`

**Phase 3 — render**
- [ ] Block `__component` lạ → `UnknownBlock`, không crash
- [ ] 2 block mẫu: `data={}`, `data={null}`, data thiếu field → không throw
- [ ] `sanitizeHtml` — chạy qua bộ XSS payload: `<script>`, `<img onerror>`, `<svg onload>`, `javascript:` href, `<a target=_blank>` thiếu `rel` → output sạch, `a` được thêm `rel="noopener noreferrer"`
- [ ] `sanitizeHtml` chạy được ở **RSC (server)** lẫn client (isomorphic)
- [ ] `sanitizeHtml('')` / non-string / chuỗi > ngưỡng → trả `''`, không throw
- [ ] `grep -rn "dangerouslySetInnerHTML" src/` → chỉ nằm trong `<RichText>` helper

**Phase 4 — routing**
- [ ] `/vi/slug-sai` → trang 404 styled
- [ ] `/fr/trang-chu` → redirect `/vi/trang-chu`
- [ ] Tắt Strapi → `/vi/trang-chu` ra `error.tsx`, nút reset hoạt động
- [ ] Strapi lỗi tạm thời → `generateMetadata` không làm trang 404 (trang vẫn render)
- [ ] URL không prefix locale → root `not-found` styled (không phải trang trắng mặc định)

**Phase 5 — auth**
- [ ] Vào `/vi/login` khi chưa login → thấy form; nhập sai → hiện lỗi; nhập đúng → redirect `?next=` (mặc định `/`)
- [ ] Đã login mà mở `/vi/login` → middleware redirect khỏi trang login
- [ ] Login username/password OK → DevTools > Application > Cookies: `access_token` + `refresh_token` đều `HttpOnly` ✓, `Secure` ✓
- [ ] DevTools > Local Storage → **không có** token / refreshToken / user đầy đủ
- [ ] Network: call user-scoped có header `Authorization: Bearer ...`; call CMS (`strapiHttp`) dùng service token, **không** phải user token
- [ ] Reload trang → vẫn logged-in (RSC đọc cookie); hard reload → client khôi phục `accessToken` qua `/api/auth/refresh`
- [ ] Access token hết hạn (chỉnh Max-Age ngắn để test) → gọi API → auto refresh 1 lần → retry OK, không logout
- [ ] Refresh token hỏng/hết hạn → response interceptor → logout sạch
- [ ] Logout → 2 cookie xóa, redux + `authState` clear, về guest
- [ ] "Remember me" OFF → đóng tab, mở lại → phải login
- [ ] Console: `localStorage.getItem('access_token')` → `null`
- [ ] `yarn build` → grep `.next/` → không có refresh token / Strapi service token trong bundle client

**Phase 6 — cache**
- [ ] Sửa content trên Strapi → gọi webhook `POST /api/revalidate` → refresh trang → **thấy nội dung mới ngay** (không đợi TTL)
- [ ] Webhook sai secret → 401, không revalidate
- [ ] `next build` → route landing hiện là static shell (prerender), không phải `ƒ (Dynamic)` toàn bộ
- [ ] Build không hang (không có `cookies()`/`headers()` bên trong `use cache`)
- [ ] Age-gate / cookie-consent vẫn hoạt động (đọc cookie ở dynamic island)

**Phase 7 — SEO**
- [ ] view-source `/vi` → `<html lang="vi">`; `/en` → `<html lang="en">`
- [ ] Có `<link rel="alternate" hreflang="vi">` + `hreflang="en">` + `canonical`
- [ ] OG image: URL hợp lệ, test qua Facebook Sharing Debugger
- [ ] `/sitemap.xml` + `/robots.txt` đúng nội dung
- [ ] Lighthouse: SEO ≥ 95, A11y ≥ 90

**Phase 8 — test/logger**
- [ ] `yarn test` xanh
- [ ] Cố tình break 1 mapper → `yarn check` fail ở bước test
- [ ] Lỗi API → log ra có `requestId` + `traceId` khớp với trace

**Phase 9 — security/docs**
- [ ] `docker run` → `whoami` trong container = `node`
- [ ] Người ngoài team theo README thêm 1 block trong ~10 phút

### 7.2 Hai bug đã biết — BẮT BUỘC pass

**A. Đổi ngôn ngữ → đúng API + data cập nhật**
- [ ] Switch vi→en trên trang có block `en` **chưa publish** → xử lý rõ ràng (fallback locale hoặc ẩn block), **không vỡ layout**
- [ ] Switch qua lại nhiều lần → không flash sai ngôn ngữ, không kẹt data cũ
- [ ] Deep-link `/en/...` mở tab mới hoàn toàn → `<html lang>`, translation UI, block CMS, header, footer **đồng bộ**
- [ ] Publish content `en` mới trên Strapi + webhook → đổi ngôn ngữ thấy nội dung mới ngay

**B. CSS không cập nhật, phải reload**
- [ ] `yarn dev`: sửa `.scss` / CSS Module của 1 block → HMR cập nhật **không cần reload**
- [ ] Sửa Tailwind class trong `.tsx` → cập nhật ngay
- [ ] Dev và build **cùng Turbopack** → style render giống nhau
- [ ] antd SSR: không flash-of-unstyled, không hydration warning trong console

### 7.3 Integration cuối (trước khi coi template "xong")

- [ ] Clone template mới → `yarn && yarn dev` → chạy được, chỉ cần sửa `.env`
- [ ] Thêm 1 block mới theo README → hiện trên trang
- [ ] Thêm 1 module mới theo README → fetch + render được
- [ ] `yarn build && yarn start` → prod chạy; Lighthouse: SEO ≥ 95, Perf ≥ 85, A11y ≥ 90
- [ ] Deploy staging → QC test đa thiết bị (điện thoại thật) qua URL
- [ ] Test trên iOS Safari 16 + 1 Android tầm trung — không lỗi trắng trang

---

## 8. Rủi ro & lưu ý

| Rủi ro | Ghi chú |
|---|---|
| `cacheComponents: true` đổi default toàn app | Mọi page/layout phải viết theo static-shell + Suspense island. Đọc kỹ `migrating-to-cache-components.md`. Đây là lý do làm ở template mới thay vì retrofit. |
| `use cache` + class instance | Args & return phải **serializable**. Mappers đã trả plain object ✓. Không truyền/return `AppError` (chỉ `throw`). |
| RSC không set được cookie | Token refresh phải ở **middleware / route handler / server action**, không phải trong RSC. |
| 5–7 ngày là khung chặt | Nếu tràn: Phase 5 + 6 ưu tiên giữ; Phase 8 có thể rút còn "setup Vitest + 3 test lõi"; Phase 9 docs làm sau. **Không cắt Phase 2 (test-able data layer).** |
| PWA + `use cache` | Service worker cache HTML/CSS có thể che khuất revalidate. Kiểm tra runtime caching rule của workbox cho `document`/`style`. |
| Turnstile domain-locked | Test LAN/IP phải set `NEXT_PUBLIC_TURNSTILE_ENABLED=false`. |
| `lodash@4.18.1` trong repo cũ | Version không tồn tại — template dùng `lodash-es` + import lẻ, hoặc bỏ hẳn. |
| `react-slick` + `use cache` | react-slick là client-only → block dùng slider phải `'use client'`, nằm trong dynamic island hoặc `use cache` pass-through (không introspect children). Bỏ pattern mutate `Slider.defaultProps` — truyền `nextArrow`/`prevArrow` qua props. |
| Strapi v5 media trong `use cache` | Response v5 là plain object → serialize OK. Mapper phải trả plain object (không class) để làm `use cache` arg/return. |
| `sanitizeHtml` ở RSC | `isomorphic-dompurify` cần jsdom ở server — kiểm tra bundle size + cold start; nếu nặng, cân nhắc sanitize 1 lần lúc fetch (trong mapper) thay vì mỗi render. |

---

## 9. Chốt & còn mở

**Đã chốt**
- Auth: **username/password** → `/api/auth/local` → `access_token` + `refresh_token`; access token gắn header `Authorization: Bearer`; call đặc biệt vẫn dùng **Strapi service token**. Luồng có thể đổi theo từng dự án — template là reference.
- Route group: **`(landing)` + `(auth)`** (trang đăng nhập demo). Không có `(policy)` / `(onlyHeader)`.
- Báo cáo dạng `.md` — team tự port sang repo template, so sánh & sửa.

**Đề xuất mặc định (điều chỉnh theo dự án)**
- `access_token` Max-Age **15m**; `refresh_token` **7d** (no-remember) / **30d** (remember).
- `cacheLife` cho CMS: **`minutes`** (revalidate ~5m) + webhook `revalidateTag` — có webhook thì để dài hơn cũng được.

**Còn mở**
- [ ] Repo template: tạo trên Git nào / tên gì.
- [ ] Strapi có endpoint refresh-token + revoke sẵn chưa, hay cần BE bổ sung.

---

## 10. Thứ tự xử lý đề xuất

```
Phase 0 → 1 → 2 → 8(setup Vitest) → 3 → 4 → 7 → 5 → 6 → 8(còn lại) → 9
                └─ đưa test infra lên sớm làm lưới an toàn cho các bước sau
```

Mỗi hạng mục: 1 nhánh → thay đổi nhỏ → test theo checklist Phần 7 → merge → hạng mục kế. Không gộp nhiều hạng mục vào 1 PR.
