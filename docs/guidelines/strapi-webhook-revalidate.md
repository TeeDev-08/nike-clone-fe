# Webhook Strapi → On-demand Revalidate

> Bổ sung cho [strapi-cache-fortedigital-plan.md](strapi-cache-fortedigital-plan.md) — đọc file đó
> trước để hiểu cơ chế cache Redis/ISR nền tảng. File này chỉ tập trung tầng "báo cho cache biết
> khi nào cũ" chủ động (event-driven), thay vì chỉ chờ TTL 900s.

## Vì sao cần thêm tầng này

TTL 900s (`revalidate` ở [page.tsx](../../src/app/[locale]/(landing)/[[...slug]]/page.tsx)) đã đảm
bảo cache không bao giờ cũ quá 15 phút — đúng yêu cầu ban đầu của lead. Webhook chỉ là **tối ưu
thêm**: khi content-editor sửa ở Strapi, trang liên quan được đánh dấu cũ ngay, người dùng không
phải chờ tới hết 15 phút mới thấy bản mới. TTL 900s vẫn là lưới an toàn cuối cùng — nếu webhook bị
Strapi gửi lỗi (không có cơ chế retry mặc định), cache vẫn tự làm mới đúng hạn như cũ.

## Cơ chế: vì sao chỉ cần `revalidatePath()`, không cần sửa tầng data-fetch

`revalidatePath(path)` dựa trên **"soft tag"** — Next.js tự gắn tag theo path cho mọi route
(`_N_T_/vi/trang-chu`, ...), không cần `strapiHttp` tự thêm `next: {tags}`. Trace source
`@fortedigital/nextjs-cache-handler` (`redis-strings.js`):

- Mỗi cache entry trong Redis có "ngày sinh" (`lastModified`) + các soft tag đi kèm.
- Redis giữ 1 hash dùng chung (`revalidatedTagsKey`) ghi "tag nào, lần cuối bị đánh dấu cũ lúc
  nào".
- `get()` mỗi lần đọc so tag của entry với hash này — tag mới hơn `lastModified` → coi là cũ, xoá.
- `revalidatePath()` → `revalidateTag(soft tag)` → **ghi vào hash NGAY LẬP TỨC + `unlink` (xoá)
  luôn các key Redis đã biết thuộc tag đó** — không phải chỉ đánh dấu, xoá thật ngay lúc gọi.
- Vì Redis dùng chung cho cả 6 process (3 node × 2 PM2 worker), gọi ở process nào cũng có hiệu lực
  với cả 6 — không cần Pub/Sub hay gọi lặp lại cho từng process (khác hẳn case Pages Router +
  in-memory LRU riêng pod mà Strapi tự gặp phải, xem mục "Nguồn tham khảo").

## Vì sao KHÔNG dùng `revalidatePath('/', 'layout')` hay path route-group

Ở quy mô dự án hiện tại (~20 trang × 2 locale = ~40 route tĩnh):

- `revalidatePath('/', 'layout')` xoá sạch toàn bộ, kể cả locale không liên quan (sửa Header tiếng
  Việt cũng xoá luôn cache `/en/*`) — người dùng ghé `/en/*` ngay sau đó bị vạ lây, phải chờ render
  lại dù nội dung không đổi.
- `revalidatePath('/{locale}/(landing)', 'layout')` (nhắm đúng layout chứa Header/Footer) chính
  xác hơn nhưng **chưa được Next.js docs xác nhận rõ** cho trường hợp route-group không có
  `page.tsx` riêng ở đúng segment — rủi ro sai path, im lặng không có gì bị xoá.

**Giải pháp đã chọn:** tái dùng `getAllPageSlugs()` (đã có sẵn, dùng cho `generateStaticParams`),
lặp qua danh sách slug thật của đúng 1 locale, gọi `revalidatePath('/{locale}/{slug}')` cho từng
trang — mỗi lệnh gọi đúng form được docs xác nhận 100% ("Revalidating a specific path"), không cần
đoán route-group, và không đụng locale không liên quan.

## Kiến trúc

```
Strapi (entry.update/publish/...) 
  → POST /api/revalidate (header x-revalidate-secret)
  → resolveRevalidationPaths(payload)   [src/modules/revalidate/revalidatePresenter.ts]
      - model = Page          → 1-2 path (trang đó, +cả "/{locale}" nếu là trang chủ)
      - model = Header/Footer/Menu/SettingPage → toàn bộ path của đúng locale (hoặc tất cả nếu
        payload không có locale)
      - model khác            → [] (bỏ qua)
  → revalidatePath(path) cho từng path   [route handler, next/cache]
```

### Bảng mapping content-type (`src/modules/revalidate/entity.ts`)

✅ Đã đối chiếu với payload thật từ Strapi (log ngày 2026-09-18) — không còn là UID đoán.

| Strapi model UID | Loại |
|---|---|
| `api::page.page` | `page` — revalidate đúng 1 trang |
| `api::header.header` | `shared` — revalidate toàn bộ 1 locale |
| `api::footer.footer` | `shared` |
| `plugin::navigation.navigation-item` | `shared` (Menu dùng plugin Navigation, không phải content-type riêng — khác UID đoán ban đầu `api::menu.menu`) |
| `api::setting-page.setting-page` | `shared` |
| `plugin::upload.file` (Media) | `shared` không locale — xem mục "Media" bên dưới, cần code riêng phía BE, không tự bắn qua Webhook Admin UI như các content-type khác |

> **Bug đã gặp và sửa:** payload Strapi có cả `model` (dạng rút gọn, vd `"page"`) lẫn `uid` (dạng đầy
> đủ, vd `"api::page.page"`) — bảng trên khai theo `uid`. `resolveContentTypeKind()` phải ưu tiên đọc
> `payload.uid` trước `payload.model`, đọc ngược lại sẽ luôn miss (mọi webhook rơi vào `ignored`).

## Cơ chế xoá cache — giải thích đơn giản

`revalidatePath(path)` **xoá key Redis thật ngay lúc gọi**, không phải "đánh dấu rồi đợi" — 2 việc
xảy ra cùng lúc bên trong `redis-strings.js`:

1. Xoá thẳng (`unlink`) các key Redis đã biết thuộc path đó.
2. Ghi thêm 1 "dấu thời gian" vào 1 hash dùng chung trong Redis (`revalidatedTagsKey`) — phòng khi
   có key khác được tạo ra ngay sau đó (đang render dở) vẫn bị nhận diện là cũ.

Vì Redis dùng chung cho cả 6 process, xoá ở process nào cũng có hiệu lực với cả 6 — không cần gọi
lặp lại hay Pub/Sub.

**Kết quả cho người dùng:** lần ghé **tiếp theo** vào đúng path vừa bị xoá → không còn cache → Next.js
tự gọi lại Strapi, render lại, lưu cache mới. Nếu không có ai ghé, cache path đó vẫn "trống" cho tới
khi có người ghé hoặc tới hạn TTL 900s (không tốn gì thêm khi không có traffic).

### 2 trường hợp cụ thể

| Sự kiện | Path bị xoá | Path KHÔNG bị xoá |
|---|---|---|
| Sửa **1 Page** thường (vd `vi/san-pham`) | Đúng 1 key: `vi/san-pham` | Mọi page khác, kể cả `vi/trang-chu` |
| Sửa **Page là trang chủ** (`slug === HOME_PAGE`, vd `vi/trang-chu`) | **2 key**: `vi` VÀ `vi/trang-chu` (2 route tĩnh trỏ cùng nội dung) | Page khác |
| Sửa **Header/Footer/Menu/Setting** có `locale: 'vi'` | Toàn bộ key `vi/*` (bao gồm `vi`) | Toàn bộ key `en/*` — không bị đụng |
| Sửa **Header/Footer/Menu/Setting** không có `locale` trong payload | Toàn bộ key cả 2 locale | — |
| Model không nằm trong bảng mapping (vd bài viết `api::new.new`) | Không xoá gì | Tất cả — trả `200 {revalidated: false, paths: []}` (không phải lỗi, chỉ là "không theo dõi") |

## Media (ảnh/file) — cần code riêng phía BE, không dùng Webhook Admin UI như các model khác

**Vấn đề khác biệt:** Media không có `entry.slug`/`entry.locale` như content-type thường, và payload
sự kiện Media **không cho biết ảnh đó đang được dùng ở trang nào** (không có quan hệ ngược "ảnh này
→ trang nào tham chiếu"). Muốn revalidate đúng riêng từng trang dùng ảnh đó cần tự xây thêm bảng chỉ
mục ảnh↔trang — không đáng công sức ở quy mô dự án hiện tại.

**Giải pháp chấp nhận:** coi Media là `shared` không locale → khi đổi, revalidate **toàn bộ mọi
trang, mọi locale** (đã có sẵn nhánh xử lý này trong `resolveRevalidationPaths`, không cần sửa gì
thêm phía FE ngoài dòng mapping ở bảng trên).

**Phía BE (Strapi) — Webhook Admin UI KHÔNG áp dụng được cho Media theo cách giống content-type**,
cần tự viết lifecycle hook gọi thẳng tới `/api/revalidate` (code mẫu, đặt trong Strapi project,
KHÔNG phải repo FE này):

```js
// Strapi v5 — src/index.js (bootstrap), hoặc 1 file riêng import vào bootstrap
export default {
  register() {},
  bootstrap({ strapi }) {
    strapi.db.lifecycles.subscribe({
      models: ['plugin::upload.file'],
      async afterCreate() {
        await notifyRevalidate('media.create');
      },
      async afterUpdate() {
        await notifyRevalidate('media.update');
      },
      async afterDelete() {
        await notifyRevalidate('media.delete');
      },
    });
  },
};

async function notifyRevalidate(event) {
  try {
    await fetch(process.env.FE_REVALIDATE_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-revalidate-secret': process.env.FE_REVALIDATE_SECRET,
      },
      body: JSON.stringify({ event, uid: 'plugin::upload.file' }),
    });
  } catch (err) {
    strapi.log.error('[revalidate] Gọi FE thất bại', err);
  }
}
```

`FE_REVALIDATE_URL`/`FE_REVALIDATE_SECRET` là 2 biến môi trường **phía Strapi**, giá trị secret phải
khớp đúng `STRAPI_WEBHOOK_REVALIDATE_SECRET` phía FE.

## Hạn chế đã biết

1. **Media không tự động chính xác** — như mục trên, thay ảnh sẽ revalidate toàn bộ site (không chỉ
   trang dùng ảnh đó) vì không truy được ngược "ảnh nào dùng ở đâu".
2. **Không có chữ ký HMAC** — Strapi không hỗ trợ ký webhook mặc định (khác GitHub/Stripe), xác thực
   chỉ dựa vào secret tĩnh so khớp header `x-revalidate-secret`. Secret có thể bị xem bởi: tài khoản
   Strapi Admin có quyền Settings, người có quyền đọc `.env` server FE, hoặc bị nghe lén trên đường
   truyền nếu **không dùng HTTPS** — bắt buộc URL webhook production phải là `https://`.
3. **Không có rate-limit** trên `/api/revalidate` — secret lộ có thể bị spam gọi, gây xoá cache liên
   tục (cache-thrashing), dồn traffic thật vào Strapi.
4. **Không có retry từ Strapi** nếu endpoint FE lỗi/down lúc webhook bắn — sự kiện bị mất luôn, không
   tự gửi lại. TTL 900s vẫn là lưới an toàn cuối cùng bù cho trường hợp này.
5. **So sánh secret dùng `!==` thường**, không phải constant-time compare — rủi ro timing-attack lý
   thuyết, thực tế rất khó khai thác qua mạng thật.

**Đề xuất secret:** chuỗi ngẫu nhiên (`openssl rand -hex 32`, 64 ký tự hex), không dùng chuỗi tự
nghĩ. Không cần đổi định kỳ liên tục — chỉ đổi khi nghi ngờ đã lộ (impact khi lộ chỉ là ép xoá cache,
không thể chèn dữ liệu giả vì nội dung vẫn lấy từ Strapi thật qua `revalidatePath`, không nhận payload
ghi đè).

## Cấu hình

### Phía FE (`src/config/index.ts` + `.env`)

- `STRAPI_WEBHOOK_REVALIDATE_ENABLED` (`true`/`false`, mặc định `false`) — tắt thì route trả `404`, giấu luôn sự
  tồn tại của endpoint.
- `STRAPI_WEBHOOK_REVALIDATE_SECRET` — secret so khớp header `x-revalidate-secret`, sai thì `401`. Strapi không có
  cơ chế ký HMAC webhook mặc định (khác GitHub/Stripe), đây là cách xác thực duy nhất khả dụng.
  **Đặt secret khác nhau giữa các môi trường** (staging/production).

### Phía BE (Strapi Admin — thao tác thủ công, không phải code trong repo này)

1. Settings → Webhooks → Create new webhook.
2. URL: `https://<domain-fe>/api/revalidate`.
3. Headers: `x-revalidate-secret: <đúng giá trị STRAPI_WEBHOOK_REVALIDATE_SECRET đã set ở FE>`.
4. Events: chỉ chọn `entry.create/update/publish/unpublish/delete` cho đúng 5 content-type ở bảng
   trên — không chọn tràn lan content-type khác không dùng ở FE này.
5. Lặp lại riêng cho từng môi trường (staging Strapi → staging FE, prod → prod), secret khác nhau.

## Xoá sạch toàn bộ cache thủ công — `POST /api/cache/purge`

Dùng khi cần gấp (sau fix khẩn, migrate dữ liệu Strapi hàng loạt...), không muốn đợi TTL 900s hay
đợi webhook bắn từng phần. Khác `/api/revalidate` (chỉ xoá đúng phạm vi 1 trang/1 locale theo
content-type đổi) — endpoint này xoá **toàn site cùng lúc**, không cần SSH vào server rồi chạy
`redis-cli FLUSHDB`.

```bash
curl -X POST https://<domain-fe>/api/cache/purge \
  -H "x-revalidate-secret: <giá trị STRAPI_WEBHOOK_REVALIDATE_SECRET>"
```

- `CACHE_PURGE_ENABLED` (`true`/`false`, mặc định `false`) — tắt thì route trả `404`. Cờ **riêng**
  với `STRAPI_WEBHOOK_REVALIDATE_ENABLED` — bật/tắt độc lập từng endpoint.
- Secret **dùng chung** `STRAPI_WEBHOOK_REVALIDATE_SECRET` với `/api/revalidate` (cùng header
  `x-revalidate-secret`) — gọn hơn, không phải quản thêm 1 secret riêng.
- Bên trong gọi `revalidatePath('/', 'layout')` — đi qua đúng API chính thức của Next.js (đúng ví
  dụ "Revalidating all data" trong docs), không đụng trực tiếp vào cấu trúc dữ liệu nội bộ Redis mà
  `@fortedigital/nextjs-cache-handler` đang dùng — an toàn hơn xoá tay bằng lệnh Redis thô.
- Không xoá dữ liệu thật — Strapi vẫn là nguồn gốc, trang chỉ cần render lại lần ghé tiếp theo (y hệt
  cơ chế TTL/webhook, chỉ khác là xoá toàn bộ thay vì đúng phạm vi đổi).

## Nguồn tham khảo

- [Next.js docs — revalidatePath](https://nextjs.org/docs/app/api-reference/functions/revalidatePath),
  [How revalidation works](https://nextjs.org/docs/app/guides/how-revalidation-works) (đọc trực
  tiếp qua `node_modules/next/dist/docs`).
- [Strapi 5 Webhooks docs](https://docs.strapi.io/cms/backend-customization/webhooks) — xác nhận
  không có chữ ký HMAC mặc định, chỉ có custom header.
- [Strapi blog — Fixing Next.js ISR Revalidation Across Kubernetes Replicas](https://strapi.io/blog/fixing-isr-revalidation-across-kubernetes-replicas-on-strapi) —
  case thật: Pages Router + in-memory LRU cache riêng pod → phải vá bằng Redis Pub/Sub (tự nhận là
  workaround xấu). Dự án này tránh được vấn đề đó từ đầu nhờ chọn App Router + `cacheHandler` Redis
  dùng chung ngay từ lúc thiết kế cache (không cần Pub/Sub, 1 lần gọi đủ cho cả 6 process).

## Test case bắt buộc

**Nguyên tắc:** test từng case một, xác nhận PASS trước khi qua case tiếp theo (đúng nguyên tắc
xuyên suốt dự án — xem [strapi-cache-fortedigital-rollout-5days.md](strapi-cache-fortedigital-rollout-5days.md)).
Chạy `yarn build && yarn start` (không phải `yarn dev` — dev mode không có Full Route Cache để
test). Xác nhận Redis bằng `redis-cli KEYS *` trước/sau mỗi bước.

| # | Kịch bản | Kết quả mong đợi | Pass/Fail |
|---|---|---|---|
| 1 | `STRAPI_WEBHOOK_REVALIDATE_ENABLED=false`, gọi `POST /api/revalidate` | `404`, không lộ thông tin gì thêm | ✅ |
| 2 | `STRAPI_WEBHOOK_REVALIDATE_ENABLED=true`, header `x-revalidate-secret` sai hoặc thiếu | `401`, log `logger.error` (secret tự redact trong log) | ✅ |
| 3 | Đúng secret, body không phải JSON hợp lệ | `400`, không crash server | ✅ |
| 4 | Payload model = Page, slug KHÔNG phải trang chủ (vd `san-pham`) | `200`, `paths` chỉ có đúng 1 phần tử; `redis-cli KEYS` xác nhận **chỉ** key đó mất, key khác còn nguyên | ✅ |
| 5 | Payload model = Page, slug LÀ trang chủ (`trang-chu`) | `200`, `paths` có đúng 2 phần tử (`/{locale}` và `/{locale}/trang-chu`); cả 2 key cùng mất khỏi Redis | ✅ |
| 6 | Payload model = Header (hoặc Footer/Setting/Navigation), có `entry.locale = 'vi'` | `200`, toàn bộ key `vi/*` mất; key `en/*` **còn nguyên** (`redis-cli KEYS` xác nhận) | ✅ |
| 7 | Payload model = Header, KHÔNG có `entry.locale` trong payload | `200`, toàn bộ key cả `vi/*` lẫn `en/*` đều mất | ☐ |
| 8 | Payload model không nằm trong bảng mapping (vd content-type "bài viết" `api::new.new`) | Vẫn `200` (không phải lỗi), `paths: []`, Redis không đổi gì — tránh Strapi hiểu nhầm là lỗi | ✅ |
| 9 | Sau case 4/5/6, ghé lại đúng path vừa bị xoá | Trang render lại bình thường (không lỗi, không 404), nội dung mới; `redis-cli KEYS` thấy key xuất hiện lại | ✅ |
| 10 | Test thật với Strapi Admin đã cấu hình webhook (mục "Cấu hình phía BE", làm ở staging trước) | Sửa 1 trang trên Strapi UI → webhook tự bắn → key Redis mất → ghé lại thấy nội dung mới, không cần đợi 900s | ☐ |

## Việc còn lại trước khi bật ở production

1. Chạy đủ 10 test case ở trên, PASS hết.
2. Cấu hình webhook thật ở Strapi Admin cho từng môi trường (staging trước, rồi production) theo
   mục "Cấu hình phía BE".
