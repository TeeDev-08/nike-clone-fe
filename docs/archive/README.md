# Archive — tài liệu cũ, giữ lại để tham khảo lịch sử

Các file trong thư mục này **không còn là hướng đi hiện hành** — hoặc đã bị thay bằng phương án
khác, hoặc đã được áp dụng xong vào codebase. Đừng làm theo các file này mà không kiểm tra lại tài
liệu hiện hành được trỏ tới bên dưới.

## Nhóm: Cache Strapi

Lịch sử đề xuất, đọc theo đúng thứ tự đánh số để hiểu quá trình đổi hướng:

| # | File | Vì sao archive |
|---|---|---|
| 1 | [strapi-cache-01-webhook-ttl-proposal.md](strapi-cache-01-webhook-ttl-proposal.md) | Đề xuất đầu tiên — webhook + TTL dài, tính cho 1 instance duy nhất, chưa tính bài toán đa-container |
| 2 | [strapi-cache-02-4layer-redis-proposal.md](strapi-cache-02-4layer-redis-proposal.md) | Mở rộng thành 4 layer (Redis DIY + ISR + Redis Pub/Sub tự viết + CDN) sau khi phát hiện vấn đề đa-container. Bị thay vì quá nhiều code tự viết rủi ro cao (serialize `ReadableStream`, tự viết Pub/Sub) |
| 3 | [strapi-cache-03-isr-only-report.md](strapi-cache-03-isr-only-report.md) | Sau khi lead nới lỏng yêu cầu (chấp nhận stale 15 phút, không cần đồng bộ tức thời) — thử hướng chỉ dùng ISR cổ điển thuần, không Redis. Phát hiện vấn đề mới: node ít traffic có thể bị "bỏ quên" lâu hơn 15 phút |
| 4 | [strapi-cache-04-test-report-template.md](strapi-cache-04-test-report-template.md) | Mẫu báo cáo test cho phương án 3-layer tự viết (DIY Redis + ISR + Pub/Sub) — hết giá trị sử dụng vì đổi sang thư viện có sẵn |

**Phương án cuối cùng đang áp dụng**: dùng thư viện có sẵn
`@fortedigital/nextjs-cache-handler` (1 Redis dùng chung giải quyết cả 3 vấn đề trên cùng lúc,
không cần tự viết Pub/Sub). Xem:
[docs/guidelines/strapi-cache-fortedigital-plan.md](../guidelines/strapi-cache-fortedigital-plan.md)
và
[docs/guidelines/strapi-cache-fortedigital-rollout-5days.md](../guidelines/strapi-cache-fortedigital-rollout-5days.md).

## Nhóm: Auth httpOnly cookie

| File | Vì sao archive |
|---|---|
| [auth-httponly-cookie-proposal.md](auth-httponly-cookie-proposal.md) | Bản đề xuất v1 |
| [auth-httponly-cookie-implementation-v2.md](auth-httponly-cookie-implementation-v2.md) | Bản cập nhật v2 sau khi đối chiếu với cache/webhook — **chưa triển khai**, còn tham chiếu tới `strapi-cache-01-webhook-ttl-proposal.md` (đã lỗi thời theo nhóm trên) — cần đọc lại và đối chiếu với phương án cache mới nhất trước khi triển khai thật |

## Nhóm: Kế hoạch nâng cấp/tách template

| File | Vì sao archive | Lưu ý |
|---|---|---|
| [template-nextjs-upgrade-plan.md](template-nextjs-upgrade-plan.md) | Kế hoạch nâng cấp Next.js lên bản mới nhất — đã áp dụng xong vào codebase hiện tại | Tên cũ: `template-v1-plan.md` |
| [template-extract-from-heineken-plan.md](template-extract-from-heineken-plan.md) | Kế hoạch tách 1 template sạch từ dự án Heineken production | Tên cũ: `template-v2-plan.md`. **Không phải bản kế tiếp của file phía trên** — 2 kế hoạch khác mục đích hoàn toàn, chỉ tình cờ trùng cách đặt tên "v1"/"v2" trước đây |
| [template-extract-observability-detail.md](template-extract-observability-detail.md) | Tài liệu con của file phía trên, chi tiết phần OTel tracing + Client Telemetry | Tên cũ: `template-v2-observability.md` |

## Nhóm: Performance / Load test

| File | Vì sao archive |
|---|---|
| [loadtest-baseline-jmeter-report.md](loadtest-baseline-jmeter-report.md) | Báo cáo load test JMeter (nguồn `runs/jm-260830-040156`) — trạng thái "chưa đủ dữ liệu để chốt baseline" lúc lưu, cần chạy lại nếu muốn dùng làm baseline chính thức |

---

> Đổi tên file trong thư mục này ngày 2026-09-16 để rõ nghĩa hơn (tên cũ dùng số hiệu "v1"/"v2"
> gây hiểu lầm là các bản kế tiếp của cùng 1 tài liệu, trong khi thực chất nhiều file là các đề
> xuất/kế hoạch độc lập, khác mục đích).
