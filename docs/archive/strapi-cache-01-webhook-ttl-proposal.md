# Bản thảo: Cache dài hạn + Webhook Strapi (On-demand Revalidation)

> Trạng thái: đề xuất kỹ thuật, **chưa triển khai**. Dùng làm cơ sở báo cáo hướng triển khai.
> Ngày viết: 2026-09-13.

## Tóm tắt điều hành (đọc nhanh)

- **Vấn đề hiện tại**: mỗi lần khách chuyển trang, server gọi Strapi lấy lại Header/Footer/Menu/
  Setting/Page từ đầu — không có cache, tải không cần thiết lên CMS, tăng độ trễ.
- **Giải pháp**: cache dữ liệu Strapi **dài hạn** (ngày/tuần) ở tầng Next.js, và để **Strapi chủ
  động báo** cho Next.js biết khi nào nội dung thật sự đổi (qua Webhook có sẵn, miễn phí, không
  giới hạn ở Strapi Community Edition) → nội dung mới lên gần như ngay lập tức mà vẫn giữ lợi ích
  cache tối đa phần còn lại.
- **Chi phí**: Webhook là tính năng free trong Strapi, không phát sinh chi phí license. Cần BE
  dành ~15-30 phút cấu hình 1 webhook trong Strapi Admin.
- **Rủi ro chính cần biết trước**: Strapi không tự retry nếu webhook gọi thất bại (mạng lỗi, Next
  app đang deploy đúng lúc đó) — có lưới an toàn (cache tự hết hạn sau X ngày) nhưng vẫn có
  khoảng trễ nhỏ nếu webhook miss. Xem mục Rủi ro để biết đầy đủ.

## Bối cảnh kỹ thuật (đã kiểm chứng trong code)

- [layout.tsx](../src/app/[locale]/(landing)/layout.tsx#L22) gọi `getLayoutsByLocale` — hàm này
  gọi song song 4 API Strapi (Header, Footer, Menu, SettingPage) trong
  [landing-data.ts](../src/app/[locale]/(landing)/landing-data.ts#L10-L24). Layout này bọc **mọi
  trang** trong route group `(landing)` → 4 API này bị gọi lại **mỗi lần chuyển trang**.
- [viewsRepository.ts](../src/modules/views/viewsRepository.ts) gọi Strapi lấy nội dung trang theo
  `slug`+`locale`, không cache.
- `React.cache()` đang dùng trong `landing-data.ts` chỉ dedupe **trong 1 request**, không cache
  xuyên request — không giải quyết được vấn đề trên.
- `strapiHttp.ts` dùng axios, không dùng `fetch()` native → cơ chế cache "cổ điển" của Next
  (`fetch(url, { next: { revalidate, tags } })`) không tự áp dụng được.
- Next.js bản đang dùng: `16.2.3` (xem `package.json`) — có sẵn API cache mới (`use cache` +
  `cacheLife` + `cacheTag`) hoạt động độc lập với việc dùng `fetch` hay axios, phù hợp để bọc
  trực tiếp lên các hàm repository hiện có mà không cần viết lại `strapiHttp`.

## Cấu trúc dữ liệu Strapi liên quan (đã xác nhận với BE)

| Loại Strapi | Model (`model` trong payload webhook) | Có `slug`? | Vai trò |
|---|---|---|---|
| Single Type | `header` | Không | Dữ liệu header, dùng chung mọi trang |
| Single Type | `footer` | Không | Dữ liệu footer, dùng chung mọi trang |
| Single Type | `menu` | Không | Menu điều hướng, dùng chung mọi trang |
| Single Type | `setting-page` | Không | Cấu hình chung của site |
| Collection Type | `page` | Có | Từng trang (bao gồm trang chủ), chứa field `dynamicZone` |
| Component (nhúng trong `page`, KHÔNG phải Entry riêng) | `block.intro-us-2`, `block.combo-box`, `block.pricing-packages`... | — | Các block hiển thị trong 1 trang — sửa block = sửa entry `page` chứa nó |

**Điểm quan trọng**: block/section trong trang chủ (và các trang khác) là **Component nhúng
trong entry `page`**, không phải content type độc lập. Sửa nội dung 1 block bất kỳ trong trang
→ Strapi coi là sửa entry `page` → webhook bắn `model: "page"` kèm `entry.slug` +
`entry.locale` của đúng trang đó. **Không cần thiết kế tag riêng theo từng loại block.**

---

## 1. Việc BE (Strapi) cần làm

### 1.1. Tạo Webhook

Vào **Settings → Webhooks → Create new webhook** trong Strapi Admin:

| Field | Giá trị |
|---|---|
| Name | `Next.js Cache Revalidate` |
| Url | `https://<domain-production-hoặc-staging-của-Next-app>/api/revalidate` |
| Headers | Key: `x-webhook-secret` — Value: chuỗi secret do FE cung cấp (random, đủ dài) |
| Events | Tích **Entry → Update, Publish, Unpublish** (Delete tuỳ có xoá page thật hay không) |
| Events (Media) | **Không tích** ở giai đoạn đầu (xem mục Rủi ro #3) |
| Events (Review Workflows / Releases) | Không tích, trừ khi dự án đang dùng 2 tính năng này |

### 1.2. Điều kiện hạ tầng cần xác nhận

- URL webhook **phải là domain Strapi gọi được từ ngoài** — không dùng `localhost`. Nếu FE cần
  test ở môi trường dev, phải dùng tunnel (ngrok) tạm thời, không cấu hình webhook thật trỏ vào đó.
- Nếu có nhiều môi trường Strapi riêng biệt (dev/staging/production là 3 instance Strapi khác
  nhau), **mỗi instance cần tạo webhook riêng**, trỏ đúng domain Next app tương ứng môi trường đó.
  Dễ bị quên khi thêm môi trường mới — nên đưa vào checklist deploy môi trường mới sau này.
- Xác nhận firewall/network của Strapi cho phép gọi ra ngoài (outbound) tới domain Next app —
  một số hạ tầng nội bộ có thể chặn outbound request tới domain lạ.

### 1.3. Cách test — tiêu chí PASS

**Bước 1 — Test riêng webhook (không cần FE):**
1. Sau khi Save webhook, bấm nút **Trigger** (góc trên bên phải trang webhook).
2. Strapi sẽ gọi thử tới URL đã cấu hình và hiển thị kết quả (status code + response).
3. **PASS**: thấy status `200` trả về từ endpoint `/api/revalidate`.
   **FAIL**: status khác 200 (401/403 = sai secret hoặc FE chưa deploy endpoint; timeout/5xx =
   domain không gọi được hoặc endpoint lỗi) → báo FE kiểm tra lại.

**Bước 2 — Test end-to-end với 1 trang thật (phối hợp cùng FE):**
1. Mở trang public (ví dụ trang chủ), ghi nhận nội dung hiện tại (vd 1 đoạn text ở block nào đó).
2. Vào Strapi, sửa đúng đoạn text đó, bấm **Publish**.
3. Đợi vài giây, F5 lại trang public.
4. **PASS**: nội dung mới xuất hiện trong vòng khoảng 5-10 giây kể từ lúc Publish (có thể lần
   F5 đầu tiên vẫn thấy nội dung cũ do cơ chế *stale-while-revalidate* — trả nội dung cũ ngay lập
   tức trong lúc âm thầm tải bản mới ở nền — F5 lần 2 sẽ thấy đúng bản mới; đây là hành vi **đúng
   thiết kế**, không phải lỗi).
5. Test thêm: sửa nhưng **chỉ Save (không Publish)** → nội dung public **không được đổi** (đúng
   hành vi mong muốn, vì Draft chưa public).
6. Nếu có đa ngôn ngữ: sửa bản tiếng Việt, xác nhận bản tiếng Anh **không bị ảnh hưởng**.
7. Test bảo mật: gọi thử `/api/revalidate` bằng Postman **không kèm header secret** →
   **PASS** nếu FE trả về 401/403 (từ chối), **FAIL** nếu vẫn revalidate được (lỗ hổng bảo mật).

### 1.4. Rủi ro BE cần biết trước khi báo cáo leader

1. **Không có retry tự động**: nếu lúc Strapi gọi webhook mà Next app đang restart/deploy hoặc
   mạng lỗi tức thời, request đó **mất luôn**, Strapi không tự gọi lại. Nội dung khi đó sẽ chờ tới
   khi hết hạn cache mặc định (theo cấu hình `cacheLife`, ví dụ vài ngày) mới tự làm mới. → Cần
   thống nhất quy trình: nếu content editor thấy nội dung publish rồi mà chưa lên, có thể vào lại
   webhook bấm **Trigger** thủ công 1 lần để force lại (tạm thời, trong lúc chưa có cơ chế retry
   tự động).
2. **Cấu hình webhook lưu trong DB Strapi**: nếu restore DB từ backup cũ hoặc seed lại dữ liệu,
   cấu hình webhook có thể bị mất theo — cần thêm vào checklist backup/restore của BE.
3. **Đổi ảnh trực tiếp trong Media Library** (không mở lại entry `page`/`header` để Save) sẽ
   **không** trigger webhook, vì Strapi không coi đó là sửa Entry. Ảnh mới sẽ không tự cập nhật
   trên site cho tới khi entry liên quan được mở lại và Save/Publish lại, hoặc tới khi cache hết
   hạn tự nhiên. → Thống nhất quy ước với content editor: **đổi ảnh xong luôn mở lại entry và bấm
   Save/Publish** để đảm bảo cache được làm mới đúng lúc.
4. **Secret bị lộ**: ai có secret đều gọi được endpoint revalidate liên tục — không làm lộ dữ
   liệu nhưng có thể bị lợi dụng để dội nhiều request revalidate gây tải phụ. Giữ secret trong
   kênh nội bộ bảo mật, không dán vào chat công khai/commit vào git.

---

## 2. Việc FE (Next.js) cần làm

### 2.1. Bật Cache Components

Thêm vào `next.config.js`:
```js
const nextConfig = {
  cacheComponents: true,
  // ...cấu hình hiện có giữ nguyên
};
```

⚠️ Đây là flag **toàn app** — mọi data fetching trong Server Component sẽ mặc định "không cache
trừ khi khai báo tường minh". Cần audit trước khi bật (checklist ở mục 2.4).

### 2.2. Bọc `'use cache'` lên các hàm repository hiện có

Không cần viết lại `strapiHttp.ts` sang `fetch()` — `use cache` cache theo input/output của
function, không phụ thuộc HTTP client bên trong.

```ts
// src/modules/header/headerRepository.ts (minh hoạ)
import { cacheLife, cacheTag } from 'next/cache';

export const getHeader = async (locale: string) => {
  'use cache';
  cacheTag(`layout-header-${locale}`);
  cacheLife('days'); // hoặc custom profile dài hơn, xem 2.3

  return strapiHttp.execute({ /* giữ nguyên logic hiện có */ });
};
```

Áp dụng tương tự cho:

| Hàm | File | Tag đề xuất |
|---|---|---|
| `getHeader` | `src/modules/header/headerRepository.ts` | `layout-header-${locale}` |
| `getFooter` | `src/modules/footer/footerRepository.ts` | `layout-footer-${locale}` |
| `getMenus` | `src/modules/menu/menuRepository.ts` | `layout-menu-${locale}` |
| `getSettingPage` | `src/modules/settingPage/settingPageRepository.ts` | `layout-setting-${locale}` |
| `getViews` | `src/modules/views/viewsRepository.ts` | `page-${locale}-${slug}` |

### 2.3. Chọn `cacheLife` — lưới an toàn

Vì đã có webhook lo phần "cập nhật ngay khi có thay đổi thật", `cacheLife` chỉ đóng vai trò dự
phòng khi webhook miss (rủi ro #1 ở trên) — nên chọn **dài**, không cần ngắn:

```ts
cacheLife({
  stale: 60 * 60,          // 1 giờ — client dùng cache không hỏi lại server
  revalidate: 60 * 60 * 24, // 1 ngày — server tự làm mới nền nếu webhook không tới
  expire: 60 * 60 * 24 * 7, // 7 ngày — hạn chót phải có bản mới
});
```
Có thể dùng thẳng preset `cacheLife('days')` (`revalidate: 1 ngày`, `expire: 1 tuần`) nếu không
cần tuỳ biến, đơn giản hơn cho lần triển khai đầu.

### 2.4. Route Handler nhận Webhook

```ts
// src/app/api/revalidate/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';

const MODEL_TAG_PREFIX: Record<string, string> = {
  header: 'layout-header',
  footer: 'layout-footer',
  menu: 'layout-menu',
  'setting-page': 'layout-setting',
};

export async function POST(req: NextRequest) {
  const secret = req.headers.get('x-webhook-secret');
  if (secret !== process.env.REVALIDATE_SECRET) {
    return NextResponse.json({ revalidated: false, message: 'Invalid secret' }, { status: 401 });
  }

  const payload = await req.json();
  const { model, entry } = payload;
  const locale = entry?.locale ?? 'vi';

  if (model === 'page' && entry?.slug) {
    revalidateTag(`page-${locale}-${entry.slug}`, 'max');
  } else if (MODEL_TAG_PREFIX[model]) {
    revalidateTag(`${MODEL_TAG_PREFIX[model]}-${locale}`, 'max');
  }

  return NextResponse.json({ revalidated: true, model, locale });
}
```

> Lưu ý: cần đối chiếu lại field thật trong payload sau khi BE bấm **Trigger** test (mục 1.3,
> bước 1) — tên field `entry.locale` có thể khác tuỳ cấu hình i18n thật của Strapi, cần map lại
> cho khớp.

### 2.5. Biến môi trường mới

Thêm `REVALIDATE_SECRET` vào `.env` của từng môi trường (dev/staging/production), giá trị phải
**khớp chính xác** với Value đã điền ở Header của Webhook bên Strapi cho môi trường tương ứng.

### 2.6. Checklist audit trước khi bật `cacheComponents: true` toàn app

Vì đây là thay đổi hành vi build/render cho toàn bộ app (không riêng phần cache Strapi), cần rà:

- [ ] Mọi chỗ dùng `cookies()`/`headers()`/`searchParams` trong Server Component — phải đọc
      **ngoài** scope `'use cache'`, không được gọi các API này bên trong hàm có `'use cache'`
      (nếu vi phạm, build sẽ lỗi rõ ràng: *"Filling a cache during prerender timed out..."* hoặc
      lỗi ngay lập tức nếu gọi `cookies()`/`headers()` trực tiếp trong scope cache).
- [ ] `src/app/[locale]/layout.tsx`, `src/app/[locale]/(landing)/layout.tsx`,
      `[[...slug]]/page.tsx` — kiểm tra phần nào cần bọc `<Suspense>` nếu có phần dynamic thật
      (vd phụ thuộc `searchParams`).
- [ ] `src/app/sitemap.ts`, `src/app/robots.ts` — có gọi data Strapi không, có cần cache riêng
      không.
- [ ] Route Handler dưới `src/app/api/**/route.ts` (bao gồm cả `/api/revalidate` mới) — luôn
      dynamic theo bản chất, không bị ảnh hưởng bởi `cacheComponents`, không cần sửa gì thêm.
- [ ] Nếu song song đang làm phần auth httpOnly cookie (xem
      [docs/auth-httponly-cookie-proposal.md](auth-httponly-cookie-proposal.md)): xác nhận các
      Route Handler/Server Action đọc `cookies()` cho auth **không** nằm trong bất kỳ hàm nào có
      `'use cache'` — 2 luồng này độc lập nhưng cần rà cùng lúc để không đụng nhau.

### 2.7. Cập nhật tài liệu

Theo rule "Documentation upkeep" trong `CLAUDE.md`, khi đổi data-flow/cache cần cập nhật
`AI_TEMPLATE_STRUCTURE.md` — **lưu ý: file này hiện chưa tồn tại trong repo** (đã kiểm tra), đây
là khoảng thiếu sẵn có từ trước, không phải do phần việc này gây ra, nhưng nên tạo/cập nhật khi
triển khai thật để tuân thủ đúng quy trình dự án.

---

## 3. Rủi ro tổng hợp (dùng cho slide báo cáo leader)

| # | Rủi ro | Mức độ | Cách giảm thiểu |
|---|---|---|---|
| 1 | Webhook gọi thất bại không tự retry | Trung bình | Lưới an toàn `cacheLife` dài (1-7 ngày) + quy trình Trigger thủ công khi cần |
| 2 | Đổi ảnh trong Media Library không kèm Save entry → không trigger cache | Trung bình | Quy ước content editor luôn Save/Publish lại entry sau khi đổi ảnh |
| 3 | Bật `cacheComponents: true` ảnh hưởng toàn app, không chỉ landing page | Trung bình-Cao | Audit checklist đầy đủ (mục 2.6) trước khi bật, test kỹ ở staging trước prod |
| 4 | Secret lộ → bị gọi revalidate liên tục | Thấp | Giữ secret trong kênh bảo mật nội bộ, rotate nếu nghi lộ |
| 5 | Nhiều môi trường Strapi cần cấu hình webhook riêng, dễ quên khi thêm môi trường | Thấp | Đưa vào checklist chuẩn khi tạo môi trường mới |
| 6 | Trùng thời điểm với thay đổi kiến trúc auth (httpOnly cookie) — 2 việc cùng đụng vào Server Component/Route Handler | Thấp | Audit cookies()/headers() cho cả 2 luồng cùng lúc (mục 2.6, checklist cuối) |

## 4. Lợi ích mong đợi (để báo cáo)

- Giảm đáng kể số lần gọi Strapi cho Header/Footer/Menu/SettingPage — hiện tại gọi mỗi lần chuyển
  trang, sau khi tối ưu chỉ gọi lại khi có thay đổi thật hoặc tối đa theo chu kỳ `cacheLife`.
  (Nếu cần) sau khi triển khai + có công cụ đo lường (Strapi request log/analytics), FE sẽ đưa
  ra được con số giảm request thực tế để dẫn chứng.
- Giảm độ trễ tải trang cho người dùng cuối (phục vụ từ cache thay vì chờ round-trip tới Strapi).
- Nội dung mới publish vẫn lên gần như tức thời (vài giây, qua webhook), không đánh đổi trải
  nghiệm content editor.
