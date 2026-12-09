# Báo cáo triển khai v1: Cache Layer 2 (ISR cổ điển) cho Landing Page

> Trạng thái: đề xuất kỹ thuật, **chưa triển khai/chưa code**. Dùng làm tài liệu thảo luận với
> team/lead để chốt phương án cuối trước khi bắt tay code.
> Ngày viết: 2026-09-16.
> Phạm vi: thay thế hoàn toàn phương án Redis (Layer 1 + Layer 3) trong
> [strapi-cache-webhook-v2.md](strapi-cache-webhook-v2.md), theo yêu cầu mới của lead: **không cần
> đồng bộ dữ liệu ngay khi CMS cập nhật, chấp nhận cache sống tối đa 15 phút**.

---

## 1. Vì sao đổi hướng — bối cảnh quyết định

Yêu cầu ban đầu (đồng bộ dữ liệu tức thời qua webhook + Redis đa-instance) được lead điều chỉnh lại
đơn giản hơn: **chấp nhận độ trễ tối đa 15 phút giữa lúc CMS cập nhật và lúc user thấy nội dung
mới, không cần cơ chế báo hiệu tức thời (webhook)**.

Với yêu cầu này, không cần Redis (I/O cache dùng chung) lẫn Pub/Sub (đồng bộ đa-instance) —
**ISR cổ điển của Next.js (`generateStaticParams` + `revalidate`) là đủ**, không cần thêm hạ tầng
mới (không Redis, không service ngoài), tận dụng đúng cơ chế có sẵn trong framework.

**Điều kiện tiên quyết để dùng được hướng này**: toàn bộ danh sách trang phải **biết trước, cố
định** (trang chủ, tours, about... × số locale) — đúng với thực tế dự án hiện tại (đã xác nhận:
biết chắc chắn danh sách trang, không phát sinh slug ngẫu nhiên do user tạo).

---

## 2. Cơ chế Layer 2 — cách hoạt động chính xác

```ts
// minh hoạ, chưa phải code thật trong repo
export async function generateStaticParams() {
  const pages = await getAllPageSlugs(); // cần viết mới — hiện chưa có hàm lấy toàn bộ slug
  return pages.map(p => ({ slug: p.slug, locale: p.locale }));
}

export const revalidate = 900; // 15 phút, tính bằng giây
```

**`generateStaticParams`**: chạy **1 lần lúc `next build`**, tạo sẵn HTML tĩnh cho mọi trang đã biết
trước, đóng gói thẳng vào Docker image — mọi node chạy chung 1 image nên nhận **y hệt bản HTML
này** ngay từ lúc deploy, không cần chờ ai truy cập.

**`revalidate: 900`** — cơ chế **stale-while-revalidate**, đã xác nhận qua thảo luận, tóm tắt lại 3
điểm quan trọng để tránh hiểu lầm:

1. **Không tự chạy nền theo lịch cố định.** Sau khi qua mốc 15 phút, cache không tự làm mới — nó
   chỉ được đánh dấu "đã cũ", và **chỉ khi có request thật sự ghé tới** mới kích hoạt làm mới. Nếu
   không ai ghé, cache cũ nằm yên vô thời hạn.
2. **User "trúng" lúc cache vừa hết hạn KHÔNG bị chậm** — họ nhận ngay bản cũ (nhanh bình thường),
   Next âm thầm gọi lại Strapi + render lại ở **background**. Chỉ user **tiếp theo** (sau khi
   background xong) mới thấy bản mới.
3. **Duy nhất 1 trường hợp thật sự chậm**: trang hoàn toàn mới, chưa từng được cache lần nào (không
   có bản cũ nào để trả tạm) — đây là chi phí "cold start" 1 lần, không liên quan chu kỳ 15 phút.

---

## 3. Vấn đề gặp phải khi triển khai trên nhiều container — trọng tâm cần thảo luận

Hạ tầng thật: **3 container Docker × 2 PM2 worker/container = 6 process Node.js**. Đây là nguồn gốc
của toàn bộ vấn đề dưới đây.

### 3.1. Cache không chia sẻ giữa các process — mức độ chưa xác định chắc chắn

| Cấp độ | Có share cache không? | Độ tin cậy |
|---|---|---|
| 2 worker cùng 1 container | **Chưa chắc chắn** — RAM của 2 worker hoàn toàn tách biệt (PM2 `cluster` mode = fork process, không phải thread), nhưng ISR mặc định còn ghi cache xuống filesystem, và 2 worker cùng container dùng chung ổ đĩa container đó → có khả năng tự nhất quán qua đĩa | Cần test thực tế trên đúng Next 16 + `output: standalone`, chưa kiểm chứng |
| Giữa 3 container | **Chắc chắn KHÔNG share** | 3 container = 3 filesystem/RAM hoàn toàn tách biệt, Docker cô lập triệt để |

→ Nên giả định xấu nhất (6 cache độc lập) khi lập kế hoạch, coi việc 2 worker cùng container tự
đồng bộ (nếu đúng) là điểm cộng phát sinh, không phải điều được đảm bảo.

### 3.2. Độ lệch dữ liệu giữa các node có thể vượt xa 15 phút — không có giới hạn trên cố định

Vì cơ chế làm mới phụ thuộc **có request thật ghé tới đúng node đó**, nên:

- Nếu Load Balancer chia traffic không tuyệt đối đều, hoặc 1 trang/locale ít người xem (vd bản
  tiếng Anh của trang phụ) — hoàn toàn có thể xảy ra tình huống **1 node không nhận được request
  nào cho đúng trang đó trong nhiều ngày, thậm chí nhiều tuần**.
- Hệ quả: user bị Load Balancer route vào node đó sẽ thấy nội dung cũ **lâu hơn rất nhiều** so với
  15 phút kỳ vọng ban đầu, trong khi user vào 2 node kia (đã có traffic) thấy đúng bản mới.

**Yếu tố giảm nhẹ tự nhiên**: mỗi lần deploy lại (vì bất kỳ lý do gì, không cần liên quan tới nội
dung CMS), cả 3 node nhận lại **cùng 1 bản HTML tĩnh mới từ build** → tự động đồng bộ lại từ đầu.
Độ lệch thực tế tối đa = *thời gian từ lúc Strapi đổi tới lúc có traffic thật hoặc lần deploy kế
tiếp, tuỳ cái nào tới trước* — không phải "mãi mãi", nhưng vẫn có thể là vài ngày/vài tuần cho
trang ít traffic nếu chu kỳ deploy thưa.

### 3.3. `.next/cache` không sống sót qua deploy

Đã xác nhận trực tiếp trong `Dockerfile` hiện tại: chỉ copy `./public`, `.next/standalone`,
`.next/static` — **không copy `.next/cache`**. Sau mỗi lần deploy, cache ISR mất sạch, mọi trang
cần fetch lại Strapi 1 lần ở lượt truy cập đầu tiên (cold start). Không nghiêm trọng với yêu cầu
hiện tại (tự phục hồi bình thường), nhưng cần biết trước để không bất ngờ khi thấy log gọi Strapi
tăng đột biến ngay sau mỗi lần deploy.

### 3.4. Các điểm kỹ thuật khác cần audit trước khi bật

- Route thật là `[[...slug]]` (catch-all **tuỳ chọn**, không phải `[...slug]`) — `generateStaticParams`
  cần trả thêm 1 entry `{ slug: [] }` cho trang chủ, nếu không trang chủ sẽ không được pre-render.
- Cần audit toàn bộ `(landing)` layout/page xem có gọi `cookies()/headers()/searchParams` không —
  hiện đã biết 1 điểm (`headers()` trong `[locale]/layout.tsx` cho `DeviceProvider`), cần xác nhận
  nó không nằm trong phạm vi route bị ảnh hưởng bởi ISR.
- Hiện chưa có hàm lấy **toàn bộ danh sách slug** từ Strapi để dùng cho `generateStaticParams` —
  cần viết thêm (không có trong `viewsRepository.ts` hiện tại).

---

## 4. Đề xuất hướng xử lý vấn đề 3.2 — "Cache Warmer", không cần Redis

Vì danh sách trang **biết trước 100%** (điều kiện đã có sẵn của dự án), có thể chủ động "giả làm
user" ghé thăm đều đặn, thay vì phó mặc cho traffic thật ngẫu nhiên:

```
Cron job (chạy ngoài app, không cần sửa code Next.js), mỗi 10 phút:
  for mỗi node trong [node1, node2, node3]:     // gọi thẳng địa chỉ từng node, KHÔNG qua LB
    for mỗi (trang × locale) trong danh sách đã biết trước:
      gọi GET tới node đó
```

| Tiêu chí | Đánh giá |
|---|---|
| Giải quyết đúng vấn đề 3.2 | Có — đảm bảo không node nào bị "bỏ quên" quá ~10-14 phút cho bất kỳ trang nào |
| Cần hạ tầng mới | Không — chỉ 1 script cron nhẹ (hoặc dùng dịch vụ uptime-monitor sẵn có nếu công ty đã dùng) |
| Đổi code ứng dụng | Không |
| Đúng tinh thần "đơn giản" lead yêu cầu | Có |
| Đánh đổi | Tốn thêm 1 lượng nhỏ request tới mỗi node đều đặn (không đáng kể so với traffic thật), cần 1 nơi chạy/maintain cron (ai sở hữu: FE, DevOps, hay dịch vụ ngoài?) |

---

## 5. Câu hỏi cần thảo luận thêm để chốt phương án

1. **Vẫn cần webhook thủ công cho trường hợp khẩn cấp không?** (vd content editor lỡ đăng sai giá,
   cần sửa ngay không đợi 15 phút / chu kỳ warmer). Nếu cần, phải làm rõ: 1 lần gọi chỉ xoá cache
   của **1 node** (node nhận request đó), không lan ra 2 node còn lại — "khẩn cấp" không thực sự
   tức thời cho mọi user trừ khi kết hợp với cache warmer gọi cả 3 node.
2. **Ai sở hữu/vận hành cron "cache warmer"?** — FE, DevOps, hay dùng dịch vụ uptime-monitor sẵn có?
3. **Tần suất deploy thực tế là bao nhiêu?** — ảnh hưởng trực tiếp tới "giới hạn trên" thực tế của
   độ lệch dữ liệu tệ nhất (mục 3.2), quyết định có cần warmer gấp hay có thể chấp nhận rủi ro tạm.
4. **Xác nhận traffic phân bố qua 3 node có đều không** (LB round-robin hay có sticky
   session/weighted routing) — ảnh hưởng mức độ nghiêm trọng thực tế của vấn đề 3.2.
5. **Có cần test thực nghiệm mục 3.1** (2 worker cùng container có tự đồng bộ cache qua đĩa hay
   không) trước khi chốt, hay chấp nhận giả định xấu nhất (6 cache độc lập) và làm warmer đủ chặt
   để không phụ thuộc vào việc này?

---

## 6. Tóm tắt khuyến nghị

- Dùng `generateStaticParams` + `revalidate: 900` — đủ cho yêu cầu hiện tại, không cần Redis.
- Bổ sung **cache warmer** (cron ping từng node × từng trang mỗi ~10 phút) để chặn rủi ro "1 node
  bị bỏ quên nhiều ngày/tuần" — chi phí thấp, không cần hạ tầng mới, giữ đúng tinh thần đơn giản.
- Vẫn cần làm: audit `cookies()/headers()`, viết hàm lấy toàn bộ slug, sửa đúng path
  `[[...slug]]` kèm entry trang chủ `{slug: []}`.
- 5 câu hỏi ở mục 5 cần thống nhất với lead/team trước khi code, đặc biệt câu 1 (webhook khẩn cấp)
  vì ảnh hưởng trực tiếp scope công việc.
