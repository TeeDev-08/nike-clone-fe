# Báo cáo kỹ thuật: Chiến lược Cache cho Landing Page (Next.js 16 + Strapi v5)

> Trạng thái: đề xuất kỹ thuật dựa trên phân tích docs chính thức + case study thực tế, **chưa triển khai/chưa load-test**.
> Ngày viết: 2026-09-15.
> Phạm vi: landing page `(landing)` route group — Header/Footer/Menu/SettingPage (Single Type) + Page (Collection Type, chứa `dynamicZone` section).

---

## 1. Bối cảnh & vấn đề hiện tại

**Kiến trúc deploy:**

```
[Load Balancer]
   /    |    \
[Node1][Node2][Node3]   <- 3 container Docker riêng biệt, mỗi container build .next độc lập
   |     |      |
PM2 cluster (2 worker/container)
```

→ Tổng cộng **6 process Node.js độc lập** (mỗi container có 2 worker chia sẻ filesystem trong container đó, nhưng không chia sẻ memory; 3 container hoàn toàn tách biệt cả filesystem lẫn memory).

**Vấn đề cụ thể:**

1. Mỗi lần user chuyển trang, layout `(landing)` gọi lại 4 API Strapi (Header/Footer/Menu/SettingPage) từ đầu — không cache, tải không cần thiết lên Strapi.
2. Mỗi request vẫn chạy lại toàn bộ cây React Server Component (CPU cost), dù data có cache hay không.
3. Nếu thêm cache, phải đảm bảo cả 6 process đồng bộ khi Strapi cập nhật nội dung — không phải bài toán 1 process.

**Mục tiêu:** giảm tải Strapi, tăng tốc độ phản hồi, tăng khả năng chịu tải khi nhiều user truy cập đồng thời.

---

## 2. Phân loại cache trong Next.js (không dùng `cacheComponents`)

| Loại | Cơ chế | Phạm vi | Áp dụng cho dự án này |
|---|---|---|---|
| Request Memoization | `React.cache()` / fetch dedupe | Trong 1 request | Đã có sẵn (`React.cache()` trong `landing-data.ts`), không cần sửa |
| Data Cache (I/O) | `fetch({cache:'force-cache'})`, `unstable_cache`, hoặc Redis tự viết | Qua nhiều request, per-instance mặc định | → Layer 1 (Redis DIY) |
| Full Route Cache (Shell/DOM) | `generateStaticParams` + `export const revalidate` (ISR) | Qua nhiều request, per-instance mặc định | → Layer 2 (ISR cổ điển) |
| Router Cache | Client-side (browser) | Không liên quan server | Không cần can thiệp |
| CDN Cache | `Cache-Control` header, hạ tầng ngoài Next.js | Tập trung 1 nơi nếu có CDN | → Layer 4 (đề xuất tương lai, chưa cần ngay) |

---

## 3. Giải pháp theo từng layer

### Layer 1 — I/O Cache (Redis DIY, không dùng `'use cache'`/`cacheComponents`)

**Mô tả**: bọc trực tiếp các hàm repository (`getHeader`, `getFooter`, `getMenus`, `getSettingPage`, `getViews`) bằng Redis get/set thủ công, TTL dài (1-7 ngày) làm lưới an toàn, invalidate tức thời qua `redis.del()`/`redis.set()` khi webhook Strapi bắn tới.

```ts
// lib/redis-cache.ts
export async function getOrSetCache<T>(
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>
): Promise<T> {
  const cached = await redis.get(key)
  if (cached) return JSON.parse(cached)
  const data = await fetcher()
  await redis.set(key, JSON.stringify(data), 'EX', ttlSeconds)
  return data
}

// headerRepository.ts
export const getHeader = (locale: string) =>
  getOrSetCache(`layout:header:${locale}`, 60 * 60 * 24, () =>
    strapiHttp.execute(...).then(res => res.data) // LƯU Ý: lấy res.data, không trả nguyên axios response
  )
```

| Tiêu chí | Đánh giá |
|---|---|
| % cải thiện (giảm request tới Strapi) | **~85-95%** — hầu như mọi lượt chuyển trang không còn gọi Strapi, chỉ gọi lại khi cache miss/hết TTL |
| % khả năng thành công | **90%** — pattern đơn giản, đã kiểm chứng rộng rãi trong ngành, rủi ro thấp |
| Độ khó triển khai | **Thấp** — 1 hàm wrapper dùng lại cho 5 repository, không đổi kiến trúc hiện có |
| Rủi ro còn lại | Chưa xử lý thundering herd khi nhiều request cùng miss cache lúc TTL hết hạn đồng loạt (khuyến nghị thêm `SET NX` lock nếu traffic cao) |

**Test case:**

| # | Kịch bản | Kết quả mong đợi |
|---|---|---|
| 1.1 | Gọi `getHeader('vi')` lần đầu (cache miss) | Có 1 lượt gọi Strapi, dữ liệu trả về đúng, Redis có key `layout:header:vi` |
| 1.2 | Gọi lại `getHeader('vi')` trong TTL | Không gọi Strapi, trả từ Redis (dùng `NEXT_PRIVATE_DEBUG_CACHE=1` hoặc log thủ công để xác nhận) |
| 1.3 | Xoá key Redis (`redis.del`), gọi lại | Gọi lại Strapi, set lại cache mới |
| 1.4 | Gọi đồng thời 50 request cùng lúc khi cache đang miss | Kiểm tra số lượt gọi thật sự tới Strapi (nếu > 1 → cần thêm lock) |
| 1.5 | Strapi trả lỗi (500/timeout) khi đang fetch để set cache | Không cache giá trị lỗi/rỗng vào Redis, request vẫn nhận lỗi rõ ràng |
| 1.6 | Kiểm tra response Strapi qua axios có phải plain object không | `typeof JSON.parse(JSON.stringify(data)) === typeof data` không mất field |

---

### Layer 2 — Render/Shell Cache (ISR cổ điển: `generateStaticParams` + `revalidate`)

**Mô tả**: không bật `cacheComponents`. Dùng route segment config kinh điển (tương đương `getStaticPaths`/`getStaticProps` bên Pages Router) để cache toàn bộ HTML/RSC output, bỏ qua hoàn toàn việc render lại React mỗi request khi cache hit.

```ts
// app/[locale]/(landing)/[...slug]/page.tsx
export async function generateStaticParams() {
  const pages = await getAllPageSlugs() // gọi Strapi lấy danh sách slug lúc build
  return pages.map(p => ({ slug: p.slug, locale: p.locale }))
}

export const revalidate = 60 // lưới an toàn thời gian — KHÔNG phải cơ chế đảm bảo đúng dữ liệu (xem Layer 3)
```

| Tiêu chí | Đánh giá |
|---|---|
| % cải thiện (giảm CPU render/request, tăng khả năng chịu tải đồng thời) | **~70-80%** cho các trang cache hit — đây là lever chính cho mục tiêu "chịu tải cao" |
| % khả năng thành công | **80%** — cơ chế ổn định 10+ năm, nhưng cần xác nhận hạ tầng Docker hỗ trợ đúng (xem rủi ro) |
| Độ khó triển khai | **Trung bình** — cần audit lại toàn bộ landing page có dùng `cookies()/headers()/searchParams` không (nếu có, phải tách ra ngoài hoặc bọc `<Suspense>`) |
| Rủi ro còn lại | (a) Chưa xác nhận Dockerfile có copy `.next/cache` vào `output: 'standalone'` không — thiếu bước này = mất cache mỗi lần deploy; (b) `generateStaticParams` không chạy lại khi ISR revalidate — slug mới thêm sau build cần `dynamicParams: true` (mặc định) để render on-demand |

**Test case:**

| # | Kịch bản | Kết quả mong đợi |
|---|---|---|
| 2.1 | `next build` xong, kiểm tra `.next/server/app` | Có sẵn file HTML tĩnh cho từng slug đã khai báo trong `generateStaticParams` |
| 2.2 | Deploy container mới, gọi 1 trang tĩnh lần đầu | Response tới trong vài chục ms (không phải render lúc runtime), kiểm tra header `x-nextjs-cache: HIT` hoặc tương đương |
| 2.3 | Đợi qua `revalidate` (60s), gọi lại trang | Lần đầu vẫn trả bản cũ ngay (stale), request tiếp theo mới thấy bản mới (đúng stale-while-revalidate) |
| 2.4 | Truy cập 1 slug **không** có trong `generateStaticParams` (page mới tạo sau build) | Render on-demand thành công (không 404), lần sau load nhanh vì đã cache |
| 2.5 | Build lại image, deploy mới, kiểm tra `.next/cache` trong container | Xác nhận có tồn tại (nếu rỗng = Dockerfile thiếu bước copy, cần báo DevOps sửa) |
| 2.6 | Grep toàn bộ `(landing)` layout/page tìm `cookies()`/`headers()`/`useSearchParams` | Không có, hoặc nếu có thì đã tách đúng ra ngoài scope cache |

---

### Layer 3 — Đồng bộ đa-instance (Redis Pub/Sub broadcast)

**Mô tả**: giải quyết vấn đề "webhook chỉ chạm 1/6 process". Dựa theo pattern **chính Strapi.io đã dùng** cho đúng bài toán này (Next.js + Strapi + nhiều replica sau Load Balancer).

```ts
// instrumentation.ts (chạy 1 lần khi mỗi process khởi động)
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { createClient } = await import('redis')
    const sub = createClient({ url: process.env.REDIS_URL })
    await sub.connect()
    await sub.subscribe('revalidate-channel', (message) => {
      const { path } = JSON.parse(message)
      // gọi hàm revalidate nội bộ của Next (qua import trực tiếp, không qua HTTP)
      import('next/cache').then(({ revalidatePath }) => revalidatePath(path))
    })
  }
}
```

```ts
// app/api/revalidate/route.ts — webhook handler
export async function POST(req: NextRequest) {
  // ...xác thực secret...
  const { path, redisKey, freshData } = await buildRevalidatePayload(req)

  await redis.set(redisKey, JSON.stringify(freshData), 'EX', ttl) // Layer 1: ghi đè ngay, đúng dữ liệu tức thời
  await redis.publish('revalidate-channel', JSON.stringify({ path })) // Layer 3: báo cho cả 6 process

  return NextResponse.json({ revalidated: true })
}
```

| Tiêu chí | Đánh giá |
|---|---|
| % giải quyết vấn đề đồng bộ (không phải % tốc độ) | **~90%** nếu Redis Pub/Sub hoạt động ổn định |
| % khả năng thành công | **65-75%** — đúng hướng theo case study thực tế, nhưng **chưa test trên chính hạ tầng của bạn** (Next 16 + `output: standalone` + `instrumentation.ts`) |
| Độ khó triển khai | **Trung bình-Cao** — cần viết + test kỹ `instrumentation.ts`, xử lý reconnect khi Redis rớt kết nối |
| Rủi ro còn lại | (a) Nguồn tham khảo (Strapi.io) dùng Next 13/Pages Router, ghi nhận `instrumentation.ts` từng lỗi ở Docker standalone thời điểm đó — **cần tự kiểm chứng lại trên Next 16**; (b) 6 process × 1 kết nối subscribe = theo dõi connection pool Redis; (c) nếu Redis mất kết nối, tự động fallback về TTL 60s của Layer 2 (chấp nhận được, cần tài liệu hoá cho team vận hành) |

**Test case:**

| # | Kịch bản | Kết quả mong đợi |
|---|---|---|
| 3.1 | Khởi động 1 container ở local, kiểm tra log | `instrumentation.ts` chạy, kết nối Redis subscribe thành công, không lỗi |
| 3.2 | Publish message giả lập lên channel | Process nhận được, gọi đúng `revalidatePath`, log xác nhận |
| 3.3 | Giả lập 3 container (docker-compose 3 replica cùng trỏ 1 Redis) | Bắn 1 webhook → xác nhận **cả 3** container đều regenerate, không chỉ 1 |
| 3.4 | Ngắt kết nối Redis giữa chừng (kill Redis container) | Process không crash, chỉ mất khả năng nhận broadcast, tự fallback theo TTL revalidate |
| 3.5 | Redis reconnect sau khi mất kết nối | Subscriber tự động re-subscribe, tiếp tục nhận message bình thường |
| 3.6 | Deploy image mới (build lại `output: standalone`) | `instrumentation.ts` vẫn chạy đúng trong môi trường standalone, không bị Next 16 tối ưu/loại bỏ code |
| 3.7 | Đo thời gian từ lúc publish tới lúc cả 6 process hoàn tất `revalidatePath` | Ghi nhận latency thực tế (kỳ vọng dưới 1-2 giây) |

---

### Layer 4 — CDN/Edge Cache (đề xuất tương lai, chưa cần triển khai ngay)

**Mô tả**: đặt Cloudflare/Fastly/Nginx `proxy_cache` trước Load Balancer. Cache-hit không chạm tới 6 process, purge qua 1 API call duy nhất.

| Tiêu chí | Đánh giá |
|---|---|
| % cải thiện thêm (khả năng chịu tải đồng thời) | **+10-15%** so với chỉ dùng layer 1-3 — đây là lever lớn nhất cho traffic spike (ads, viral) |
| % khả năng thành công | **70%** — phụ thuộc việc audit kỹ `Cache-Control` header, đảm bảo không cache nhầm phần cá nhân hoá (hiện tại landing page không có nên rủi ro thấp) |
| Độ khó triển khai | **Trung bình** — chủ yếu là cấu hình hạ tầng, không đổi code Next.js nhiều |
| Khi nào nên làm | Sau khi layer 1-3 đã chạy ổn định + có nhu cầu thực tế (traffic cao điểm, campaign) |

---

## 4. Vì sao KHÔNG dùng `cacheHandler`/`cacheHandlers`/`cacheComponents`/`'use cache'` thay cho DIY Redis

Đây là quyết định kiến trúc quan trọng nhất của báo cáo — cần ghi lại đầy đủ lý do để không phải giải thích lại, và để người review sau này (hoặc chính bạn 6 tháng nữa) hiểu đây là lựa chọn có cân nhắc, không phải "ngại học cái mới".

### 4.1. Vì sao không bật `cacheComponents: true` + `'use cache'` / `'use cache: remote'`

| Lý do | Chi tiết |
|---|---|
| **Rủi ro toàn app, không cục bộ được** | Bật `cacheComponents` đổi hành vi mặc định của **toàn bộ ứng dụng** thành "dynamic by default" — bất kỳ Server Component nào đọc data không nằm trong `'use cache'`/`<Suspense>` sẽ **fail ngay ở build/dev**, không phải warning. Với app đã chạy production (không phải project mới), phải audit lại toàn bộ codebase trước khi bật, không thể bật thử nghiệm chỉ cho landing page. |
| **`'use cache: remote'` không giải quyết được đa-instance nếu không bật flag global trước** | Muốn cache chia sẻ giữa các instance qua `'use cache: remote'`, bắt buộc phải bật `cacheComponents: true` trước — không có đường tắt để dùng riêng `use cache: remote` mà né được rủi ro ở trên. |
| **Hệ sinh thái còn non, ghi nhận vấn đề thực tế khi tự viết `cacheHandlers` cho Redis** | Một dev viết cache handler Redis cho `'use cache'` gặp hàng loạt vấn đề: biến môi trường bị bake cứng lúc build (Docker) khiến toggle runtime vô nghĩa, phải dùng Lua script để đảm bảo atomic SET+tag, phải tự viết single-flight lock chống nhiều instance cùng revalidate 1 lúc, và unit test thông thường không phát hiện được lỗi — phải test tích hợp với Redis thật. ([DEV.to](https://dev.to/_a9b502091e5f4cba28f13/filling-a-maintainers-help-needed-shipping-a-nextjs-16-redis-cache-handler-1dbe)) |
| **Gap đã được cộng đồng report từ lâu, chưa có câu trả lời chính thức rõ ràng** | Thảo luận công khai trên repo Next.js hỏi về việc `'use cache'` tương tác với custom cache handler trong môi trường phân tán vẫn còn treo, chưa có hướng dẫn chính thức đầy đủ. ([GitHub Discussion #76635](https://github.com/vercel/next.js/discussions/76635)) |
| **Ràng buộc serialization dễ gây lỗi runtime âm thầm** | Return value của hàm `'use cache'` bắt buộc phải serializable (plain object/array/primitive) — response gốc của axios (`AxiosResponse`) là class instance, nếu quên `.then(res => res.data)` sẽ lỗi ngay khi cache, hoặc tệ hơn là lỗi không rõ ràng tuỳ cách dùng. Rủi ro này tồn tại nhưng không hiển nhiên, dễ bị bỏ sót lúc code review. |
| **Chi phí hạ tầng + độ trễ mạng cho `'use cache: remote'`** | Docs chính thức xác nhận `'use cache: remote'` tốn thêm chi phí hạ tầng (lưu trữ) và độ trễ network mỗi lần lookup cache — không miễn phí như tưởng. |
| **Đổi lại không giải quyết trọn vẹn vấn đề đa-instance ngay cả khi làm đúng** | Kể cả dùng `cacheHandlers` (Redis) đúng chuẩn, vẫn cần tự implement thêm `refreshTags()` để đồng bộ tag giữa các instance — độ phức tạp vận hành không hề thấp hơn phương án DIY, trong khi rủi ro lại cao hơn (phụ thuộc API nội bộ Next.js còn mới, dễ đổi giữa các minor version). |

### 4.2. Vì sao không dùng `cacheHandler` (số ít, cho ISR/Full Route Cache) thay cho Redis Pub/Sub tự viết

`cacheHandler` (số ít, khác `cacheHandlers` số nhiều ở trên) là cơ chế **ổn định, trưởng thành hơn nhiều** (có từ Next 12+, có ví dụ Redis chính thức: [examples/cache-handler-redis](https://github.com/vercel/next.js/tree/canary/examples/cache-handler-redis)) — không bị loại vì "chưa chín" như `cacheHandlers`, mà vì lý do thực dụng khác:

| Lý do | Chi tiết |
|---|---|
| **Vẫn phải tự viết thêm `refreshTags()` để hết đa-instance** | Dùng `cacheHandler` + Redis mới chỉ giải quyết phần *lưu trữ chung*; muốn `revalidateTag()`/`revalidatePath()` lan toả đúng tới cả 6 process vẫn phải tự implement `refreshTags()` — tức là vẫn phải viết code đồng bộ thủ công, không có gì "miễn phí" hơn so với tự viết Pub/Sub. |
| **Phải học 1 interface nội bộ mới (`get/set/refreshTags/getExpiration/updateTags`, xử lý `ReadableStream`)** | Trong khi Redis Pub/Sub (get/set/publish/subscribe) là pattern team đã quen thuộc và đã tự tay viết cho Layer 1 — tái dùng đúng bộ kỹ năng sẵn có, giảm bề mặt phải học mới, giảm rủi ro thao tác sai 1 interface lạ. |
| **Đã có tiền lệ thực chiến đúng bài toán Next.js + Strapi + multi-replica dùng Pub/Sub, không dùng `cacheHandler`** | Chính đội ngũ Strapi.io khi gặp bài toán y hệt (3 pod K8s sau LB) cũng **không** chọn `cacheHandler`, mà dùng Redis Pub/Sub — vì tại thời điểm đó `cacheHandler` chỉ cover Data Cache, không cover được việc reset Full Route Cache theo đúng cách họ cần. Dù Next 16 đã cải thiện phạm vi `cacheHandler`, hướng Pub/Sub vẫn là lựa chọn ít rủi ro hơn cho đúng stack hiện tại (đã có Redis, đã quen pattern get/set/pub/sub). ([Strapi.io blog](https://strapi.io/blog/fixing-isr-revalidation-across-kubernetes-replicas-on-strapi)) |
| **Ràng buộc chặt vào API nội bộ Next.js** | `cacheHandler` là điểm nối trực tiếp vào cơ chế cache lõi của Next.js — nếu Next.js đổi cách hoạt động interface này ở version sau (đã từng đổi tên/gộp giữa `incrementalCacheHandlerPath` → `cacheHandler` → thêm `cacheHandlers`), code phải sửa theo. Redis Pub/Sub tự viết là code của riêng dự án, độc lập với thay đổi nội bộ của framework. |

### 4.3. Kết luận quyết định

**Cả 2 cơ chế mới của Next.js (`cacheComponents`/`'use cache'` và `cacheHandler`) đều không loại bỏ được việc phải tự tay code đồng bộ đa-instance**, trong khi `cacheComponents` còn kéo theo rủi ro toàn app không cần thiết ở giai đoạn này. Vậy nên chọn phương án ít rủi ro nhất, tái dùng hạ tầng (Redis) và kỹ năng (get/set/pub-sub) đã có sẵn, thay vì học thêm 1 interface framework còn đang hoàn thiện để rồi vẫn phải tự viết phần khó nhất (đồng bộ đa-instance) y như cách DIY.

---

## 5. Bảng tổng hợp mức độ tối ưu theo mục tiêu

| Mục tiêu | Chỉ Layer 1 | + Layer 2 | + Layer 3 | + Layer 4 |
|---|---|---|---|---|
| Giảm tải Strapi | 85% | 90% | 90% | 95% |
| Giảm CPU render/request | 0% | 75% | 75% | 85% |
| Dữ liệu đúng khi CMS update (đa-instance) | Không đảm bảo | Không đảm bảo | **Đảm bảo** | Đảm bảo |
| Chịu tải nhiều user đồng thời | 20% | 70% | 70% | **90%** |

→ **Layer 1+2+3 đạt khoảng 80-85% mục tiêu tổng thể** — đủ cho giai đoạn hiện tại. Layer 4 là bước mở rộng khi có nhu cầu traffic cao hơn nữa.

---

## 6. Roadmap triển khai đề xuất

| Giai đoạn | Nội dung | Điều kiện tiên quyết |
|---|---|---|
| 1 | Layer 1 (Redis DIY) — rủi ro thấp nhất, làm trước | Có Redis instance sẵn sàng, network 3 container reach được Redis |
| 2 | Layer 2 (ISR cổ điển) — audit `cookies/headers/searchParams` trong landing page trước | Xác nhận Dockerfile copy đúng `.next/cache` |
| 3 | Test riêng Layer 3 ở staging (docker-compose 3 replica giả lập) trước khi lên production | Layer 1+2 đã chạy ổn định tối thiểu 1 tuần |
| 4 | Load test toàn bộ (k6/Artillery) mô phỏng traffic thật trước khi công bố "xong" | Giai đoạn 1-3 hoàn tất |
| 5 (tương lai) | Đánh giá thêm Layer 4 (CDN) nếu traffic thực tế vượt ngưỡng | Có số liệu traffic thật từ production |

---

## 7. Tài liệu tham khảo (để đối chiếu khi triển khai)

**Next.js official docs:**
- [Caching (Previous Model — không dùng Cache Components)](https://nextjs.org/docs/app/guides/caching-without-cache-components)
- [Incremental Static Regeneration (ISR)](https://nextjs.org/docs/app/guides/incremental-static-regeneration)
- [generateStaticParams](https://nextjs.org/docs/app/api-reference/functions/generate-static-params)
- [dynamicParams](https://nextjs.org/docs/app/api-reference/file-conventions/route-segment-config/dynamicParams)
- [revalidatePath](https://nextjs.org/docs/app/api-reference/functions/revalidatePath)
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag)
- [Self-Hosting Guide (Multi-Instance Cache Coordination)](https://nextjs.org/docs/app/guides/self-hosting)
- [cacheHandlers config](https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheHandlers)
- [use cache directive](https://nextjs.org/docs/app/api-reference/directives/use-cache)
- [use cache: remote directive](https://nextjs.org/docs/app/api-reference/directives/use-cache-remote)
- [Migrating to Cache Components](https://nextjs.org/docs/app/guides/migrating-to-cache-components)
- [Upgrading to Version 16](https://nextjs.org/docs/app/guides/upgrading/version-16)
- [CDN Caching](https://nextjs.org/docs/app/guides/cdn-caching)

**Case study / cộng đồng (đúng bài toán multi-instance + Strapi):**
- [Strapi.io — Fixing Next.js ISR Revalidation Across Kubernetes Replicas](https://strapi.io/blog/fixing-isr-revalidation-across-kubernetes-replicas-on-strapi) — nguồn gốc pattern Redis Pub/Sub ở Layer 3
- [The Consistency Gap: Unifying Distributed ISR Caching in Self-Hosted Next.js](https://azguards.com/frontend-development/frontend-architecture/the-consistency-gap-unifying-distributed-isr-caching-in-self-hosted-next-js/)
- [The Complete Guide to Self-Hosting Next.js at Scale](https://dlhck.com/thoughts/the-complete-guide-to-self-hosting-nextjs-at-scale)
- [DEV.to — Shipping a Next.js 16 Redis cache handler](https://dev.to/_a9b502091e5f4cba28f13/filling-a-maintainers-help-needed-shipping-a-nextjs-16-redis-cache-handler-1dbe)
- [DEV.to — Using Redis for shared ISR cache in Next.js apps](https://dev.to/better-salmon/using-the-redis-for-shared-isr-cache-in-nextjs-apps-5gc3)
- [GitHub Discussion #76635 — "use cache" interaction with custom cache handlers](https://github.com/vercel/next.js/discussions/76635)
- [GitHub Discussion #19589 — Shared ISR cache](https://github.com/vercel/next.js/discussions/19589)
- [GitHub Discussion #34517 — Shared ISR storage and revalidation of multiple instances](https://github.com/vercel/next.js/discussions/34517)
- [GitHub Discussion #38858 — Self-hosting ISR with K8s and Docker](https://github.com/vercel/next.js/discussions/38858)
- [next-shared-cache — thư viện cache-handler Redis cho self-host multi-instance](https://github.com/caching-tools/next-shared-cache)
- [Next.js official Redis cache-handler example](https://github.com/vercel/next.js/tree/canary/examples/cache-handler-redis)
- [use cache vs unstable_cache in Next.js 16](https://www.salmanizhar.com/blog/use-cache-vs-unstable-cache)

> **Lưu ý về độ tin cậy nguồn**: các bài blog cộng đồng (DEV.to, azguards, dlhck) là kinh nghiệm thực chiến, không phải tài liệu chính thức — dùng để tham khảo hướng giải quyết, nhưng **luôn đối chiếu lại với docs chính thức + tự test trên đúng phiên bản Next.js 16 và hạ tầng của dự án** trước khi áp dụng, vì một số bài (đặc biệt bài Strapi.io) viết cho Next.js 13/Pages Router — hành vi có thể đã đổi ở Next 16/App Router.

---

## 8. Checklist trước khi báo cáo "hoàn thành"

- [ ] Layer 1: code xong, unit test 1.1-1.6 pass
- [ ] Layer 2: audit xong `cookies/headers/searchParams`, test 2.1-2.6 pass, xác nhận Dockerfile
- [ ] Layer 3: test 3.1-3.7 pass trên môi trường giả lập 3 replica
- [ ] Load test toàn bộ ở staging với traffic giả lập tương đương kỳ vọng thực tế
- [ ] Đo lường trước/sau: số request tới Strapi, thời gian phản hồi trung bình (p50/p95), CPU/RAM 6 process
- [ ] Tài liệu hoá quy trình vận hành cho content editor (thời gian tối đa để thấy nội dung mới, cách force-refresh thủ công nếu cần)