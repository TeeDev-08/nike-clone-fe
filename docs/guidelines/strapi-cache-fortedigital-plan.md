# Kế hoạch triển khai Cache — `@fortedigital/nextjs-cache-handler`

> Trạng thái: **đã chốt phương án**, chưa code. Thay thế toàn bộ các đề xuất trước đó — xem
> [docs/archive/README.md](../archive/README.md) để biết đầy đủ lịch sử/lý do archive từng file
> (`strapi-cache-01-webhook-ttl-proposal.md`, `strapi-cache-02-4layer-redis-proposal.md`,
> `strapi-cache-03-isr-only-report.md`).
> Ngày chốt: 2026-09-16. Cập nhật 2026-09-17: bỏ `unstable_cache` ở tầng data (xem mục 1a).
> Yêu cầu gốc (lead): không cần đồng bộ dữ liệu ngay khi CMS cập nhật, chấp nhận cache sống tối đa
> **15 phút**.

---

## 1. Phương án đã chọn

Dùng **1 custom `cacheHandler`** (Redis-backed, qua thư viện mã nguồn mở
[`@fortedigital/nextjs-cache-handler`](https://github.com/fortedigital/nextjs-cache-handler), MIT
license) làm **kho lưu trữ dùng chung** cho cả 3 tầng cache, thay vì tự viết 3 cơ chế riêng
(Redis DIY + ISR + Pub/Sub) như các bản đề xuất trước:

| Tầng | Cách đạt được | Không cần code riêng |
|---|---|---|
| Render cache (HTML trang, bao gồm cả Header/Footer/Menu/Setting/Views vì chúng nằm trong cây render của `(landing)`) | `generateStaticParams` + `export const revalidate = 900` | Cơ chế ISR có sẵn của Next.js |
| Đồng bộ đa-container (3 node × 2 PM2 worker) | Tự động — mọi worker/node đọc/ghi **cùng 1 Redis** qua `cacheHandler` | Không cần Redis Pub/Sub tự viết |

Chỉ dùng **1 tầng cache duy nhất ở render** (ISR qua `cacheHandler`/Redis) — **không** thêm
`unstable_cache` ở tầng gọi API (5 hàm repository). Lý do chi tiết ở mục 1a.

---

## 1a. Vì sao KHÔNG bọc thêm `unstable_cache` lên 5 hàm repository (đã tháo ra sau khi thử)

Bản đầu của kế hoạch này **đã bọc `unstable_cache()`** quanh `getHeader/getFooter/getMenus/
getSettingPage/getViews` (Ngày 2 trong lộ trình 5 ngày), với lý do "cùng lưu qua 1 `cacheHandler`
nên không xung đột". Sau khi tìm hiểu thêm, phát hiện đây là quyết định **sai**, đã tháo ra.

**Vấn đề cốt lõi**: `unstable_cache` (tầng data) và Full Route Cache/ISR (tầng render, từ
`generateStaticParams`+`revalidate`) là **2 cơ chế cache độc lập, 2 vòng đời riêng** — dù cùng lưu
qua 1 `cacheHandler`/Redis, chúng không tự đồng bộ với nhau. Xếp chồng cả 2 lên cùng 1 luồng dữ
liệu (page gọi `getHeader` → `getHeader` lại tự cache riêng bên trong) tạo ra 2 đồng hồ TTL độc
lập, dễ lệch pha nhau (vd Full Route Cache hết hạn và regenerate, nhưng `unstable_cache` bên trong
vẫn còn "mới" nên trả bản cache cũ hơn cho lần regenerate đó) — phức tạp hoá việc debug mà không
mang lại lợi ích tương xứng, vì bản thân Full Route Cache/ISR **đã tự cache toàn bộ kết quả** (bao
gồm cả dữ liệu Header/Footer/... được fetch bên trong quá trình render đó) — không cần thêm 1 lớp
cache data riêng nữa.

| Bằng chứng | Nội dung |
|---|---|
| [GitHub Discussion #82565](https://github.com/vercel/next.js/discussions/82565) | Kỹ sư giải thích: *"The function-level cache and full-route cache have different lifecycles and invalidation semantics"*, khuyến nghị trực tiếp: *"Stick with fetch caching + revalidation for ISR; avoid `unstable_cache` for this pattern"* |
| [Next.js blog — Our Journey with Caching](https://nextjs.org/blog/our-journey-with-caching) | Chính team Next.js thừa nhận: *"Developer experience suffered due to the caching defaults and controls we provided... We had `unstable_cache()`, but it wasn't ergonomic... We think we have an idea for something simpler"* — xác nhận xu hướng là **giảm** số lớp cache chồng nhau, không phải khuyến khích kết hợp thêm |

**Quyết định cuối cùng**: chỉ dùng ISR (`generateStaticParams`+`revalidate`, Ngày 3) làm **tầng cache
duy nhất**, `cacheHandler`/Redis chỉ phục vụ đúng tầng này (và việc đồng bộ đa-container). 5 hàm
repository quay lại gọi Strapi trực tiếp mỗi lần được gọi (`strapiHttp.execute(...)` như code gốc
trước khi có kế hoạch cache) — việc "không gọi lại Strapi liên tục" giờ do ISR đảm nhiệm hoàn toàn
ở tầng render, không cần thêm lớp nào ở tầng data nữa.

---

## 2. `generateStaticParams` — bắt buộc phải có, đây là phần tạo dữ liệu để cache

```ts
// src/app/[locale]/(landing)/[[...slug]]/page.tsx (minh hoạ, chưa phải code thật)
export async function generateStaticParams() {
  const pages = await getAllPageSlugs(); // cần viết mới, chưa có trong viewsRepository.ts
  return [
    ...CONFIG.LOCALES.map(locale => ({ locale, slug: [] })), // trang chủ mỗi locale
    ...pages.flatMap(p => CONFIG.LOCALES.map(locale => ({ locale, slug: p.slug.split('/') }))),
  ];
}

export const revalidate = 900; // 15 phút — khớp yêu cầu lead
```

**Lưu ý bắt buộc về route**: path thật là `[[...slug]]` (catch-all **tuỳ chọn**, 2 lớp ngoặc), không
phải `[...slug]`. Thiếu entry `{ slug: [] }` thì **trang chủ sẽ không được pre-render**, dù các
trang con khác vẫn bình thường — lỗi âm thầm, không throw, dễ bỏ sót.

---

## 2a. Luồng chạy dự kiến — Build vs Deploy/Runtime

Đây là phần hay bị hiểu nhầm nhất — build và runtime là **2 process hoàn toàn tách biệt**, không
chia sẻ gì với nhau ngoài file trên đĩa (`.next/`).

### Luồng Build (CI/máy build — không có Redis)

```
1. CI chạy `DISABLE_REDIS=true yarn build`
2. cache-handler.mjs thấy DISABLE_REDIS=true → dùng handler local-lru (RAM tạm của process build,
   KHÔNG kết nối Redis) — chỉ để các lệnh get/set nội bộ của Next không lỗi, không phải để cache
   thật sự hữu dụng (process build tắt là mất, không ai dùng lại RAM này)
3. Next chạy generateStaticParams → render từng trang tĩnh → GHI RA ĐĨA (không phụ thuộc
   cacheHandler nào đang dùng, đây là hành vi gốc của Next khi pre-render tĩnh):
     .next/prerender-manifest.json   (metadata: path nào, revalidate bao nhiêu)
     .next/server/app/**             (HTML/RSC đã render sẵn)
     .next/cache/fetch-cache/        (nếu có dùng fetch cache cổ điển — dự án này không dùng)
4. Build xong, process build tắt → local-lru (RAM tạm) mất theo, KHÔNG ảnh hưởng gì
```

### Luồng Deploy/Runtime (container thật — có Redis)

```
1. Image build xong (bước trên) được deploy lên server, container khởi động
2. Next.js tự động gọi register() trong instrumentation.ts NGAY KHI SERVER BOOT,
   TRƯỚC KHI phục vụ bất kỳ request nào
3. cache-handler.mjs lần này DISABLE_REDIS không được set (hoặc false) → dùng handler
   redis-strings thật, kết nối Redis
4. registerInitialCache() đọc lại 3 file ở bước Build (.next/prerender-manifest.json,
   .next/server/app/**, .next/cache/fetch-cache) → GHI THẲNG vào Redis thật — chủ động,
   KHÔNG chờ user nào truy cập
5. User đầu tiên vào → Redis ĐÃ CÓ SẴN dữ liệu → trả ngay, không phải chờ render lại
```

**Nếu bỏ qua bước 4 (không có `registerInitialCache`)**: Redis khởi động rỗng — không phải "Next
tự lấy file tĩnh trong `.next/server/app` ra dùng tạm", vì đã cấu hình `cacheHandler` custom, Next
giao toàn quyền quyết định "có cache hay không" cho đúng handler đó. Redis rỗng = cache miss thật
= user đầu tiên của mỗi trang phải chịu render lại từ đầu (chậm), dù file HTML đã nằm sẵn trên đĩa
ngay cạnh đó mà không được dùng tới.

### `local-lru` là gì (chỉ dùng lúc build, không dùng lúc chạy thật)

Bọc quanh package `lru-cache` — cache **thuần RAM của 1 process**, không lưu đĩa, không qua mạng.
Chính doc comment trong code thư viện ghi rõ: *"Use this Handler as a fallback for any remote store
Handler."* Dùng lúc build hợp lý vì build chỉ có đúng 1 process, chạy xong tắt — không có khái
niệm "nhiều container" ở giai đoạn build nên không cần Redis thật ở đây.

### TTL Redis thật — đã verify trong code thư viện, không cần tự cấu hình

Đã trace `node_modules/@fortedigital/nextjs-cache-handler/dist/handlers/cache-handler.js`:

```js
function getInitialExpireAge(staleAge) { return staleAge * 1.5; }
// staleAge = revalidate (900s) → expireAge = 1350s (22.5 phút)
```

TTL Redis thật (`EXPIREAT`) = `revalidate × 1.5`, **dài hơn** `revalidate` 450 giây — đủ cửa sổ để
cơ chế "trả bản cũ + regenerate nền" hoạt động trước khi key thật sự biến mất khỏi Redis. Thư viện
đã tự làm đúng best-practice này — **tuyệt đối không tự gán Redis TTL bằng đúng giá trị
`revalidate`** nếu sau này có ai tự viết thêm logic can thiệp vào đây, vì sẽ xoá mất cửa sổ
stale-while-revalidate, biến "trả nhanh + âm thầm làm mới" thành "mọi user đều phải chờ render lại".

---

## 2b. Loại 1 vài slug cụ thể khỏi cache — `connection()` có điều kiện (chưa code, phương án đã chốt)

> Phát sinh từ nhu cầu: có trang (ví dụ `/tim-kiem`) cần dữ liệu thật mỗi request, không muốn ISR
> 900s áp dụng. Không dùng `export const dynamic = 'force-dynamic'` ở cấp file vì cái đó tắt cache
> cho **toàn bộ route** `[[...slug]]` (mọi slug) — chỉ cần tắt cho vài slug cụ thể.

### Vì sao đây là dùng khác hẳn lần đã loại bỏ trước đó

Trước đó đã loại `connection()` **đặt ở root layout** (`nextjs-runtime-env-guide.md` mục 2) vì áp
dụng cho *mọi* request, phá ISR toàn site. Ở đây gọi `connection()` **bên trong page component của
`[[...slug]]/page.tsx`, có điều kiện theo `slug`** — phạm vi ảnh hưởng chỉ đúng slug được liệt kê,
các slug khác vẫn ISR 900s như bình thường. Cùng 1 API, 2 vị trí gọi, 2 phạm vi ảnh hưởng khác hẳn
nhau — không phải mâu thuẫn với quyết định trước.

### Vì sao chỉ ảnh hưởng đúng slug được chọn, không lan ra cả route

`generateStaticParams` tạo N entry độc lập cho `[[...slug]]` — mỗi slug là 1 lần prerender riêng.
`params.slug` đọc được **ngay tại build time** mà không tính là request-time API (nó đến từ
`generateStaticParams`, không phải từ user request thật) — nên nhánh `if (slug nằm trong danh
sách)` chạy được bình thường lúc build. Chỉ khi thực sự gọi `await connection()` thì Next mới đánh
dấu **đúng lần prerender đó** là dynamic (render lại mỗi request, bỏ qua Full Route Cache/Redis) —
các entry khác không đi vào nhánh `if` thì build tĩnh/ISR như cũ.

```
generateStaticParams() → build từng slug độc lập
        │
   với mỗi slug:
        ▼
  slug ∈ CONFIG.NO_CACHE_SLUGS ?
        │                    │
       Có                   Không
        │                    │
  await connection()    (không làm gì)
  → slug này DYNAMIC     → slug này STATIC + ISR 900s
  (render lại mỗi        (như hiện tại, ghi Redis,
   request, KHÔNG          revalidate nền)
   ghi Redis)
```

### Thiết kế — env → `CONFIG` → `[[...slug]]/page.tsx`

**1. Env** (server-only, không cần `NEXT_PUBLIC_` vì chỉ code server đọc lúc render):

```bash
# .env
NO_CACHE_SLUGS=tin-tuc,khuyen-mai,tim-kiem-noi-bo
```

**2. `src/config/index.ts`** — map string → mảng:

```ts
NO_CACHE_SLUGS: (process.env.NO_CACHE_SLUGS || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean),
```

**3. `src/app/[locale]/(landing)/[[...slug]]/page.tsx`** — tính `pageSlug` **trước** khi fetch dữ
liệu (hiện code đang tính `pageSlug` sau khi đã gọi `getLandingView` — phải dời lên trước), rồi gọi
`connection()` có điều kiện:

```tsx
import { connection } from 'next/server';

export default async function LandingPage({ params }: { params: Promise<any> }) {
  const resolvedParams = await params;
  const locale = resolvedParams?.locale || CONFIG.DEFAULT_LOCALE;
  const slug = resolvedParams?.slug || [];
  const pageSlug = slug.join('/') || CONFIG.HOME_PAGE;

  if (CONFIG.NO_CACHE_SLUGS.includes(pageSlug)) {
    await connection(); // slug này luôn render per-request, không vào Full Route Cache/Redis
  }

  let views: PageViewDTO | null;
  try {
    views = await getLandingView(locale, slug);
  } catch (err: any) {
    /* giữ nguyên logic hiện có */
  }
  // ...
}
```

### Lưu ý khi triển khai thật

- **`generateMetadata` không tự động ăn theo `connection()` gọi trong `default function
  LandingPage`** — 2 hàm tách biệt hoàn toàn. Muốn metadata của slug đó cũng luôn tươi phải gọi
  `connection()` riêng trong `generateMetadata` với cùng điều kiện check slug.
- **Cân nhắc lọc slug thuộc `NO_CACHE_SLUGS` ra khỏi `generateStaticParams()`** thay vì vẫn để nó
  build 1 static shell rồi ghi đè bằng `connection()` — lọc ra ngay từ đầu đỡ phí 1 lần prerender vô
  ích, dựa vào `dynamicParams: true` (mặc định của route) để Next tự render on-demand khi có request
  đầu tiên khớp slug đó.
- **Không ảnh hưởng webhook revalidate hiện có** (`/api/revalidate`, xem
  [strapi-webhook-revalidate.md](strapi-webhook-revalidate.md)) — `revalidatePath()` gọi vào slug
  nằm trong `NO_CACHE_SLUGS` cũng vô hại (không có gì trong Redis để xoá), không cần loại trừ đặc
  biệt ở `revalidatePresenter.ts`.
- **Không dùng `export const dynamic = 'force-dynamic'` ở cấp file** cho trường hợp này — đó là
  opt-out *toàn bộ route* (mọi slug); `connection()` có điều kiện mới đúng cho "mixed static +
  dynamic" trong cùng 1 route file ở model cache cũ hiện dự án đang dùng (không có PPR/Cache
  Components — xem mục 3).
- API `connection()` ổn định từ Next `v15.0.0`, thay thế `unstable_noStore()` cũ — xem
  `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/connection.md`.

---

## 3. Vì sao KHÔNG dùng `cacheHandlers` (số nhiều) / `'use cache'` / `'use cache: remote'`

| # | Lý do | Trích dẫn / bằng chứng |
|---|---|---|
| 1 | `cacheHandlers` (số nhiều) chỉ hoạt động khi bật `cacheComponents: true` — flag này đổi **mặc định rendering toàn app** từ "tĩnh trừ khi khai báo động" sang "động trừ khi cache tường minh". Bất kỳ Server Component nào đọc `cookies()/headers()/searchParams` mà không nằm trong `'use cache'`/`<Suspense>` sẽ **lỗi ngay ở build**, không phải warning. | `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/cacheComponents.md` |
| 2 | Blast radius quá lớn so với lợi ích cần: dự án chỉ cần cache 5 hàm data + ISR cho `(landing)`, nhưng bật `cacheComponents` buộc phải audit **toàn bộ app** (kể cả phần auth, admin nếu có sau này) — không cách nào bật cục bộ chỉ cho landing page. | Phân tích kiến trúc trong quá trình thảo luận, đối chiếu `docs/guidelines/auth-httponly-cookie-implementation-v2.md` |
| 3 | Interface `'use cache: remote'` phức tạp hơn nhiều: phải tự serialize `ReadableStream<Uint8Array>` (giá trị trả về của cache entry), trong khi `cacheHandler` (số ít) chỉ cần `get/set/revalidateTag/resetRequestCache` — dữ liệu string/object thường. | `node_modules/next/dist/docs/01-app/03-api-reference/01-directives/use-cache-remote.md`, so với `.../05-config/01-next-config-js/incrementalCacheHandlerPath.md` |
| 4 | Hệ sinh thái còn non — cộng đồng ghi nhận thực tế khó khăn khi tự viết cache handler cho `'use cache'`: cần Lua script để đảm bảo atomic SET+tag, tự viết single-flight lock, unit test thường không bắt được lỗi (phải test tích hợp với Redis thật). | [DEV.to — Shipping a Next.js 16 Redis cache handler](https://dev.to/_a9b502091e5f4cba28f13/filling-a-maintainers-help-needed-shipping-a-nextjs-16-redis-cache-handler-1dbe) |
| 5 | Thảo luận công khai về cách `'use cache'` tương tác với custom cache handler trong môi trường phân tán **vẫn còn treo**, chưa có hướng dẫn chính thức đầy đủ. | [GitHub Discussion #76635](https://github.com/vercel/next.js/discussions/76635) |
| 6 | Ngay chính thư viện đã chọn (`@fortedigital/nextjs-cache-handler`) cũng xác nhận **chưa hỗ trợ** `cacheHandlers`/`'use cache'` — bảng compatibility ghi rõ "❌ Not yet supported". | README chính thức, [github.com/fortedigital/nextjs-cache-handler](https://github.com/fortedigital/nextjs-cache-handler), đối chiếu [Issue #152](https://github.com/fortedigital/nextjs-cache-handler/issues/152) (đang mở, chưa xong) |
| 7 | `cacheHandler` (số ít) — thứ thực sự dùng trong phương án này — đã **ổn định từ v14.1.0** (~2.5 năm), interface không đổi qua nhiều version; `cacheHandlers` mới đi cùng Next 16 (~1 năm), interface còn discussion. | `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/incrementalCacheHandlerPath.md` — bảng Version History: `v12.2.0` experimental → `v14.1.0` "Renamed to `cacheHandler` and became stable" |
| 8 | Yêu cầu hiện tại (lead) **không cần đồng bộ tức thời** — `cacheHandler` (số ít) + Redis dùng chung đã đủ đúng-đắn cho cả staleness theo TTL lẫn invalidate thủ công sau này nếu cần (`revalidateTag`/`revalidatePath` đều ghi vào Redis dùng chung, mọi node tự thấy ở lượt đọc kế tiếp) — không có lý do kỹ thuật nào bắt buộc phải dùng API phức tạp hơn cho đúng yêu cầu này. | Suy luận kiến trúc dựa trên mục 7 + `node_modules/next/dist/docs/.../incrementalCacheHandlerPath.md` (mô tả `revalidateTag`) |

**Kết luận**: `cacheHandlers`/`'use cache'` là hướng đúng cho **tương lai xa** (khi Next.js ổn định
hoá xong hệ sinh thái này), nhưng **không phải lựa chọn hợp lý cho yêu cầu hiện tại** — đổi rủi ro
cao (audit toàn app, interface phức tạp, hệ sinh thái chưa chín) lấy lợi ích không cần thiết (PPR,
static shell) mà bài toán hiện tại không đòi hỏi.

---

## 4. Lưu ý khi triển khai — checklist kỹ thuật bắt buộc

| # | Lưu ý | Vì sao quan trọng |
|---|---|---|
| 1 | **Bắt buộc set `cacheMaxMemorySize: 0`** cùng lúc với `cacheHandler` trong `next.config.js` | Thiếu dòng này, Next vẫn giữ 1 lớp in-memory LRU **riêng từng process** nằm trước Redis — tái tạo lại đúng lỗi "6 cache độc lập" mà cả phương án này sinh ra để giải quyết. Lỗi này **không crash**, âm thầm sai, khó phát hiện nếu không test kỹ |
| 2 | Route thật là `[[...slug]]`, không phải `[...slug]` — nhớ entry `{slug: []}` cho trang chủ trong `generateStaticParams` | Thiếu → trang chủ không được pre-render, lỗi âm thầm |
| 3 | Cần viết mới `getAllPageSlugs()` trong `viewsRepository.ts` — hiện chưa có hàm lấy toàn bộ danh sách slug từ Strapi | `generateStaticParams` cần dữ liệu này lúc build |
| 4 | Yêu cầu **Node.js ≥ 22.0.0** | Đã xác nhận thoả: máy dev `v24.18.0`, `Dockerfile` dùng `node:22-alpine` |
| 5 | Yêu cầu **Redis ≥ 5.5.6** — chưa có, cần BE/DevOps cấp hạ tầng | Tự host (miễn phí license) hoặc managed (tốn phí) — xem mục 5 |
| 6 | Nên thêm `instrumentation.ts` gọi `registerInitialCache` | Tránh cold-start toàn bộ cache sau mỗi lần restart/deploy |
| 7 | Audit `cookies()/headers()/searchParams` trong `(landing)` route group trước khi bật — đã biết 1 điểm (`headers()` trong `[locale]/layout.tsx` cho `DeviceProvider`) | Phạm vi audit **nhẹ hơn nhiều** so với bật `cacheComponents` (chỉ cần xác nhận layout/page trong `(landing)`, không phải toàn app) |
| 8 | Sửa lỗi request "ma" rơi vào segment `[locale]` (Chrome DevTools `/.well-known/...`, bot quét) trước khi bật cache — nếu không, mỗi path lạ sẽ tạo ra 1 entry cache rác | Đã phát hiện và có hướng sửa (`assertSupportedLocale` chặn trước khi gọi Strapi) trong phiên làm việc trước, cần áp dụng lại trước khi triển khai cache |
| 9 | Theo dõi version khi nâng cấp Next.js sau này: từ Next `16.3.0`+ cần thư viện bản `3.3.0`+ (bug đã biết về `segmentData`/prefetch `/_tree`) | Hiện dự án ở `16.2.3`, chưa bị ảnh hưởng — nhưng phải nâng đồng thời khi upgrade Next |
| 10 | **Không** bọc `unstable_cache` lên 5 hàm repository | Xem mục 1a — 2 tầng cache độc lập dễ lệch pha, ISR ở tầng render đã đủ |
| 11 | Thêm nhánh `DISABLE_REDIS=true` trong `cache-handler.mjs` (dùng `local-lru` thay Redis) | CI build không có Redis reachable — nếu không có nhánh này, mỗi lần build có thể chờ tới `timeoutMs` (mặc định 5000ms) cho từng trang, cộng dồn làm chậm/treo CI |
| 12 | Redis (dev + thật sau này) phải set `--maxmemory <size> --maxmemory-policy allkeys-lru` | Best-practice bắt buộc cho mọi Redis dùng làm cache — không phải vì thiếu chỗ, mà để Redis không bao giờ lỗi OOM, tự dọn key ít dùng nhất khi cần chỗ. Không xung đột với phần TTL ở mục 2a — 2 cơ chế xoá khác nhau: TTL xoá theo thời gian (bình thường), LRU chỉ xoá khi thật sự thiếu bộ nhớ (bất thường) |

---

## 5. Chi phí & phụ thuộc — không phải "miễn phí hoàn toàn"

- Thư viện + Redis tự host: **miễn phí về tiền** (MIT license, Redis tự host không tốn phí license
  cho dùng nội bộ).
- Vẫn cần: (a) tài nguyên server thật cho Redis, (b) **DevOps cấp quyền/thêm Redis vào hạ tầng thật**
  (`docker-compose.pm2.yml`) — đây là phụ thuộc quy trình duy nhất còn lại, tách biệt với việc chia
  Load Balancer (đã biết DevOps không hỗ trợ phần đó, nhưng thêm 1 service Redis là yêu cầu nhẹ
  hơn, cần xác nhận riêng).
- Vận hành lâu dài: theo dõi Redis còn sống, `maxmemory`/eviction policy, vá bảo mật định kỳ — nhẹ
  vì vai trò thuần cache (mất dữ liệu Redis chỉ khiến app tự fetch lại Strapi, tự phục hồi, không
  mất mát nghiêm trọng).

---

## 6. Đã chốt với lead

1. **Route webhook "force refresh thủ công"** — **để lại làm phần mở rộng, làm sau nếu còn thời
   gian**, không nằm trong phạm vi bắt buộc của đợt triển khai này. Hoàn toàn dựa vào TTL 15 phút
   cho giai đoạn hiện tại. Vẫn giữ nguyên hướng đã phân tích (dùng thẳng `revalidateTag`/
   `revalidatePath` có sẵn của `cacheHandler`, không cần Pub/Sub riêng) làm cơ sở nếu sau này làm
   thêm.
2. **DevOps thêm 1 service Redis vào hạ tầng thật** — **đã xác nhận sẵn sàng hỗ trợ**, vì đây là
   yêu cầu nhẹ (không đáng kể so với việc dựng Load Balancer), không phải điểm chặn tiến độ.

---

## Tham chiếu

- [`@fortedigital/nextjs-cache-handler` — GitHub](https://github.com/fortedigital/nextjs-cache-handler)
- [Issue #110 — Next.js 16 support (DONE)](https://github.com/fortedigital/nextjs-cache-handler/issues/110)
- [Issue #152 — cacheComponents/"use cache" support (đang mở, chưa xong)](https://github.com/fortedigital/nextjs-cache-handler/issues/152)
- [`@fortedigital/nextjs-cache-handler` — npm](https://www.npmjs.com/package/@fortedigital/nextjs-cache-handler)
- `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/incrementalCacheHandlerPath.md` (`cacheHandler`, số ít)
- `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/cacheHandlers.md` (`cacheHandlers`, số nhiều)
- `node_modules/next/dist/docs/01-app/03-api-reference/01-directives/use-cache.md`,
  `use-cache-remote.md`
- `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/unstable_cache.md`
- `node_modules/next/dist/docs/01-app/02-guides/self-hosting.md` (mục "Multi-Instance Cache Coordination")
- [DEV.to — Shipping a Next.js 16 Redis cache handler](https://dev.to/_a9b502091e5f4cba28f13/filling-a-maintainers-help-needed-shipping-a-nextjs-16-redis-cache-handler-1dbe)
- [GitHub Discussion #76635 — "use cache" + custom cache handler](https://github.com/vercel/next.js/discussions/76635)
- [GitHub Discussion #82565 — function-level cache vs full-route cache, khác vòng đời](https://github.com/vercel/next.js/discussions/82565)
- [Next.js blog — Our Journey with Caching](https://nextjs.org/blog/our-journey-with-caching)
