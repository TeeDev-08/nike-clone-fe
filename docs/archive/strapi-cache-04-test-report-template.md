# Báo cáo Test & Triển khai Cache (Layer 1 → 2 → 3)

> Mẫu báo cáo — điền dữ liệu thực tế khi test. Dựa trên
> [strapi-cache-webhook-v2.md](strapi-cache-webhook-v2.md) và
> [strapi-cache-redis-rollout-plan.md](strapi-cache-redis-rollout-plan.md).
> Người test: _____________ | Ngày bắt đầu: __________ | Ngày hoàn tất: __________

## Nguyên tắc bắt buộc khi test

**Chỉ test 1 layer tại 1 thời điểm — không bật Layer 2 khi Layer 1 chưa PASS hết.** Lý do: nếu bật
cùng lúc mà thấy lỗi/chậm, không biết lỗi do layer nào gây ra, phải tắt hết để dò lại từ đầu — mất
thời gian hơn nhiều so với đi tuần tự. Thứ tự bắt buộc:

```
Baseline (chưa sửa gì) → Layer 1 (test hết, PASS hết) → Layer 1+2 (bật thêm Layer 2, test hết) →
Layer 1+2+3 (bật thêm Layer 3, test hết) → Load test tổng thể
```

Mỗi mục test dưới đây có cột **Ảnh minh chứng** — lưu file ảnh vào:
`docs/guidelines/assets/cache-test-evidence/<mã-test-case>.png` (ví dụ `1.1.png`, `2.3.png`,
`baseline-loadtest.png`), rồi nhúng vào bảng bằng cú pháp:

```md
![mô tả ngắn](assets/cache-test-evidence/1.1.png)
```

Nếu 1 test case cần nhiều ảnh (vd trước/sau), đặt tên `1.1-a.png`, `1.1-b.png`.

---

## 0. Thông tin môi trường test

| Mục | Giá trị |
|---|---|
| Môi trường (staging/production-like) | |
| Commit hash / branch code đang test | |
| Số node | |
| Số worker/node (`APP_WORKERS`) | |
| Redis: self-host hay managed? Version? | |
| Strapi: version, môi trường (staging riêng hay dùng chung production) | |
| Công cụ load test dùng | k6 / khác: _______ |
| Máy chạy load test (cấu hình, có tách biệt với 3 node app không) | |

---

## 1. Baseline — đo TRƯỚC khi sửa bất kỳ gì

Mục đích: có số liệu gốc để so sánh, chứng minh "tốt hơn" bằng con số, không phải cảm giác.

| Chỉ số | Giá trị đo được | Ảnh minh chứng |
|---|---|---|
| Số request thật xuống Strapi / 1 phút (tải bình thường) | | |
| Số VU (virtual user) đồng thời tối đa trước khi bắt đầu lỗi 5xx/timeout | | |
| Response time p50 | | |
| Response time p95 | | |
| Response time p99 | | |
| Tỉ lệ lỗi (%) tại mức VU nêu trên | | |
| CPU % / node tại thời điểm gần sập | | |
| RAM % / node tại thời điểm gần sập | | |

**Kết luận baseline:** _______________________________________________

---

## 2. Layer 1 — Redis DIY (I/O Cache)

> Không bật Layer 2/3. Mục tiêu: xác nhận cache hoạt động đúng, giảm gọi Strapi, không cache nhầm
> dữ liệu lỗi/rỗng.

| # | Kịch bản | Kết quả mong đợi | Kết quả thực tế | Pass/Fail | Ảnh minh chứng |
|---|---|---|---|---|---|
| 1.1 | Gọi `getHeader('vi')` lần đầu (cache miss) | 1 lượt gọi Strapi, Redis có key `layout:header:vi` | | ☐ | |
| 1.2 | Gọi lại trong TTL | Không gọi Strapi, trả từ Redis | | ☐ | |
| 1.3 | Xoá key Redis, gọi lại | Gọi lại Strapi, set cache mới | | ☐ | |
| 1.4 | 50 request đồng thời lúc cache miss | Số lượt gọi Strapi thật ghi nhận được: _____ (mục tiêu: càng gần 1 càng tốt) | | ☐ | |
| 1.5 | Strapi trả lỗi 500/timeout khi đang fetch | Không cache giá trị lỗi/rỗng vào Redis; request nhận lỗi rõ ràng | | ☐ | |
| 1.6 | Kiểm tra dữ liệu cache không mất field so với gốc | So sánh JSON gốc vs JSON đọc lại từ Redis — khớp 100% | | ☐ | |
| 1.7 | Webhook ghi đè Redis đúng key | Sau khi gọi `/api/revalidate`, `redis-cli GET <key>` thấy dữ liệu mới ngay | | ☐ | |
| 1.8 | Sai/thiếu secret khi gọi webhook | 401, Redis không đổi | | ☐ | |

**Số liệu đo được sau Layer 1 (so với baseline mục 1):**

| Chỉ số | Baseline | Sau Layer 1 | Cải thiện |
|---|---|---|---|
| Request Strapi/phút | | | |
| VU tối đa trước lỗi | | | |
| p95 | | | |

**Kết luận Layer 1 — đủ điều kiện sang Layer 2 chưa?** ☐ Có ☐ Chưa (lý do: _____________)

---

## 3. Layer 2 — ISR cổ điển (`generateStaticParams` + `revalidate`)

> Bật thêm Layer 2, Layer 1 vẫn giữ nguyên đang chạy. Layer 3 vẫn TẮT.

| # | Kịch bản | Kết quả mong đợi | Kết quả thực tế | Pass/Fail | Ảnh minh chứng |
|---|---|---|---|---|---|
| 2.1 | `next build` xong, kiểm tra `.next/server/app` | Có file HTML tĩnh cho từng slug trong `generateStaticParams` (bao gồm trang chủ `{slug:[]}`) | | ☐ | |
| 2.2 | Deploy container mới, gọi 1 trang tĩnh lần đầu | Trả về trong vài chục ms, không phải render runtime | | ☐ | |
| 2.3 | Đợi qua `revalidate`, gọi lại trang | Lần đầu trả bản cũ ngay (stale), lần sau mới thấy bản mới | | ☐ | |
| 2.4 | Truy cập slug KHÔNG có trong `generateStaticParams` | Render on-demand thành công, không 404 | | ☐ | |
| 2.5 | Build lại image, deploy mới, kiểm tra `.next/cache` | Cache sống sót qua deploy (đã volume-mount đúng, không mất) | | ☐ | |
| 2.6 | Grep `(landing)` layout/page tìm `cookies()/headers()/searchParams` | Không có, hoặc đã tách đúng ra ngoài scope cache | | ☐ | |
| 2.7 | Kiểm tra Service Worker không cache đè lên hành vi mới | Trang không thuộc `/`,`/vi`,`/en` vẫn `NetworkOnly` — không ảnh hưởng | | ☐ | |

**Số liệu đo được sau Layer 1+2 (so với Layer 1):**

| Chỉ số | Sau Layer 1 | Sau Layer 1+2 | Cải thiện |
|---|---|---|---|
| CPU %/node ở cùng mức tải | | | |
| p95 (trang có trong `generateStaticParams`) | | | |
| VU tối đa trước lỗi | | | |

**Kết luận Layer 2 — đủ điều kiện sang Layer 3 chưa?** ☐ Có ☐ Chưa (lý do: _____________)

---

## 4. Layer 3 — Đồng bộ đa-instance (Redis Pub/Sub)

> Bật thêm Layer 3. Cần môi trường giả lập tối thiểu 3 instance (docker-compose) hoặc 3 node thật.

| # | Kịch bản | Kết quả mong đợi | Kết quả thực tế | Pass/Fail | Ảnh minh chứng |
|---|---|---|---|---|---|
| 3.1 | Khởi động 1 container, kiểm tra log | `instrumentation.ts` subscribe Redis thành công, không lỗi | | ☐ | |
| 3.2 | Publish message giả lập lên channel | Process nhận được, gọi đúng `revalidatePath`, log xác nhận | | ☐ | |
| 3.3 | 3 container cùng trỏ 1 Redis, bắn 1 webhook tới Node 1 | Gọi trực tiếp Node 2, Node 3 (không qua LB) → cả 3 đều thấy nội dung mới | | ☐ | |
| 3.4 | Kill Redis giữa chừng | App không crash, chỉ mất broadcast, fallback theo TTL Layer 2 | | ☐ | |
| 3.5 | Redis reconnect sau khi mất kết nối | Subscriber tự re-subscribe, nhận message lại bình thường | | ☐ | |
| 3.6 | Deploy image mới (build lại `output: standalone`) | `instrumentation.ts` vẫn chạy đúng trong standalone | | ☐ | |
| 3.7 | Đo thời gian từ publish tới khi cả 3 node hoàn tất `revalidatePath` | Latency đo được: _____ giây (kỳ vọng dưới 1-2s) | | ☐ | |

**Số liệu đo được sau Layer 1+2+3:**

| Chỉ số | Sau Layer 1+2 | Sau Layer 1+2+3 |
|---|---|---|
| Độ lệch dữ liệu tối đa giữa các node sau publish | (chưa đảm bảo) | |
| Latency đồng bộ trung bình (3.7) | N/A | |

**Kết luận Layer 3 — đủ điều kiện load test tổng thể chưa?** ☐ Có ☐ Chưa (lý do: _____________)

---

## 5. Load test tổng thể (Layer 1+2+3 cùng bật)

> Chạy đúng kịch bản k6 giống hệt baseline (mục 1) để so sánh công bằng.

| Chỉ số | Baseline | Sau Layer 1 | Sau Layer 1+2 | Sau Layer 1+2+3 | Mục tiêu |
|---|---|---|---|---|---|
| Request Strapi/phút | | | | | Giảm ≥ 85% |
| VU tối đa trước lỗi 5xx | | | | | |
| p50 | | | | | |
| p95 | | | | | |
| p99 | | | | | |
| Tỉ lệ lỗi ở mức VU mục tiêu | | | | | < 1% |
| CPU %/node ở mức VU mục tiêu | | | | | Không chạm trần |
| RAM %/node ở mức VU mục tiêu | | | | | Không chạm trần |

**Ảnh minh chứng tổng hợp (biểu đồ k6, dashboard, docker stats):**

![k6 summary output](assets/cache-test-evidence/loadtest-final-summary.png)

![docker stats 3 node trong lúc test](assets/cache-test-evidence/loadtest-docker-stats.png)

---

## 6. Kết luận cuối cùng

| Mục | Đánh giá |
|---|---|
| Đạt mục tiêu giảm tải Strapi chưa? | ☐ Đạt ☐ Chưa đạt |
| Đạt mục tiêu chịu tải đồng thời cao hơn chưa? | ☐ Đạt ☐ Chưa đạt |
| Dữ liệu đồng bộ đúng giữa các node chưa? | ☐ Đạt ☐ Chưa đạt |
| Có vấn đề tồn đọng nào chưa xử lý? | |
| Đề xuất bước tiếp theo | |

**Người xác nhận:** _____________ **Ngày:** _____________
