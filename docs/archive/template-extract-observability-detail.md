# Template v2 — Observability (OTel tracing + Client Telemetry)

> Tài liệu con của [`template-extract-from-heineken-plan.md`](./template-extract-from-heineken-plan.md), mở rộng Phase 8 (Logger + Testing).
> Mô tả **chi tiết hiện trạng** 2 hệ thống observability trong Heineken landing page + cách port sang template.
> Nguồn gốc: `src/instrumentation.ts`, `src/shared/lib/requestTracing.ts`, `src/modules/telemetry/*`, `src/shared/components/Telemetry`, `src/app/global-error.tsx`, `docs/REQUEST_TRACING.md`, `docs/TELEMETRY_CLIENT_MAINTENANCE.md`.

---

## 0. Có 2 hệ thống độc lập — đừng gộp

| | Lớp 1 — Server request tracing | Lớp 2 — Client telemetry (RUM/analytics) |
|---|---|---|
| Chạy ở đâu | Next.js server (SSR, Route Handler, `/_next/image`) | Browser |
| Công nghệ | `@vercel/otel` (OpenTelemetry chuẩn) | Tự viết (không dùng OTel ở browser) |
| Đích đến | OTel Collector → Tempo + spanmetrics | Load balancer → **service ngoài** (`analytics-ingestion`) → Redis + ClickHouse |
| Trạng thái | Đang chạy (completion log tắt mặc định, bật khi cần) | **Đang tắt** (`NEXT_PUBLIC_TELEMETRY_ENABLED=false`), thiếu ingestion service |
| Phụ thuộc ngoài | OTel Collector | Redis, ClickHouse, Prometheus, ingestion service riêng |
| Độ phức tạp port | Thấp — tự chứa, port thẳng | Cao — phải quyết định kiến trúc ingestion cho template |

Port Lớp 1 trước, độc lập. Lớp 2 cần 1 quyết định kiến trúc trước khi code (mục 3.1).

---

## 1. Kiến trúc tổng quan

```
                        ┌─────────────────────────────────────────┐
                        │              Browser                     │
                        │  Telemetry component (RUM tự viết)        │
                        │  session/page/activity/vital/error JSON   │
                        └───────────────┬───────────────────────────┘
                                        │ POST /telemetry/v1/events
                                        │ (sendBeacon → fallback fetch keepalive)
                        ┌───────────────▼───────────────────────────┐
                        │  Load balancer — route theo path           │
                        └───────────────┬───────────────────────────┘
                                        │
                        ┌───────────────▼───────────────────────────┐
                        │  analytics-ingestion:8080/v1/events (NGOÀI)│
                        │  Redis (presence) · ClickHouse · Prometheus│
                        └─────────────────────────────────────────────┘

                        ┌─────────────────────────────────────────┐
Next.js server request  │  instrumentation.ts → registerOTel()      │
──────────────────────▶ │  requestIdPropagator + spanProcessor      │──▶ OTLP :4318 ──▶ Collector ──▶ Tempo + spanmetrics
                        │  (chỉ xử lý span canonical BaseServer.    │
                        │   handleRequest)                          │
                        └─────────────────────────────────────────┘
```

**Điểm mấu chốt:** `/telemetry/v1/events` **không phải** Route Handler trong app Next — nó được hạ tầng (load balancer/Apache) route sang service khác hoàn toàn. Repo hiện tại **không có** file `src/app/api/telemetry/**`.

---

## 2. Lớp 1 — Server request tracing (OpenTelemetry)

### 2.1 File cần tạo lại

| File gốc | Nội dung | Port |
|---|---|---|
| `src/instrumentation.ts` | Next.js `register()` hook, gọi 1 lần lúc server boot | Copy nguyên, đổi `serviceName` fallback |
| `src/shared/lib/requestTracing.ts` | `requestIdPropagator`, `requestTracingSpanProcessor`, helper sanitize | Copy nguyên |
| `src/shared/lib/requestTracing.test.ts` | Test cho sanitize/propagator | Port sang Vitest (Phase 8) |

```ts
// instrumentation.ts
export function register() {
  registerOTel({
    serviceName: process.env.OTEL_SERVICE_NAME || '<ten-template>-web',   // đổi fallback
    propagators: ['auto', requestIdPropagator],
    spanProcessors: [requestTracingSpanProcessor, 'auto'],
  });
}
```

### 2.2 `requestIdPropagator`

- Đọc header `X-Request-ID` từ request đến, validate regex `^[A-Za-z0-9._:-]{1,64}$`.
- Gắn vào OTel `Context` qua `createContextKey`, **không** propagate ra outbound request (đây là correlation ID đầu vào, không phải distributed trace ID để forward tiếp).
- Không throw — invalid/absent → context không đổi.

### 2.3 `requestTracingSpanProcessor`

- Chỉ xử lý **span canonical**: `kind === SERVER && attributes['next.span_type'] === 'BaseServer.handleRequest'`. Bỏ qua mọi span khác (fetch instrumentation, DB, v.v.) — tránh double-processing.
- **KHÔNG thêm `HttpInstrumentation` riêng** — Next.js đã có span server-side, thêm instrumentation sẽ tạo span HTTP thứ 2 chồng lên.
- `onStart`: sanitize attributes + gắn `app.request_id` nếu hợp lệ.
- `onEnd`:
  - Xóa attribute nhạy cảm: `url.query`, `http.query`, bất kỳ tên chứa `authorization`/`cookie`, `url.full`, `http.url` (giữ lại path đã bỏ query).
  - Ghi 1 dòng JSON ra `stdout` **CHỈ KHI** `OTEL_REQUEST_COMPLETION_LOG_ENABLED=true` — mặc định tắt, chỉ bật tạm thời khi cần diagnose (load test, sự cố).
  - Dùng `WeakSet` tránh log trùng nếu `onEnd` bị gọi nhiều lần cho cùng span.
- Toàn bộ processor **fail-open**: mọi lỗi bị nuốt trong `try/catch`, không bao giờ ảnh hưởng response thật.

### 2.4 Completion log format

```json
{
  "event": "next_server_request_complete",
  "requestId": "abc-123", "traceId": "...", "spanId": "...",
  "serviceInstanceId": "landing-page-01",
  "method": "GET", "path": "/vi/",
  "statusCode": 200,
  "startedAt": "2026-09-11T00:00:00.000Z",
  "endedAt": "2026-09-11T00:00:00.280Z",
  "durationMs": 280,
  "spanStatus": "OK"
}
```

- `spanStatus`: `ERROR` nếu OTel status ERROR hoặc `statusCode >= 500`; `OK` nếu có status/statusCode; else `UNSET`.
- `serviceInstanceId = null` nếu thiếu `service.instance.id` trong resource attributes — **cố ý để lộ lỗi cấu hình**, không tự tạo fallback.

### 2.5 Env

```env
OTEL_SERVICE_NAME=<ten-template>-web
OTEL_EXPORTER_OTLP_ENDPOINT=http://<collector-host>:4318
OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
OTEL_RESOURCE_ATTRIBUTES=service.version=<commit>,deployment.environment.name=<env>,service.instance.id=<node-id>
OTEL_REQUEST_COMPLETION_LOG_ENABLED=false
OTEL_TRACES_SAMPLER=always_on          # chỉ đợt load-test có kiểm soát
NODE_APP_INSTANCE=                      # PM2 instance id, gộp vào service.instance.id (xem instrumentation.ts)
```

### 2.6 Checklist port Lớp 1

- [ ] Copy `instrumentation.ts` + `requestTracing.ts`, đổi `serviceName` fallback
- [ ] Port test sang Vitest: sanitize attributes, propagator valid/invalid request-id, completion log shape
- [ ] Verify: 1 request → đúng 1 canonical span, `app.request_id` khớp header gửi lên
- [ ] Verify: bật `OTEL_REQUEST_COMPLETION_LOG_ENABLED=true` tạm thời → thấy log stdout, tắt lại sau
- [ ] Verify: span/log **không** chứa query string, cookie, authorization
- [ ] Trỏ exporter vào endpoint không tồn tại → request vẫn trả response bình thường (fail-open)

---

## 3. Lớp 2 — Client telemetry (RUM tự viết)

### 3.1 Quyết định kiến trúc ingestion cho template ⚠️ chốt trước khi code

Bản gốc giả định có sẵn `analytics-ingestion` service (Redis + ClickHouse + Prometheus) — **không khả thi để chạy trong template** (thiếu hạ tầng, thiếu service).

Đề xuất cho template — **giữ nguyên toàn bộ contract client, đổi đích đến**:

```
Browser → POST /api/telemetry  (Route Handler THẬT trong app, không phải path ảo qua LB)
             └─ verify Content-Type + kích thước body
             └─ log qua src/core/logger (Phase 8) dạng structured, kèm requestId
             └─ (tùy chọn) đẩy vào OTel Logs API cùng pipeline Lớp 1
             └─ trả 204 luôn (kể cả log lỗi) — không bao giờ để client thấy lỗi
```

- Giữ nguyên `sendTelemetryBatch` (transport, same-origin check) — chỉ đổi `CONFIG.TELEMETRY_ENDPOINT` thành `/api/telemetry`.
- Đây là **stub cho template/demo**. Khi fork thành project thật có traffic lớn, thay Route Handler bằng ingestion service riêng (Redis/ClickHouse) — contract event không đổi, chỉ đổi nơi nhận.
- Ghi rõ trong README: "đây là điểm mở rộng, không phải production-grade ingestion".

### 3.2 File cần tạo lại + trách nhiệm

| File gốc | Trách nhiệm | Port |
|---|---|---|
| `shared/components/Telemetry/index.tsx` | `'use client'`, mount 1 lần. `useReportWebVitals`, theo dõi `pathname` → page_view, listener `pointerdown/keydown/input/touchstart/scroll` (throttle) → activity, `window error`(capture) + `unhandledrejection` → client_error, `pagehide`/`visibilitychange=hidden` → flush | Copy nguyên |
| `modules/telemetry/entity.ts` | Discriminated union event contract, chuẩn hóa route (ẩn slug thật → `/[locale]/[[...slug]]`), chuẩn hóa locale, redact PII (URL, Bearer/JWT, email, số điện thoại) trước khi rời browser | Copy nguyên, xem 4. đổi tên |
| `modules/telemetry/session.ts` | Pure function: resolve session mới/gia hạn, throttle activity dùng chung nhiều tab, jitter flush | Copy nguyên |
| `modules/telemetry/telemetryPresenter.ts` | Giữ session ở `localStorage`, phối hợp nhiều tab qua `BroadcastChannel`, dedupe error/web-vital, gom batch (10), flush ngẫu nhiên 500–1500ms | Copy, đổi namespace key (mục 4) |
| `modules/telemetry/telemetryRepository.ts` | `sendBeacon` → fallback `fetch(keepalive)`, chỉ same-origin path | Copy nguyên |
| `app/providers.tsx` | Mount `<Telemetry locale={locale} />` | Giữ vị trí mount |
| `app/global-error.tsx` | Error boundary gốc (thay cả cây app) → `trackClientError('global_error', ...)` + `flush()` ngay | Copy pattern, giữ trong template làm ví dụ error boundary |
| **`app/api/telemetry/route.ts`** | **MỚI** — nhận batch, log, trả 204 | Viết mới (3.1) |

### 3.3 Event contract v1

Field chung mọi event: `schemaVersion:1, eventId, eventName, occurredAt, sessionId, route, locale, release, deviceCategory, sampleRate:1, data`.

| Event | Trạng thái gốc | Ảnh hưởng session | Khi nào bắn |
|---|---|---|---|
| `session_start` | tự động | tạo session mới | Presenter tự chèn, không gọi tay |
| `page_view` | đã chạy | tạo/gia hạn | mount + đổi pathname, dedupe theo `locale:route` trong 1s |
| `activity` | đã chạy | tạo/gia hạn | trusted `pointerdown/keydown/input/touchstart/scroll`, throttle 60s/tab dùng chung |
| `web_vital` | đã chạy | KHÔNG gia hạn | `useReportWebVitals`, dedupe theo `metric.id`, sample 100% |
| `client_error` | đã chạy | KHÔNG gia hạn | `window error`, `unhandledrejection`, `global-error.tsx`; dedupe theo fingerprint 10s |
| `registration_view/start/submit/success/rejected/failed` | **contract có, chưa flow nào gọi** | success/rejected/failed KHÔNG gia hạn | để sau khi tích hợp flow đăng ký thật trong template |

`data` là discriminated union theo `eventName` (`TelemetryEventPayloadMap`) — **giữ type-safe, không hạ xuống `Record<string, unknown>`**.

### 3.4 Session semantics — dễ code sai nếu không đọc kỹ

1. Field lưu là **`lastEngagementAt`**, không phải `lastEventAt` — event non-engagement (web_vital, client_error) đến trễ **không được** gia hạn session.
2. Session hết hạn sau **30 phút** không có engagement.
3. Session mới tạo khi: chưa có session lưu, **hoặc** đã hết hạn **và** event hiện tại thuộc nhóm engagement (`activity, page_view, registration_start/submit/view`).
4. Non-engagement event đến sau khi session hết hạn → vẫn gắn vào session cũ (không tạo mới, không gia hạn).
5. `session_start` được Presenter tự chèn vào đầu queue khi phát hiện `isNew`, kể cả khi event gốc không phải page_view (vd global error render đầu tiên vẫn tạo được session).

### 3.5 Phối hợp nhiều tab

- `localStorage` key riêng cho last-activity + `BroadcastChannel` cùng tên → các tab cùng origin chia sẻ throttle 60s, giảm trùng lặp network.
- Đây **chỉ là giảm tải, không phải lock phân tán** — 2 tab vẫn có thể race trước khi nhận update của nhau. Ingestion (hoặc Route Handler template) vẫn phải tự dedupe theo `eventId`/session.

### 3.6 Batching & transport

- Batch tối đa **10 event**/request.
- Flush random **500–1500ms** (jitter, tránh spike đồng loạt).
- `pagehide` + `visibilitychange → hidden` → flush ngay phần đang chờ.
- Transport: `navigator.sendBeacon` trước → fallback `fetch(keepalive:true)`.
- Chỉ chấp nhận **same-origin path** (`endpoint.startsWith('/') && !startsWith('//')`) — chặn gửi nhầm ra domain ngoài.
- Lỗi request: không retry vô hạn, không bao giờ throw ra ứng dụng.

### 3.7 Privacy / redaction (client-side, defense-in-depth)

Trước khi rời browser, `redactSensitiveText` xử lý message/stack lỗi:
- URL → `[redacted-url]`
- query param value → `[redacted]`
- `Bearer <token>` → `Bearer [redacted]`
- chuỗi giống JWT (`eyJ...`) → `[redacted-token]`
- email → `[redacted-email]`
- chuỗi giống số điện thoại → `[redacted-number]`
- Giới hạn độ dài: message 500 ký tự, stack 4000 ký tự.

Route Handler / ingestion phía server **vẫn phải tự validate lại** (không tin client): allowlist field, reject batch quá lớn, không log Authorization/cookie/OTP/body.

### 3.8 Env & rollout flag

```env
NEXT_PUBLIC_TELEMETRY_ENABLED=false          # build-time switch DUY NHẤT — đổi phải rebuild
NEXT_PUBLIC_TELEMETRY_ENDPOINT=/api/telemetry   # đổi từ /telemetry/v1/events (xem 3.1)
NEXT_PUBLIC_TELEMETRY_RELEASE=<commit-sha>
```

- Chỉ 1 feature flag — không có kill-switch riêng theo loại event.
- `NEXT_PUBLIC_*` → đóng cứng lúc build, đổi giá trị phải build/deploy lại.
- Nguyên tắc fail-open giữ nguyên: lỗi analytics **không bao giờ** được làm hỏng landing page.

### 3.9 Checklist port Lớp 2

- [ ] Copy 5 file module + component theo bảng 3.2, đổi namespace (mục 4)
- [ ] Viết `app/api/telemetry/route.ts` (3.1) — nhận batch, log qua `core/logger`, luôn trả 204
- [ ] `CONFIG.TELEMETRY_ENDPOINT` trỏ `/api/telemetry`
- [ ] Giữ nguyên: session 30 phút, throttle activity 60s, batch 10, flush jitter 500–1500ms
- [ ] Test (Vitest, xem mục 5): route normalize, redact PII, device boundary (mobile ≤600, tablet ≤1024), session 30 phút, non-engagement không gia hạn, shared-activity throttle, flush jitter
- [ ] Test tay trên browser thật: Strict Mode, reload, back/forward, BFCache, nhiều tab, storage bị chặn (private mode), `pagehide`, offline, endpoint lỗi, age gate

---

## 4. Đổi tên — "eventale" là leftover từ project khác

| Chỗ | Giá trị cũ | Đổi thành |
|---|---|---|
| `OTEL_SERVICE_NAME` fallback (`instrumentation.ts`) | `'eventale-hub-web'` | `'<ten-template>-web'` |
| `localStorage` key session | `'eventale:telemetry-session:v2'` | `'<ten-template>:telemetry-session:v1'` |
| `localStorage` key last-activity | `'eventale:telemetry-last-activity:v1'` | `'<ten-template>:telemetry-last-activity:v1'` |
| `BroadcastChannel` name | `'eventale:telemetry-activity:v1'` | `'<ten-template>:telemetry-activity:v1'` |
| TraceQL ví dụ trong `REQUEST_TRACING.md` | `resource."service.name" = "eventale-hub-web"` | khớp `OTEL_SERVICE_NAME` mới |

Giữ nguyên **schemaVersion số** (không phải tên) — đổi tên namespace không phá vỡ contract event.

---

## 5. Test — port sang Vitest (bỏ `tsc + node` ad-hoc)

Bản gốc chạy qua `yarn test:telemetry` = `tsc -p tsconfig.telemetry-tests.json && node .../entity.test.js && node .../session.test.js` — không phải test runner thật.

Template (Phase 8 của plan chính) → **Vitest**:

```
entity.test.ts    → normalizeTelemetryRoute (có/không locale prefix, slug tĩnh vs động, quá dài)
                  → normalizeTelemetryLocale, resolveTelemetryDeviceCategory (biên 600/1024)
                  → createClientErrorData (redact URL/Bearer/JWT/email/phone, cắt độ dài)
session.test.ts  → resolveTelemetrySession (mới/gia hạn/hết hạn/non-engagement không gia hạn)
                  → canSendSharedActivity (throttle 60s)
                  → resolveTelemetryFlushDelay (trong khoảng 500–1500ms)
requestTracing.test.ts → sanitizeCanonicalServerSpanAttributes (xóa query/cookie/auth)
                       → validateRequestId (regex, độ dài)
                       → completion log shape
```

---

## 6. Checklist tổng — trước khi coi Observability "xong" trong template

- [ ] `yarn build` → grep `.next/` → không rò secret/token vào bundle client qua telemetry
- [ ] 1 request thật → đúng 1 canonical span, `app.request_id` khớp, không có query/cookie/auth trong span
- [ ] Bật `NEXT_PUBLIC_TELEMETRY_ENABLED=true` (dev) → mở DevTools Network → thấy batch POST `/api/telemetry`, payload đúng contract
- [ ] Đóng/mở nhiều tab → activity chỉ gửi throttle chung, không nhân bản theo số tab
- [ ] Test route/session/redaction xanh (Vitest)
- [ ] README ghi rõ: `/api/telemetry` là stub demo, hướng dẫn thay bằng ingestion service thật khi lên production traffic lớn
- [ ] Đổi tên `eventale` xong xuôi — `grep -rn "eventale" src/` = 0

---

## 7. Tham chiếu nguyên văn (repo Heineken)

Đừng tóm tắt lại — mang nguyên 2 file này qua, đổi số liệu môi trường:

- [`docs/TELEMETRY_CLIENT_MAINTENANCE.md`](../docs/TELEMETRY_CLIENT_MAINTENANCE.md) — đầy đủ product decision, event contract, privacy rule
- [`docs/REQUEST_TRACING.md`](../docs/REQUEST_TRACING.md) — đầy đủ lệnh smoke test, TraceQL, checklist deploy verification
