# Hướng dẫn maintain client telemetry

Cập nhật lần cuối: 2026-08-22

## 1. Mục đích và ranh giới hiện tại

Client telemetry đo lượt truy cập, tương tác thật, hiệu năng trên thiết bị người dùng và lỗi trình
duyệt. Nó bổ sung cho `@vercel/otel`, vốn instrument phía Next.js server. Telemetry không bao giờ
được trở thành dependency bắt buộc của render trang, xác thực hoặc đăng ký vé.

Phía browser đã hoàn thiện contract/nền tảng. Vẫn cần analytics ingestion service độc lập trước khi
bật production. Contract funnel đăng ký đã có, nhưng chưa component hoặc business flow đăng ký nào
phát các event này.

## 2. Các quyết định sản phẩm cố định

- Chỉ dùng một build-time switch: `NEXT_PUBLIC_TELEMETRY_ENABLED`.
- Một visitor thực tế được tính từ page view ban đầu, kể cả trước khi xác nhận age gate. Tương tác
  tin cậy với age gate cũng được tính activity.
- Web Vitals ban đầu thu 100%. Mỗi event mang `sampleRate: 1`. Chỉ thêm sampling khi tải hoặc chi
  phí lưu trữ đo được chứng minh là cần thiết.
- Source hiện vẫn cho chọn `analytics: false` trong cookie preferences. Không bật telemetry trước
  khi giao diện/chính sách cookie được phát hành đồng bộ với target policy đã xác nhận là không có
  nhánh từ chối analytics.
- Analytics là fail-open. Có thể mất telemetry khi dependency analytics lỗi; không được làm hỏng
  landing page.
- Telemetry không được thay đổi flow, validation, API contract hoặc hành vi cấp vé hiện tại.

## 3. Luồng end-to-end

```text
Browser
  |-- session/page/activity/RUM/error JSON
  `-- POST /telemetry/v1/events
            |
            `-- Load balancer định tuyến theo path
                  |
                  `-- analytics-ingestion:8080/v1/events
                        |-- Redis: cửa sổ engaged presence
                        |-- ClickHouse: analytics/RUM bền vững
                        `-- Prometheus: aggregate ingestion metrics

Các landing node
  `-- OTLP HTTP/protobuf :4318 --> OTel Collector --> Tempo + spanmetrics
```

Browser không gửi custom event JSON tới OpenTelemetry Collector. Ingestion service validate và bổ
sung dữ liệu, quản lý visitor identity, cập nhật Redis và ghi ClickHouse.

## 4. Trách nhiệm theo source file

| File                                           | Trách nhiệm                                                                          |
| ---------------------------------------------- | ------------------------------------------------------------------------------------ |
| `src/shared/components/Telemetry/index.tsx`    | Browser listeners, theo dõi pathname, callback Web Vitals, flush theo page lifecycle |
| `src/modules/telemetry/entity.ts`              | Discriminated event contract có version, chuẩn hóa route/device, redact lỗi          |
| `src/modules/telemetry/session.ts`             | Rule thuần cho session, shared-activity interval và flush jitter                     |
| `src/modules/telemetry/telemetryPresenter.ts`  | Lưu session, batch, dedupe, phối hợp nhiều tab và public tracking methods            |
| `src/modules/telemetry/telemetryRepository.ts` | Same-origin fail-open transport bằng `sendBeacon`, fallback `fetch`                  |
| `src/app/providers.tsx`                        | Mount client telemetry boundary một lần trong application tree theo locale           |
| `src/app/global-error.tsx`                     | Ghi nhận lỗi thay thế toàn bộ application tree bình thường                           |

## 5. Event contract v1

Mọi event đều có:

```ts
{
  schemaVersion: 1;
  eventId: string;
  eventName: TelemetryEventName;
  occurredAt: string;
  sessionId: string;
  route: string;
  locale: string;
  release: string;
  deviceCategory: 'mobile' | 'tablet' | 'desktop' | 'unknown';
  sampleRate: 1;
  data: EventSpecificPayload;
}
```

`eventName` và `data` là một discriminated union. Không được làm yếu type thành hai union
string/object độc lập hoặc `Record<string, unknown>`.

| Event                   | Trạng thái client | Ảnh hưởng session            | Xử lý dự kiến ở ingestion                             |
| ----------------------- | ----------------- | ---------------------------- | ----------------------------------------------------- |
| `session_start`         | Tự động           | Đánh dấu session mới         | Chỉ lưu một lần trên mỗi logical session              |
| `page_view`             | Đã triển khai     | Tạo/gia hạn session          | Lưu; page view đầu session xác lập active             |
| `activity`              | Đã triển khai     | Tạo/gia hạn session          | Chỉ cập nhật Redis; không lưu mọi ping vào ClickHouse |
| `web_vital`             | Đã triển khai     | Không gia hạn session có sẵn | Lưu ClickHouse                                        |
| `client_error`          | Đã triển khai     | Không gia hạn session có sẵn | Sanitize, fingerprint và lưu/aggregate                |
| `registration_view`     | Mới có contract   | Tạo/gia hạn session          | Lưu sau khi tích hợp flow                             |
| `registration_start`    | Mới có contract   | Tạo/gia hạn session          | Lưu sau khi tích hợp flow                             |
| `registration_submit`   | Mới có contract   | Tạo/gia hạn session          | Lưu sau khi tích hợp flow                             |
| `registration_success`  | Mới có contract   | Không gia hạn session        | Chỉ chấp nhận từ kết quả server đáng tin cậy          |
| `registration_rejected` | Mới có contract   | Không gia hạn session        | Lưu rejection reason thuộc allowlist                  |
| `registration_failed`   | Mới có contract   | Không gia hạn session        | Lưu technical failure reason thuộc allowlist          |

`occurredAt` do browser gửi chỉ phục vụ sắp xếp event và không đáng tin tuyệt đối. Redis presence và
ingestion SLO phải sử dụng thời gian nhận tại server.

## 6. Session semantics

Session được lưu ở `eventale:telemetry-session:v2`, gồm `id` và `lastEngagementAt`.

Quy tắc:

1. Event quan sát được đầu tiên tạo session. Nhờ đó global error ngay lần render đầu vẫn được ghi
   nhận.
2. Engagement trong vòng 30 phút giữ session cũ và cập nhật `lastEngagementAt`.
3. Engagement tại hoặc sau mốc 30 phút tạo session mới và phát `session_start`.
4. Web Vital, client error hoặc registration result đến trễ vẫn gắn với session có sẵn, không tạo
   hoặc gia hạn session sau timeout.
5. Ingestion phải deduplicate retry theo `eventId` và áp dụng logical uniqueness cho `session_start`
   theo visitor/session vì nhiều tab vẫn có thể race.

Không đổi `lastEngagementAt` thành `lastEventAt`; nếu làm vậy, RUM/error nền có thể tạo lượt truy
cập giả.

## 7. Định nghĩa engaged active

- `page_view` đầu tiên của session xác lập active.
- Sau đó chỉ trusted `pointerdown`, `keydown`, `input`, `touchstart` hoặc scroll đã throttle khi tab
  visible mới gia hạn active.
- Page view và trusted interaction trên age gate được tính theo quyết định sản phẩm.
- Timer, polling, animation, background request, tab mở nhưng idle và DOM event do script tạo không
  gia hạn active.
- Ingestion cập nhật Redis bằng thời gian server và loại/đếm member ngoài cửa sổ năm phút.

Page view mang `navigationKind: initial | client_navigation`. Ingestion không được dùng mọi page
view sau đó như heartbeat vô điều kiện; page view đầu tiên cộng với activity event mới là tín hiệu
presence chuẩn.

## 8. Phối hợp nhiều tab

Activity sử dụng cả local storage (`eventale:telemetry-last-activity:v1`) và `BroadcastChannel`
(`eventale:telemetry-activity:v1`). Các tab dùng chung cửa sổ gửi 60 giây để giảm network trùng.

Đây chỉ là biện pháp giảm tải, không phải distributed lock. Ingestion vẫn phải
deduplicate/rate-limit vì hai tab có thể race trước khi nhận cập nhật của nhau.

## 9. Batching và hành vi khi lỗi

- Batch tối đa 10 event.
- Flush bình thường random từ 500 đến 1.500 ms để tránh toàn bộ campaign cùng tạo request spike ở
  giây thứ nhất.
- `pagehide` và visibility hidden flush event đang chờ.
- Transport thử `navigator.sendBeacon` trước, sau đó fallback `fetch` với `keepalive`.
- Chỉ chấp nhận same-origin path như `/telemetry/v1/events`.
- Request lỗi không retry vô hạn và không phát lỗi ra ứng dụng.

Load balancer chỉ route `/telemetry/v1/events` đến ingestion. Health/readiness của landing không
được phụ thuộc ingestion, Redis, ClickHouse, Collector, Tempo, Prometheus hoặc Grafana.

## 10. Privacy và server validation

Client loại query/dynamic path, redact full URL, bearer/JWT-like value, email và chuỗi giống số điện
thoại, đồng thời giới hạn kích thước lỗi. Đây chỉ là defense in depth.

Ingestion bắt buộc phải tự:

- Từ chối event/field không biết và batch quá lớn.
- Validate Web Vital number hữu hạn và enum thuộc allowlist.
- Không lưu Authorization, cookie value, form/OTP value, request/response body, email, phone, raw
  user ID hoặc raw dynamic URL.
- Tạo/đọc first-party visitor cookie và chỉ lưu hash/HMAC phía server.
- Suy ra `site` và `environment` từ server config đáng tin cậy, không lấy từ browser.
- Sanitize và fingerprint lỗi thêm lần nữa.

## 11. Chính sách Web Vitals

Version 1 gửi 100% Web Vitals được hỗ trợ và ghi `sampleRate: 1`. Quyết định này áp dụng cho ước
tính campaign 20.000 visitor ban đầu để dashboard giữ đủ chi tiết route/device/release.

Trước khi đổi tỷ lệ, phải đo ingestion RPS, batch size, ClickHouse insert latency, queue/drop rate,
disk growth và dashboard lag. Nếu tương lai thêm sampling, phải chọn session một cách deterministic
và cập nhật `sampleRate`; không random riêng từng metric.

## 12. Quy tắc tích hợp funnel đăng ký

Contract đã sẵn sàng nhưng flow chưa phát registration event. Khi tích hợp sau này:

- Không thêm screen, validation, retry hoặc thay đổi hành vi cấp vé.
- Chỉ phát `registration_success` từ kết quả server thành công đáng tin cậy.
- Map sold-out, duplicate, validation và rate-limit vào rejection reason thuộc allowlist.
- Map network, timeout, dependency và server failure vào failure reason thuộc allowlist.
- Chỉ dùng correlation/request identifier an toàn; không gửi ticket code, OTP, phone, email hoặc
  request body.
- Ingestion phải deduplicate submit/result retry.

## 13. Cấu hình và rollout

```dotenv
NEXT_PUBLIC_TELEMETRY_ENABLED=false
NEXT_PUBLIC_TELEMETRY_ENDPOINT=/telemetry/v1/events
NEXT_PUBLIC_TELEMETRY_RELEASE=<immutable-commit-sha>
```

Chỉ có một feature flag theo quyết định hiện tại. Vì là `NEXT_PUBLIC_*`, giá trị được đóng vào lúc
`next build`; thay đổi yêu cầu build/deploy mới. Nếu telemetry gây sự cố, tắt toàn bộ client
telemetry và redeploy, hoặc tạm chặn telemetry path tại load balancer. Version 1 không có kill
switch riêng theo từng loại event.

Không bật flag trước khi ingestion, load-balancer route, server validation, secrets,
Redis/ClickHouse và đợt phát hành cookie policy đã sẵn sàng.

## 14. Test và checklist maintain

Chạy:

```text
yarn test:telemetry
yarn typecheck
yarn lint
yarn build
```

Telemetry tests bao phủ route/privacy normalization, device boundary, event metadata, mốc session 30
phút, non-engagement event đến trễ, shared activity interval và flush jitter.

Trước production còn phải xác minh bằng browser thật: Strict Mode, reload, App Router navigation,
back/forward, BFCache, nhiều tab, storage bị chặn, page hide, offline, ingestion lỗi và age gate.
Source/build tests không phải bằng chứng runtime hoặc Linux deployment.
