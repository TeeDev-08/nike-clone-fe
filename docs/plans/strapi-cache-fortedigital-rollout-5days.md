# Lộ trình triển khai 4 ngày — `@fortedigital/nextjs-cache-handler`

> Dựa trên [strapi-cache-fortedigital-plan.md](strapi-cache-fortedigital-plan.md) (đọc trước file
> đó để hiểu quyết định kiến trúc, đặc biệt mục 1a). File này chỉ tập trung **làm gì mỗi ngày, test
> gì, PASS khi nào**.
>
> Cập nhật 2026-09-17: **bỏ hẳn "Data Cache (`unstable_cache`)"** khỏi lộ trình — đã tháo
> `unstable_cache` khỏi 5 hàm repository (`getHeader/getFooter/getMenus/getSettingPage/getViews`),
> chỉ dùng ISR (`generateStaticParams`+`revalidate`) làm tầng cache duy nhất. Lý do: 2 tầng cache
> độc lập (data cache + Full Route Cache) có vòng đời riêng, dễ lệch pha — xem mục 1a trong
> `strapi-cache-fortedigital-plan.md`. Lộ trình rút từ 5 ngày xuống còn 4.

## Nguyên tắc bắt buộc

**Test từng phần một, không bật nhiều phần cùng lúc.** Nếu phần trước chưa PASS hết, không sang
phần sau — tránh tình trạng lỗi chồng lỗi, không biết phần nào gây ra vấn đề. Thứ tự bắt buộc:

```
→ Ngày 1 (hạ tầng + audit)
→ Ngày 2 (render cache/ISR)
→ Ngày 3 (đồng bộ đa-instance, giả lập local)
→ Ngày 4 (xác nhận server thật + hoàn tất)
```

Mỗi bảng test có cột **Pass/Fail** — tick xong mới coi phần đó hoàn tất.

---

## Ngày 1 — Hạ tầng local + dọn dẹp trước khi cache

**Việc làm:**

1. Dựng Redis local (Docker), **kèm `maxmemory`/`allkeys-lru`** (best-practice bắt buộc cho Redis
   dùng làm cache, không xung đột với TTL — xem mục 2a trong file plan):
   `docker run -p 6379:6379 redis:7-alpine redis-server --maxmemory 256mb --maxmemory-policy allkeys-lru`
   (hoặc cấu hình tương đương trong `docker-compose` dev).
2. Cài `@fortedigital/nextjs-cache-handler` + Redis client (`redis`), pin version cụ thể trong
   `package.json` (không dùng `latest`).
3. Viết `cache-handler.mjs` (theo mẫu README thư viện, dùng `redis-strings` handler) — thêm nhánh
   `DISABLE_REDIS=true` dùng handler `local-lru` thay Redis (để `DISABLE_REDIS=true` khi build ở
   CI không có Redis reachable — xem mục 2a trong file plan).
4. Cấu hình `next.config.js`: `cacheHandler` + **`cacheMaxMemorySize: 0`** (bắt buộc, xem lưu ý #1
   trong file plan — thiếu dòng này Next vẫn giữ in-memory riêng từng process nằm trước Redis).
5. Sửa lại lỗi request "ma" rơi vào `[locale]` (Chrome DevTools `/.well-known/...`, bot quét) —
   đảm bảo `assertSupportedLocale()` chặn trước khi gọi Strapi trong `landing-data.ts`.
6. Audit `cookies()/headers()/searchParams` trong `src/app/[locale]/(landing)/**` — xác nhận
   `headers()` trong `[locale]/layout.tsx` (cho `DeviceProvider`) nằm **ngoài** phạm vi route sẽ
   cache (route đó là root layout, không phải page/layout trong `(landing)`).
7. Viết `getAllPageSlugs()` trong `viewsRepository.ts` (gọi Strapi lấy toàn bộ slug + locale) — cần
   cho `generateStaticParams` ở Ngày 2.

**Test case:**

| # | Kịch bản | Kết quả mong đợi | Pass/Fail |
|---|---|---|---|
| 1.1 | Redis local chạy, `redis-cli PING` | Trả `PONG` | ✅|
| 1.2 | Mở DevTools, F5 trang `/vi` | Không còn log lỗi `strapiHttp`/`getLayoutsByLocale` cho `/api/header`, `/api/footer` do path `.well-known` | ✅ |
| 1.3 | Grep `(landing)` tìm `cookies()/headers()/searchParams` | Không có, hoặc xác nhận rõ vị trí không ảnh hưởng | ✅ |
| 1.4 | Gọi thử `getAllPageSlugs()` (log ra kết quả) | Trả đúng danh sách slug thật từ Strapi, không lỗi | ✅ |
| 1.5 | `yarn build` với `cacheHandler`/`cacheMaxMemorySize: 0` đã cấu hình | Build sạch, không lỗi liên quan `cache-handler.mjs` | ✅ |
| 1.6 | Dừng Redis local, chạy `DISABLE_REDIS=true yarn build` | Build vẫn nhanh, không lỗi/không chờ kết nối Redis — dùng `local-lru` thay thế | ✅ |

---

## Ngày 2 — Render Cache (`generateStaticParams` + ISR) — tầng cache duy nhất

**Việc làm:**

1. Thêm `generateStaticParams` vào `[[...slug]]/page.tsx` — nhớ entry `{ slug: [] }` cho trang chủ
   mỗi locale.
2. Thêm `export const revalidate = CONFIG.CACHE_TTL_SECONDS` (900s).
3. Thêm `instrumentation.ts` gọi `registerInitialCache` (theo mẫu README thư viện) — tránh
   cold-start toàn bộ cache sau mỗi lần restart/deploy.

**Test case:**

| # | Kịch bản | Kết quả mong đợi | Pass/Fail |
|---|---|---|---|
| 2.1 | `yarn build`, kiểm tra output | Có route tĩnh cho từng slug đã khai báo, bao gồm trang chủ | ✅ |
| 2.2 | `yarn start`, gọi trang chủ lần đầu | Redis có entry route cache mới (kiểm tra qua `redis-cli KEYS`); log `strapiHttp` cho Header/Footer/Menu/Setting/Views chỉ xuất hiện đúng 1 lần | ✅ |
| 2.3 | F5 lại ngay sau đó (trong 900s) | **Không** có log `strapiHttp` mới nào — cả trang phục vụ từ Full Route Cache, không render lại, không gọi lại Strapi | ✅ |
| 2.4 | Đợi qua TTL (hoặc sửa tạm `revalidate` xuống số nhỏ để test nhanh, vd 30s), gọi lại | Lần đầu trả bản cũ ngay (không chậm), lần gọi tiếp theo (sau khi background regenerate xong) thấy bản mới + có log `strapiHttp` mới | ✅ |
| 2.5 | Gọi 1 slug **không có** trong `generateStaticParams` | Render on-demand thành công, không 404 | ✅ |
| 2.6 | Restart app (`yarn start` lại) sau khi đã có cache trong Redis | Nhờ `instrumentation.ts`, không bị cold-start toàn bộ — kiểm tra tốc độ lần gọi đầu tiên sau restart | ✅ |
| 2.7 | Dừng Redis (`docker stop`) giữa lúc app chạy, F5 trang | Ghi nhận hành vi thật (fallback render trực tiếp hay lỗi rõ ràng?) — thư viện không cam kết chính thức điều này | ✅ | khi tắt redis hiển thị lỗi server và lấy dữ liệu từ cms k cache và k bị lỗi ở trang.
| 2.8 | Redis chạy lại sau khi mất kết nối | Cache hoạt động lại bình thường, không cần restart app | ✅ |
| 2.9 | `DISABLE_REDIS=true yarn build` (build không đụng Redis) → sau đó `yarn start` **bình thường** (không set `DISABLE_REDIS`, Redis thật đang chạy) | `instrumentation.ts` chạy `registerInitialCache` thành công, đọc đúng `.next/prerender-manifest.json` (dù build đó không hề ghi Redis), Redis có đầy đủ entry ngay sau boot, trước khi có request nào — xác nhận 2 cơ chế (`DISABLE_REDIS` lúc build + `registerInitialCache` lúc boot) ghép đúng nhau | ✅ |

---

## Ngày 3 — Đồng bộ đa-instance (giả lập local bằng `docker-compose`)

**Việc làm:**

1. Viết `docker-compose.test.yml` tạm (không commit vào production config) chạy **3 container**
   app (build từ Dockerfile thật) + 1 Redis, các container không share gì ngoài Redis.
2. Không cần Load Balancer thật — gọi trực tiếp từng container qua port riêng.

**Test case — đây là phần quan trọng nhất, xác nhận đúng lý do chọn phương án này:**

| # | Kịch bản | Kết quả mong đợi | Pass/Fail |
|---|---|---|---|
| 3.1 | Cả 3 container khởi động, cùng trỏ 1 Redis | Cả 3 boot thành công, không lỗi kết nối Redis | ✅ |
| 3.2 | Gọi trang chủ vào **Node 1** lần đầu (cache miss) | Node 1 render + fetch Strapi, ghi Full Route Cache vào Redis | ✅ |
| 3.3 | Gọi ngay trang chủ vào **Node 2, Node 3** (chưa từng có traffic riêng) | **Cả 2 node đều trả đúng dữ liệu đã cache** (đọc từ Redis, không tự render/gọi lại Strapi) — đây là bằng chứng cốt lõi cho việc chọn phương án này | ✅ |
| 3.4 | Sửa nội dung ở Strapi (hoặc mock), đợi cache hết hạn, gọi vào Node 2 để trigger regenerate | Node 2 ghi bản mới vào Redis | ✅ |
| 3.5 | Gọi ngay vào Node 1, Node 3 (không đợi TTL riêng của chúng) | **Cả Node 1 và Node 3 đều thấy bản mới ngay** — xác nhận không còn hiện tượng "1 node cũ, 2 node mới" | ✅ |
| 3.6 | Dừng Redis giữa lúc 3 container đang chạy | Ghi nhận hành vi thật của cả 3 (crash hay fallback) — nếu crash, cần bổ sung xử lý lỗi trước khi lên production | ✅ |

---

## Ngày 4 — Xác nhận trên hạ tầng thật + hoàn tất

**Việc làm (cần DevOps hỗ trợ thêm Redis vào hạ tầng thật — đã xác nhận sẵn sàng, xem mục 6 trong
file plan):**

1. Deploy Redis vào 1 trong 3 server thật (hoặc máy riêng, tuỳ quyết định DevOps).
2. Deploy code lên staging (đúng `Dockerfile`/`docker-compose.pm2.yml` thật, không phải file test
   tạm ở Ngày 3).
3. Cập nhật tài liệu kiến trúc dự án (routing/data flow/cache) theo rule "Documentation upkeep" —
   ghi lại cache handler mới, cách hoạt động, vị trí cấu hình.

**Test case:**

| # | Kịch bản | Kết quả mong đợi | Pass/Fail |
|---|---|---|---|
| 4.1 | Gọi trực tiếp từng node thật (không qua LB, dùng IP/port riêng — theo cách đã thống nhất trước đó) | Cả 3 node cùng trả dữ liệu nhất quán | ☐ |
| 4.2 | Sửa nội dung thật trên Strapi, đợi cache hết hạn tự nhiên (15 phút, không rút ngắn), gọi vào 1 node | Node đó tự regenerate, ghi Redis | ☐ |
| 4.3 | Gọi ngay 2 node còn lại | Cả 2 thấy bản mới ngay, không cần đợi 15 phút riêng của chúng | ☐ |
| 4.4 | `yarn check` (lint + typecheck + build) trên code cuối cùng | Sạch, không lỗi | ☐ |
| 4.5 | Redeploy 1 lần (mô phỏng deploy thật) | Cache trong Redis không mất (khác với ISR filesystem cũ) — xác nhận lợi ích so với phương án ISR-thuần trước đó | ☐ |

**Kết luận cuối cùng:** nếu 4.1-4.3 PASS → xác nhận đã giải quyết đúng vấn đề gốc (đa-container
không đồng bộ) đúng như mục tiêu chọn phương án này. Tổng hợp báo cáo ngắn gửi lead, đính kèm câu
trả lời cho 2 câu hỏi đã chốt trong file plan (mục 6).

---

## Bổ sung — `POST /api/cache/purge` (xoá sạch cache thủ công không cần SSH)

> Thêm sau Ngày 4, phát sinh từ nhu cầu reset cache sau deploy mà không cần vào server truy cập
> Redis trực tiếp. Chi tiết cơ chế xem
> [docs/guidelines/strapi-webhook-revalidate.md](../guidelines/strapi-webhook-revalidate.md) (mục
> "Xoá sạch toàn bộ cache thủ công"). Dùng chung secret với webhook revalidate
> (`STRAPI_WEBHOOK_REVALIDATE_SECRET`), gửi qua header `x-revalidate-secret`.

**Việc làm:**

1. `src/app/api/cache/purge/route.ts` — `POST`, check `CACHE_PURGE_ENABLED` (404 nếu tắt), check
   header `x-revalidate-secret` (401 nếu sai), gọi `revalidatePath('/', 'layout')` **và** 4 lệnh
   `revalidatePath()` riêng cho các route nằm ngoài subtree `[locale]` (không có `app/layout.tsx`
   thật ở root — `[locale]/layout.tsx` chỉ là layout của nhánh `[locale]`, không phủ route anh em):
   `/manifest.webmanifest`, `/sitemap.xml`, `/robots.txt`, `/llms.txt`.
2. `public/env.js` — commit sẵn 1 bản rỗng thật (`window.__ENV__={};`), bỏ khỏi `.gitignore`, xoá
   `.dockerignore` — tránh bug request `/env.js` rơi vào catch-all `[locale]/[[...slug]]` (đọc nhầm
   `locale="env.js"`) và bị cache thành 1 "trang" trong Redis khi chạy `yarn start` tay (không qua
   Docker, file chưa từng tồn tại).

**Test case:**

| # | Kịch bản | Kết quả mong đợi | Pass/Fail |
|---|---|---|---|
| C1 | `docker exec dev-redis redis-cli FLUSHALL`, sau đó `yarn build && yarn start`, gọi `/vi`, `/manifest.webmanifest` | Redis có key cho cả 2 route (kiểm tra `redis-cli KEYS "*"`) | ✅ |
| C2 | `curl -s http://localhost:3000/env.js` | Trả `200`, nội dung `window.__ENV__={};` (hoặc có giá trị nếu chạy qua Docker) — **không** phải HTML | ✅ |
| C3 | Sau C1/C2, `redis-cli KEYS "*"` | **Không** có key `/env.js` — xác nhận request `/env.js` được phục vụ như static file, không lọt vào catch-all `[locale]` | ✅ |
| C4 | Gọi `POST /api/cache/purge` thiếu header hoặc sai `x-revalidate-secret` | Trả `401`, cache trong Redis không đổi | ✅ |
| C5 | Gọi `POST /api/cache/purge` đúng secret (khi Redis đang có `/vi`, `/manifest.webmanifest`, `/sitemap.xml`, `/robots.txt`, `/llms.txt`) | Trả `200`; `redis-cli KEYS "*"` sau đó **chỉ còn** 3 key nội bộ của cache handler (`__revalidated_tags__`, `__sharedTags__`, `__sharedTagsTtl__`) — không còn key route nào | ✅ |
| C6 | Set `CACHE_PURGE_ENABLED=false`, gọi lại `POST /api/cache/purge` | Trả `404` | ✅ |

**Lỗi thật đã gặp khi test lần đầu (đã fix, các case trên dùng để chặn tái phát):**
- Purge chỉ xoá được page trong `[locale]`, không xoá `/manifest.webmanifest` và các route tĩnh
  khác cùng cấp — nguyên nhân: `revalidatePath('/', 'layout')` chỉ phủ subtree có layout thật, dự án
  này không có `app/layout.tsx` ở root nên `manifest.ts`/`sitemap.ts`/`robots.ts`/`llms.txt` nằm
  ngoài phạm vi đó.
- `/env.js` xuất hiện như 1 route cache trong Redis khi test bằng `yarn start` tay (không qua
  Docker) — vì file chưa tồn tại thật (từng bị `.gitignore`), request rơi vào catch-all.
