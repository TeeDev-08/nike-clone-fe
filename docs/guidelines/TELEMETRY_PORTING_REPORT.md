# Báo cáo triển khai Telemetry: Client RUM + Server Tracing

Tài liệu này để **mang sang dự án khác và triển khai lại y hệt** dự án nguồn (Heineken landing-page), không phải đoán.

- Nguồn: `w:\workspace\Heineken\landing-page`, Next.js 16.2.11 (App Router), React 19.2.5, TypeScript.
- Ngày viết: 2026-09-21.
- Toàn bộ source liên quan nằm **nguyên văn** ở phần Phụ lục A–D. Phần thân giải thích, hướng dẫn và test case.

**Trạng thái xác minh (đọc kỹ):**

| Hạng mục | Trạng thái |
|---|---|
| Unit test tại dự án nguồn: `yarn test:telemetry` (4 + 6 test) và `yarn test:request-tracing` (7 test) | Đã chạy, **pass hết** |
| Manual test case ở Mục 8 | **Chưa chạy**, viết dựa trên đọc code. Bên đích chạy và điền cột Kết quả |
| Mock server ở Phụ lục D | Mới kiểm tra cú pháp, **chưa chạy thực tế** |
| Behavior của `@vercel/otel` ở một số chỗ (xem Mục 9) | Đọc từ source/d.ts, chưa chạy. Có test case để xác nhận |
| Hạ tầng phía nhận (ingestion service, Collector, Tempo, Grafana) | **Không có trong repo nguồn**, chỉ có mô tả trong docs |

---

## 1. Tổng quan

Có **2 hệ thống độc lập**, dùng chung tên "telemetry" nhưng không chung code:

```text
┌──────────────── BROWSER ────────────────┐        ┌────────────── NEXT.JS SERVER ───────────────┐
│ A. Client telemetry (RUM, tự viết)      │        │ B. Server tracing (OpenTelemetry)            │
│  page_view / activity / web_vital /     │        │  instrumentation.ts → registerOTel           │
│  client_error / session_start           │        │  + requestIdPropagator (x-request-id)        │
│  queue → batch ≤10 → sendBeacon/fetch   │        │  + requestTracingSpanProcessor (sanitize/log)│
└───────────────┬─────────────────────────┘        └───────────────┬──────────────────────────────┘
                │ POST /telemetry/v1/events                        │ OTLP HTTP :4318
                ▼ (same-origin)                                    ▼
        Load balancer route theo path                      OTel Collector ─► Tempo (trace)
                ▼                                                          └► spanmetrics ► Prometheus
   analytics-ingestion service (NGOÀI repo)                                   Grafana xem cả hai
     ├ Redis (presence)   ├ ClickHouse   └ Prometheus
```

| | A. Client telemetry | B. Server tracing |
|---|---|---|
| Đo | Lượt truy cập, tương tác thật, Web Vitals, lỗi browser | Từng request Next.js xử lý: thời gian, status, request id |
| Code | `src/modules/telemetry/*`, `src/shared/components/Telemetry` | `src/instrumentation.ts`, `src/shared/lib/requestTracing.ts` |
| Bật/tắt | Build-time flag `NEXT_PUBLIC_TELEMETRY_ENABLED` | Có env `OTEL_*` thì export; log completion bật bằng `OTEL_REQUEST_COMPLETION_LOG_ENABLED=true` |
| Đích | Ingestion service (không phải Next) | Collector (OTLP) |
| Nếu đích chết | Mất event, app vẫn chạy | Mất span, app vẫn chạy |

**Nguyên tắc xuyên suốt: fail-open.** Telemetry không bao giờ được làm hỏng render, auth hay nghiệp vụ. Mọi `try/catch` trong code đều nuốt lỗi có chủ đích. Không "sửa" chúng thành throw.

**Điểm cần biết sớm:** repo nguồn **không có** Route Handler nhận `/telemetry/v1/events`. Load balancer chuyển path đó sang service khác. Nên nếu dự án đích chưa có server nhận, xem Mục 8.1 để test chỉ bằng cách kiểm tra dữ liệu gửi đi.

---

## 2. Điều kiện tiên quyết ở dự án đích

### 2.1 Phiên bản / dependency

| Thứ | Nguồn dùng | Ghi chú |
|---|---|---|
| Next.js | 16.2.11, App Router | Cần `next/navigation` (`usePathname`) và `next/web-vitals` (`useReportWebVitals`) |
| React | 19.2.5 | Component client dùng hook thường |
| `@vercel/otel` | `^2.1.3` | Cho Phần B |
| `@opentelemetry/api` | `^1.9.1` | Cho Phần B (`requestTracing.ts` import trực tiếp) |
| Test | `node:test` + `tsc` biên dịch ra CommonJS | Không cần Jest/Vitest. Có thể port sang Vitest |

Trong `package.json` nguồn còn có `@opentelemetry/api-logs`, `@opentelemetry/sdk-logs`, `@opentelemetry/instrumentation` nhưng **không file nào trong `src/` import chúng** (đã grep). **Không cần cài** cho việc port này.

### 2.2 Path alias (`tsconfig.json` → `compilerOptions.paths`)

Code telemetry dùng: `@config` (→ `./src/config`), `@modules/*` (→ `./src/modules/*`), `@shared/*` (→ `./src/shared/*`). Nếu dự án đích đặt tên khác thì sửa import trong 3 file: `telemetryPresenter.ts` (`@config`), `Telemetry/index.tsx` (`@modules/telemetry/...`), `global-error.tsx`.

`entity.ts` và `session.ts` **không import gì từ alias**. Điều này có chủ đích để test bằng `tsc` + `node` thuần. Giữ nguyên tính chất này.

### 2.3 Cấu trúc thư mục đích (giữ y nguyên đường dẫn nếu được)

```text
src/
  instrumentation.ts                              (B)
  config/index.ts                                 (thêm 3 key TELEMETRY_*)
  app/providers.tsx                               (mount <Telemetry/>)
  app/global-error.tsx                            (gọi trackClientError + flush)
  modules/telemetry/
    entity.ts  entity.test.ts
    session.ts session.test.ts
    telemetryPresenter.ts
    telemetryRepository.ts
  shared/components/Telemetry/index.tsx
  shared/lib/requestTracing.ts  requestTracing.test.ts   (B)
tsconfig.telemetry-tests.json
tsconfig.request-tracing-tests.json
```

---

## 3. Danh mục file và việc phải làm

Cột "Hành động": **Copy** = chép nguyên; **Sửa** = chép rồi chỉnh theo dự án (xem Mục 10); **Thêm** = thêm vào file có sẵn ở đích.

| File nguồn | Phụ lục | Hành động | Ghi chú |
|---|---|---|---|
| `src/modules/telemetry/entity.ts` | A1 | Sửa | `STATIC_ROUTE_SEGMENTS`, regex locale, ngưỡng device width; bỏ nhóm `registration_*` nếu không có funnel |
| `src/modules/telemetry/session.ts` | A2 | Copy | Hàm thuần |
| `src/modules/telemetry/telemetryRepository.ts` | A3 | Copy | Transport |
| `src/modules/telemetry/telemetryPresenter.ts` | A4 | Sửa | Prefix key `eventale:`, `ENGAGEMENT_EVENT_NAMES`, import `@config` |
| `src/shared/components/Telemetry/index.tsx` | A5 | Copy | Sửa import alias |
| `src/config/index.ts` (3 dòng) | A6 | Thêm | 3 key `TELEMETRY_*` |
| `src/app/providers.tsx` (1 dòng) | A7 | Thêm | Mount `<Telemetry locale={locale} />` |
| `src/app/global-error.tsx` (1 effect) | A7 | Thêm | `trackClientError` + `flush` |
| `src/instrumentation.ts` | B1 | Sửa | `serviceName` fallback; **có dead code**, xem 5.2 |
| `src/shared/lib/requestTracing.ts` | B2 | Sửa | Chỉ sửa prefix `eventale.request-id` nếu muốn |
| 3 file `*.test.ts` | C1–C3 | Copy | Đổi đường dẫn nếu cần |
| 2 file `tsconfig.*-tests.json` | C4–C5 | Copy | Sửa `include`/`rootDir` nếu đổi đường dẫn |
| `package.json` (script) | 4.5 | Thêm | `test:telemetry`, `test:request-tracing` |

---

## 4. Hướng dẫn triển khai Phần A (Client telemetry)

### 4.1 Copy module

Chép 5 file trong `src/modules/telemetry/` và `Telemetry/index.tsx`. Sau đó chạy typecheck. Kỳ vọng: không lỗi, ngoài lỗi alias/config chưa có.

### 4.2 Thêm config

Trong file config chung (nguồn: `src/config/index.ts`), thêm đúng 3 key:

```ts
TELEMETRY_ENABLED: process.env.NEXT_PUBLIC_TELEMETRY_ENABLED === 'true',
TELEMETRY_ENDPOINT: process.env.NEXT_PUBLIC_TELEMETRY_ENDPOINT || '/telemetry/v1/events',
TELEMETRY_RELEASE: process.env.NEXT_PUBLIC_TELEMETRY_RELEASE || 'development',
```

- Phải viết **tường minh** `process.env.NEXT_PUBLIC_...` (không destructure, không truy cập động) vì Next inline giá trị lúc build.
- **Đổi giá trị các biến này cần build lại.** Chạy lại container/process không đủ.
- Chỉ có **một** flag bật/tắt (`NEXT_PUBLIC_TELEMETRY_ENABLED`). Đây là quyết định sản phẩm của nguồn.

### 4.3 Mount component

Trong `providers.tsx` (client component, nhận `locale`), đặt `<Telemetry locale={locale} />` ở trong provider tree, **cùng cấp với `children`**:

```tsx
import Telemetry from '@shared/components/Telemetry';
// ...
<TurnstileProvider>
  <Telemetry locale={locale} />
  {children}
</TurnstileProvider>
```

- Nó `return null`, chỉ gắn listener. Mount **đúng 1 lần** cho cả app.
- Không bọc children bằng nó, để các Server Component trang không bị chuyển thành client.
- Cần biết `locale` (nguồn: lấy từ URL segment `/[locale]`). Nếu đích không có i18n theo URL, truyền hằng `'default'` hoặc lấy từ nơi khác. `normalizeTelemetryLocale` cắt còn ≤10 ký tự, lowercase, rỗng → `'unknown'`.

### 4.4 Nối global-error

Trong `src/app/global-error.tsx` (error boundary ở root, thay thế cả cây app nên component Telemetry **không còn sống**):

```tsx
import TelemetryPresenter from '@modules/telemetry/telemetryPresenter';

useEffect(() => {
  TelemetryPresenter.trackClientError(
    { locale, route: window.location.pathname },
    'global_error',
    error,
    error.digest,
  );
  TelemetryPresenter.flush();   // flush ngay, vì trang có thể bị đóng
}, [error, locale]);
```

`global-error.tsx` chỉ hoạt động ở production build (dev hiển thị overlay).

### 4.5 Script test

`package.json`:

```json
"test:telemetry": "tsc -p tsconfig.telemetry-tests.json && node node_modules/.cache/telemetry-tests/entity.test.js && node node_modules/.cache/telemetry-tests/session.test.js",
"test:request-tracing": "tsc -p tsconfig.request-tracing-tests.json && node node_modules/.cache/request-tracing-tests/requestTracing.test.js"
```

Kỳ vọng sau khi chạy: `test:telemetry` báo 4 test (entity) + 6 test (session) pass; `test:request-tracing` báo 7 test pass.

Nếu đích đã dùng Vitest/Jest, có thể đổi sang, nhưng giữ nguyên nội dung assert. Nếu vẫn dùng cách này, `tsconfig.*-tests.json` phải `extends` tsconfig gốc và `module: commonjs`, `moduleResolution: node`, `noEmit: false` (xem C4).

### 4.6 CI / env

- Nguồn set `NEXT_PUBLIC_TELEMETRY_RELEASE=$CI_COMMIT_SHA` trong `.gitlab-ci.yml` (2 chỗ, dòng 45 và 187) trước bước build. Đích làm tương tự với biến commit của CI đang dùng, để `release` trong event là commit bất biến.
- `NEXT_PUBLIC_TELEMETRY_ENABLED` không thấy set trong CI của nguồn (chỉ RELEASE). Cần xác định đích bật bằng file `.env*` hay biến CI.
- Không bật production trước khi: có nơi nhận events, đã route path ở load balancer, có validate phía server, đã thống nhất chính sách cookie/consent (Mục 9).

### 4.7 Những thứ ở môi trường đích cần kiểm tra thêm

- **CSP:** nguồn có `connect-src 'self' ...`. `sendBeacon`/`fetch` tới same-origin cần `'self'` trong `connect-src`. Nếu đích có CSP chặt hơn, cần có `'self'`.
- **Service worker / PWA:** nguồn dùng `@ducanh2912/next-pwa` với workbox. Chỉ `registerRoute` cho GET nên POST telemetry không bị cache. Nếu đích có SW tự viết, đảm bảo không chặn POST `/telemetry/*`.
- **Reverse proxy / middleware:** path telemetry phải tới được đích nhận. Với Next middleware/proxy có matcher theo locale, đảm bảo không rewrite/redirect path này.
- **Cache-Control production** của nguồn (`public, s-maxage=1, stale-while-revalidate=59`) áp cho `/(.*)`. Không ảnh hưởng POST, nhưng nếu tự làm Route Handler stub thì nhớ POST không bị cache.

### 4.8 Nếu dự án đích KHÔNG phải Next.js

`Telemetry/index.tsx` gắn chặt 2 API của Next. Thay:

- `usePathname()` → hook đọc pathname của router đang dùng.
- `useReportWebVitals(cb)` → gói `web-vitals` (`onCLS/onFCP/onINP/onLCP/onTTFB`, callback nhận `metric` cùng shape: `id, name, value, delta, rating, navigationType`).

`entity.ts`, `session.ts`, `telemetryPresenter.ts`, `telemetryRepository.ts` không phụ thuộc Next (chỉ `CONFIG`), giữ nguyên.

---

## 5. Hướng dẫn triển khai Phần B (Server tracing)

### 5.1 Cài và đặt file

```bash
yarn add @vercel/otel @opentelemetry/api
```

- `src/instrumentation.ts` là hook chuẩn của Next, tự chạy 1 lần khi server khởi động (Next 16 bật mặc định, không cần `experimental.instrumentationHook`). File phải ở `src/instrumentation.ts` (nếu dùng thư mục `src/`) hoặc gốc dự án.
- `src/shared/lib/requestTracing.ts` chứa toàn bộ logic custom.

### 5.2 Vấn đề đã phát hiện trong `instrumentation.ts` nguồn

Đoạn tính `serviceInstanceId` từ `OTEL_SERVICE_INSTANCE_ID` + `NODE_APP_INSTANCE` (PM2) **được tính ra nhưng không truyền vào `registerOTel`**, tức là dead code (nguồn: các dòng 6–12 của file). Hệ quả: hai biến env đó **không có tác dụng**. `service.instance.id` chỉ có nếu đặt qua `OTEL_RESOURCE_ATTRIBUTES` (đúng như `REQUEST_TRACING.md` hướng dẫn).

Chọn một trong hai khi port:

1. **Port nguyên trạng** (hành vi giống nguồn): giữ file như Phụ lục B1, chỉ dùng `OTEL_RESOURCE_ATTRIBUTES` cho `service.instance.id`. Có thể xoá đoạn dead code.
2. **Sửa cho đúng ý đồ** (khuyến nghị nếu chạy nhiều node PM2): truyền vào `registerOTel` qua `attributes` (field `attributes?: Attributes` có trong `Configuration` của `@vercel/otel@2.1.3`, đã xác nhận trong file `.d.ts`):

```ts
registerOTel({
  serviceName: process.env.OTEL_SERVICE_NAME || '<ten-du-an>-web',
  ...(serviceInstanceId ? { attributes: { 'service.instance.id': serviceInstanceId } } : {}),
  propagators: ['auto', requestIdPropagator],
  spanProcessors: [requestTracingSpanProcessor, 'auto'],
});
```

Phương án 2 **chưa chạy thử**. Kiểm chứng bằng test TC-S09.

### 5.3 Đổi tên

`process.env.OTEL_SERVICE_NAME || 'eventale-hub-web'` → đổi fallback theo dự án đích. Key `'eventale.request-id'` trong `createContextKey` chỉ là nhãn nội bộ, đổi hay không tuỳ ý.

### 5.4 Env

Tham chiếu `.env.pm2.example` của nguồn và `docs/REQUEST_TRACING.md`:

```dotenv
OTEL_SERVICE_NAME=<ten-du-an>-web
OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf            # hoặc http/json khi test bằng mock
OTEL_EXPORTER_OTLP_ENDPOINT=http://<collector-host>:4318
OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=http://<collector-host>:4318/v1/traces
OTEL_RESOURCE_ATTRIBUTES=service.version=<commit>,deployment.environment.name=<env>,service.instance.id=<node-id>
OTEL_REQUEST_COMPLETION_LOG_ENABLED=false            # chỉ 'true' (đúng chữ thường) mới bật
OTEL_TRACES_SAMPLER=always_on                        # chỉ khi load-test có kiểm soát
```

Quy tắc của nguồn:
- Log completion mặc định tắt. Bật chỉ trong khoảng chẩn đoán (so sánh `=== 'true'` nghiêm ngặt, `TRUE`/`1` không bật).
- Mỗi node một `service.instance.id` khác nhau. Không có fallback tự sinh (thiếu thì `serviceInstanceId: null` trong log, cố ý để lộ lỗi cấu hình).
- **Không** thêm `app.request_id`, trace id, span id, raw path, query vào dimension của Prometheus/spanmetrics (cardinality). Dimension nên giữ: service name, route template, method, status code, span status.
- **Không** thêm `HttpInstrumentation`: sẽ tạo span incoming thứ hai, phá giả định "1 request = 1 canonical span".

### 5.5 Cách hoạt động (để hiểu khi debug)

1. `registerOTel` dựng SDK. `propagators: ['auto', requestIdPropagator]` = propagator mặc định (W3C traceparent, baggage) cộng propagator custom.
2. `requestIdPropagator.extract` đọc header `x-request-id`. Nếu khớp `^[A-Za-z0-9._:-]{1,64}$` thì lưu vào context. `inject` là no-op có chủ đích (id chỉ để tương quan inbound, **không** truyền ra outbound).
3. `requestTracingSpanProcessor` chỉ xử lý **canonical span**: `kind === SERVER` và attribute `next.span_type === 'BaseServer.handleRequest'`.
   - `onStart`: sanitize attribute, gắn `app.request_id` nếu hợp lệ.
   - `onEnd`: sanitize lại (xoá `url.query`, `http.query`, tên chứa `authorization`/`cookie`, `url.full`, `http.url`; chuẩn hoá `url.path` và `http.target` về không có query). Nếu bật flag, in **1 dòng JSON** `next_server_request_complete` ra stdout, không lặp cho cùng span (`WeakSet`).
4. `spanProcessors: [requestTracingSpanProcessor, 'auto']`: processor custom đứng **trước** `'auto'` để sanitize xong rồi exporter mới thấy span.
5. Mọi lỗi trong processor bị nuốt (fail-open).

Schema dòng log (mọi trường luôn có mặt):

```json
{"event":"next_server_request_complete","requestId":"...|null","traceId":"32 hex","spanId":"16 hex",
 "serviceInstanceId":"...|null","method":"GET|null","path":"/vi/|null","statusCode":200,
 "startedAt":"ISO UTC","endedAt":"ISO UTC","durationMs":280,"spanStatus":"OK|ERROR|UNSET"}
```

`spanStatus`: `ERROR` nếu span status ERROR hoặc `statusCode >= 500`; ngược lại `OK` nếu span status OK **hoặc có statusCode** (nên 404 cũng là `OK`); `UNSET` nếu không có gì.

---

## 6. Đặc tả chi tiết Client telemetry

### 6.1 Kiến trúc lớp

```text
Telemetry component ──► TelemetryPresenter ──► telemetryRepository ──► mạng
(thu sự kiện, DOM)     (queue/batch/session/dedupe)  (sendBeacon→fetch)
                            │ dùng
                       entity.ts (contract, redact, normalize)
                       session.ts (rule thuần)
```

### 6.2 Cấu trúc event (contract v1)

Mọi event:

```ts
{
  schemaVersion: 1,
  eventId: string,            // crypto.randomUUID(), fallback `${Date.now()}-${random hex}`
  eventName: TelemetryEventName,
  occurredAt: string,         // new Date().toISOString(), giờ browser, KHÔNG đáng tin tuyệt đối
  sessionId: string,          // ≤128 ký tự
  route: string,              // đã chuẩn hoá, ≤256, không query
  locale: string,             // lowercase, ≤10
  release: string,            // ≤128
  deviceCategory: 'mobile'|'tablet'|'desktop'|'unknown',
  sampleRate: 1,
  data: <payload theo eventName>
}
```

Batch gửi đi: `{ "events": [ ...tối đa 10 ], "schemaVersion": 1 }`.

`eventName` và `data` là **discriminated union** (`TelemetryEventData<TName>`). Không được làm yếu thành 2 union độc lập hay `Record<string, unknown>`: mất khả năng bắt sai payload lúc compile.

| eventName | `data` | Ảnh hưởng session | Trạng thái ở nguồn |
|---|---|---|---|
| `session_start` | `{}` | (tự sinh khi session mới) | Tự động |
| `page_view` | `{ navigationKind: 'initial' \| 'client_navigation' }` | Engagement: tạo/gia hạn | Đang phát |
| `activity` | `{ kind: 'input'\|'keyboard'\|'pointer'\|'scroll'\|'touch' }` | Engagement | Đang phát |
| `web_vital` | `{ delta, id, name: 'CLS'\|'FCP'\|'FID'\|'INP'\|'LCP'\|'TTFB', navigationType, rating: 'good'\|'needs-improvement'\|'poor', value }` | Không gia hạn | Đang phát |
| `client_error` | `{ digest?, errorName, message, source: 'global_error'\|'unhandled_rejection'\|'window_error', stack? }` | Không gia hạn | Đang phát |
| `registration_view` / `_start` / `_submit` | `{ flow: 'ticket_registration', correlationId? }` | Engagement | **Chỉ có contract, chưa component nào phát** |
| `registration_success` | như trên | Không gia hạn | Chỉ có contract |
| `registration_rejected` | + `reason: 'duplicate'\|'not_eligible'\|'rate_limited'\|'sold_out'\|'unknown'\|'validation_failed'` | Không gia hạn | Chỉ có contract |
| `registration_failed` | + `reason: 'dependency_failed'\|'network_error'\|'server_error'\|'timeout'\|'unknown'` | Không gia hạn | Chỉ có contract |

Tập engagement (hằng `ENGAGEMENT_EVENT_NAMES`): `activity`, `page_view`, `registration_start`, `registration_submit`, `registration_view`. Mọi event khác là non-engagement.

**Ví dụ batch đầy đủ** (dùng làm mẫu để đối chiếu payload thật):

```json
{
  "schemaVersion": 1,
  "events": [
    { "deviceCategory": "desktop", "eventName": "session_start", "data": {},
      "eventId": "b6f1…", "locale": "vi", "occurredAt": "2026-09-21T03:00:00.120Z",
      "release": "9f3c2ab", "route": "/[locale]", "sampleRate": 1, "schemaVersion": 1,
      "sessionId": "0c7e…" },
    { "deviceCategory": "desktop", "eventName": "page_view", "data": { "navigationKind": "initial" },
      "eventId": "…", "locale": "vi", "occurredAt": "…", "release": "9f3c2ab",
      "route": "/[locale]", "sampleRate": 1, "schemaVersion": 1, "sessionId": "0c7e…" },
    { "deviceCategory": "desktop", "eventName": "activity", "data": { "kind": "scroll" }, "…": "…" },
    { "deviceCategory": "desktop", "eventName": "web_vital",
      "data": { "delta": 1234.5, "id": "v5-1758…", "name": "LCP", "navigationType": "navigate",
                "rating": "good", "value": 1234.5 }, "…": "…" },
    { "deviceCategory": "desktop", "eventName": "client_error",
      "data": { "errorName": "Error", "message": "boom [redacted-url] [redacted-email]",
                "source": "window_error", "stack": "Error: boom…" }, "…": "…" }
  ]
}
```

### 6.3 Bảng hằng số (mọi giá trị nằm trong code, không có nguồn nào khác)

| Hằng | Giá trị | File |
|---|---|---|
| `TELEMETRY_SCHEMA_VERSION` | `1` | entity.ts |
| `TELEMETRY_ACTIVITY_THROTTLE_MS` | 60 000 | session.ts |
| `TELEMETRY_FLUSH_DELAY_MIN_MS` / `MAX_MS` | 500 / 1500 | session.ts |
| `TELEMETRY_SESSION_TIMEOUT_MS` | 30 phút (1 800 000) | session.ts |
| `MAX_BATCH_SIZE` | 10 | presenter |
| `PAGE_VIEW_DEDUPE_WINDOW_MS` | 1000 | presenter |
| `ERROR_DEDUPE_WINDOW_MS` / `ERROR_DEDUPE_LIMIT` | 10 000 / 200 | presenter |
| `WEB_VITAL_DEDUPE_LIMIT` | 200 | presenter |
| `MAX_ERROR_MESSAGE_LENGTH` | 500 (cũng dùng cho `digest`) | entity.ts |
| `MAX_ERROR_STACK_LENGTH` | 4000 | entity.ts |
| `errorName` tối đa | 100 | entity.ts |
| `MAX_ROUTE_LENGTH` | 256 | entity.ts |
| `release` cắt | 128 ký tự | entity.ts |
| `locale` cắt | 10 ký tự | entity.ts |
| `MOBILE_MAX_WIDTH` / `TABLET_MAX_WIDTH` | 600 / 1024 | entity.ts |
| `STATIC_ROUTE_SEGMENTS` | `login, profile, register, tim-kiem` | entity.ts (**đặc thù dự án**) |
| Storage key session | `eventale:telemetry-session:v2` (localStorage, JSON `{id,lastEngagementAt}`) | presenter |
| Storage key activity | `eventale:telemetry-last-activity:v1` (localStorage, số ms dạng string) | presenter |
| BroadcastChannel | `eventale:telemetry-activity:v1` | presenter |

### 6.4 Thuật toán chính

**Session** (`resolveTelemetrySession`, hàm thuần):
- Không có session đã lưu → tạo mới, `isNew=true`, `lastEngagementAt=now`.
- Có session:
  - Nếu là engagement và `now - lastEngagementAt >= 30 phút` (**>=**, đúng mốc là hết hạn) → tạo session mới.
  - Engagement còn hạn → giữ id, cập nhật `lastEngagementAt = now`.
  - Non-engagement → **giữ nguyên**, không gia hạn, không tạo mới (kể cả đã quá 30 phút).
- **Không** đổi `lastEngagementAt` thành `lastEventAt`. Nếu đổi, RUM/error chạy nền sẽ tạo "lượt truy cập ma" cho tab treo.
- Event đầu tiên quan sát được (kể cả lỗi) tạo session, để lỗi ngay lần render đầu vẫn có session.

**Enqueue** (`enqueue`):
1. `isEnabled()` = `CONFIG.TELEMETRY_ENABLED && typeof window !== 'undefined'`. Sai → bỏ.
2. `getSession(mode)` (mode theo bảng engagement). Ghi lại session vào localStorage.
3. Nếu `isNew` và event không phải `session_start` → **đẩy `session_start` vào queue trước** event hiện tại.
4. Đẩy event. Nếu `queue.length >= 10` → `flush()` ngay; ngược lại `scheduleFlush()` (timer 500–1500ms, chỉ 1 timer tại một thời điểm).

**Flush**: lấy tối đa 10 event đầu, phần còn lại ở queue; gửi; nếu queue còn thì đệ quy `flush()`. Nếu tắt hoặc queue rỗng → xoá queue và thoát.

**Transport** (`sendTelemetryBatch`):
1. Chỉ chấp nhận endpoint **same-origin path**: bắt đầu bằng `/` và **không** bắt đầu bằng `//`. Sai → trả `false`, không gửi (event bị bỏ).
2. `JSON.stringify(batch)`. Nếu có `navigator.sendBeacon` → `sendBeacon(endpoint, Blob(application/json))`; trả `true` là xong.
3. Nếu không có / trả `false` → `fetch(endpoint, { method:'POST', keepalive:true, credentials:'same-origin', cache:'no-store', headers:{'Content-Type':'application/json'} })` với `.catch(() => undefined)`.
4. Không retry, không báo lỗi ra ngoài.
- Lưu ý: `sendBeacon` trả `true` nghĩa là **đã xếp hàng**, không có nghĩa server nhận được. Server 404/500 vẫn khiến app không biết.

**Activity (2 tầng throttle):**
- Tầng component (`Telemetry/index.tsx`): chỉ tính `event.isTrusted === true` và `document.visibilityState === 'visible'`. `lastActivitySentAt` **khởi tạo bằng thời điểm mount**. Nếu đã qua ≥60s kể từ lần gửi → gửi ngay; nếu chưa → đặt **trailing timer** đến đủ 60s, gửi `kind` gần nhất. ⇒ **Activity đầu tiên xuất hiện khoảng 60s sau khi trang mount**, không phải ngay lúc tương tác đầu.
- Tầng presenter (`claimSharedActivityWindow`): dùng thời điểm chung giữa các tab (`localStorage` + `BroadcastChannel`); chỉ cho 1 activity mỗi 60s trên toàn bộ tab. Không phải distributed lock, có thể race, server vẫn phải dedupe.
- Không có heartbeat. Tab mở nhưng idle **không** phát activity.
- Khi `pagehide` hoặc `visibilitychange → hidden`: `sendPendingActivity()` (vẫn qua cổng 60s của presenter) rồi `flush()`.

**Dedupe:**
- `page_view`: key `${locale}:${route}` trong 1000ms.
- `web_vital`: theo `metric.id`; bỏ nếu `delta`/`value` không hữu hạn; xoá bộ nhớ khi đạt 200.
- `client_error`: fingerprint `${errorName}:${message}:${dòng đầu của stack}`, cửa sổ 10s, xoá bộ nhớ khi đạt 200.

**Redact** (`redactSensitiveText`, áp cho `message`, `stack`, `errorName`, `digest`), theo thứ tự:
1. URL `http(s)://…` (kể cả `blob:`) → `[redacted-url]`
2. `?a=b` / `&a=b` → `?a=[redacted]`
3. `Bearer xxx` → `Bearer [redacted]`
4. JWT-like `eyJ….….…` → `[redacted-token]`
5. Email → `[redacted-email]`
6. Chuỗi giống số điện thoại (`\+?\d[\d\s().-]{7,}\d`, tức ≥9 ký tự số/ngăn cách) → `[redacted-number]`
7. Cắt theo độ dài tối đa.

Đây là defense-in-depth. **Server phải tự sanitize lại.**

**Chuẩn hoá route** (`normalizeTelemetryRoute`): bỏ query/hash; nếu segment đầu khớp `^[a-z]{2}(-[a-z]{2})?$` thì coi là locale → prefix `/[locale]`. Kết quả:
- `/` → `/`
- `/vi` → `/[locale]`
- `/vi/register` (segment tĩnh, chỉ 1 cấp) → `/[locale]/register`
- mọi thứ khác → `/[locale]/[[...slug]]` (hoặc `/[[...slug]]` nếu không có locale)

**Device category:** `window.innerWidth` tại lúc tạo event: `≤600` mobile, `≤1024` tablet, còn lại desktop; không xác định → `unknown` (ví dụ trong test Node không có `window`).

### 6.5 Chi tiết từng file (đối chiếu với Phụ lục A)

**`entity.ts` (A1)**: contract + hàm thuần. Xuất: các type (`TelemetryEventName`, `TelemetryEventData`, `TelemetryEventDTO`, `TelemetryBatchDTO`, `TelemetryContext`…), `TELEMETRY_SCHEMA_VERSION`, `normalizeTelemetryRoute`, `normalizeTelemetryLocale`, `resolveTelemetryDeviceCategory`, `createTelemetryEvent(event, context, sessionId, release)`, `createClientErrorData(source, error, digest?)`. `createClientErrorData` ép mọi thứ non-Error thành `new Error(String(x))`, redact và cắt độ dài; các field `digest`/`stack` chỉ có mặt khi có giá trị.

**`session.ts` (A2)**: hằng thời gian + `resolveTelemetrySession`, `canSendSharedActivity(now, lastSentAt)` (`lastSentAt===null` hoặc đủ 60s → true), `resolveTelemetryFlushDelay(random)` (kẹp random về [0,1] rồi map vào [500,1500]).

**`telemetryRepository.ts` (A3)**: chỉ có `sendTelemetryBatch(endpoint, batch): boolean` như mô tả transport.

**`telemetryPresenter.ts` (A4)**: state cấp module (biến `let`/`const` ngoài hàm): `queue`, `flushTimer`, `lastPageView`, `trackedErrors`, `trackedWebVitalIds`, `fallbackSession`, `fallbackLastActivityAt`, `activityChannel`. Các hàm nội bộ: `createSessionId`, `parseStoredSession` (validate id là string 1–128 ký tự và `lastEngagementAt` là số hữu hạn, lỗi → `null`), `readSession`/`writeSession` (localStorage, **lỗi thì dùng biến `fallbackSession` trong bộ nhớ**, không phát telemetry đệ quy), `getSession`, `parseActivityTimestamp`, `ensureActivityChannel`, `readLastActivityAt`, `writeLastActivityAt`, `claimSharedActivityWindow`, `isEnabled`, `flush`, `scheduleFlush`, `getSessionMode`, `enqueue`. Public qua object `TelemetryPresenter`: `flush`, `trackActivity`, `trackClientError`, `trackPageView`, `trackRegistrationEvent`, `trackWebVital`. Xuất thêm hằng `TELEMETRY_ACTIVITY_THROTTLE_MS`.

**`Telemetry/index.tsx` (A5)**: 3 `useEffect` + 1 `useReportWebVitals`:
1. `contextRef` luôn giữ `{locale, route}` mới nhất để callback không bị stale mà không phải re-subscribe.
2. Effect `[locale, pathname]` → `trackPageView(…, hasTrackedPageViewRef.current ? 'client_navigation' : 'initial')`.
3. Effect (chạy 1 lần) gắn listener `pointerdown`, `keydown`, `input`, `touchstart`, `scroll` (passive với pointer/touch/scroll), `pagehide`, `visibilitychange`; cleanup gỡ tất cả và xoá timer.
4. Effect (chạy 1 lần) gắn `error` (**capture = true**, bắt cả lỗi tải resource như `<img>`/`<script>`) và `unhandledrejection`.
5. `useReportWebVitals` → `trackWebVital` với 6 field chọn lọc.

---

## 7. Yêu cầu đối với phía nhận (ingestion), khi có

Repo nguồn **không chứa** phần này. Theo docs nguồn (`TELEMETRY_CLIENT_MAINTENANCE.md`), server nhận phải:

- Nhận `POST /telemetry/v1/events`, load balancer route path này sang service nhận (ví dụ `analytics-ingestion:8080/v1/events`). Landing không được phụ thuộc vào service này (health/readiness độc lập).
- **Từ chối** event/field lạ và batch quá lớn; validate enum theo allowlist; `web_vital` phải là số hữu hạn.
- Deduplicate theo `eventId`; `session_start` phải unique theo logical session (nhiều tab vẫn có thể race).
- Dùng **giờ nhận ở server** cho presence/SLO, không tin `occurredAt` của browser.
- Không lưu Authorization, cookie, giá trị form/OTP, body request/response, email, phone, user id thô, URL động thô.
- Tự tạo/đọc first-party visitor cookie, chỉ lưu hash/HMAC. Suy ra `site`/`environment` từ config server, không lấy từ client.
- Sanitize và fingerprint lỗi lần nữa.
- `registration_success` chỉ nên chấp nhận từ kết quả server đáng tin cậy.
- Ý nghĩa "engaged active": `page_view` đầu tiên của session và `activity` mới gia hạn presence (cửa sổ 5 phút ở Redis). Không dùng mọi `page_view` sau đó làm heartbeat vô điều kiện.

Gợi ý khi chưa có server: nhận bằng Route Handler stub trả `204` (Mục 8.1, cách 3), đổi `NEXT_PUBLIC_TELEMETRY_ENDPOINT` sang path đó. Contract event không đổi.

---

## 8. Kiểm thử

> Tất cả test case dưới đây **chưa chạy** (chỉ unit test ở 8.2 đã chạy ở nguồn). Bên đích chạy và điền cột "Kết quả". Mọi "Kỳ vọng" suy ra từ code ở Phụ lục.

### 8.1 Cách kiểm tra dữ liệu gửi đi khi CHƯA có server nhận

Client dùng `sendBeacon`, nên kể cả server trả 404/405 payload vẫn được gửi. Chọn 1 trong 3 cách:

**Cách 1: chỉ dùng DevTools (nhanh nhất, không cần code).**
1. Build với `NEXT_PUBLIC_TELEMETRY_ENABLED=true`.
2. Chrome DevTools → Network → bật **Preserve log** → filter `telemetry`.
3. Request sẽ có Type = **ping** (khi qua `sendBeacon`) hoặc **fetch** (khi fallback). Method `POST`. Status có thể `404`/`405`: **bình thường** nếu chưa có server.
4. Tab **Payload** (hoặc Request) hiện JSON batch. Đối chiếu với Mục 6.2.

**Cách 2: Route Handler stub trong chính app (khuyến nghị nếu muốn log ra terminal).**

`src/app/api/telemetry/route.ts`:

```ts
export async function POST(req: Request) {
  const body = await req.text();
  console.log('[telemetry]', body.slice(0, 20000));
  return new Response(null, { status: 204 });
}
```

Set `NEXT_PUBLIC_TELEMETRY_ENDPOINT=/api/telemetry` rồi build lại. Xem terminal của Next để đọc payload. (Chưa chạy thử. Lưu ý middleware/locale routing của đích không được chặn `/api/telemetry`.)

**Cách 3: Mock server có validate schema tự động (Phụ lục D).**

1. Chạy `node telemetry-mock-server.mjs` (không cần cài gì). Nó nghe `:4010/v1/events` (client telemetry) và `:4318/v1/traces` (OTLP JSON).
2. Trong `next.config.js` của đích, thêm rewrite để endpoint vẫn là same-origin path (giống load balancer thật):
   ```js
   async rewrites() {
     return [{ source: '/telemetry/v1/events', destination: 'http://localhost:4010/v1/events' }];
   },
   ```
3. Mở app; terminal mock in `✔ OK`/`✖ FAIL` từng event kèm lý do (field lạ, enum sai, route còn query, message còn PII, `sampleRate` khác 1…), và `⚠` cho eventId trùng.
4. `VERBOSE=1` để in thêm `data` của mỗi event. `STATUS=500` để giả lập server lỗi (dùng cho TC-C24).

Với server tracing: đặt `OTEL_EXPORTER_OTLP_PROTOCOL=http/json` và `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318`. Mock giải mã và in `app.request_id`, `url.path`, đồng thời báo `✖ RÒ RỈ` nếu còn attribute query/cookie/authorization. (`http/json` là giá trị `@vercel/otel@2.1.3` hỗ trợ; đã xác nhận trong source. Batch span xuất theo chu kỳ, có thể trễ vài giây.)

**Checklist đối chiếu payload (áp cho mọi TC-C):**

| Trường | Hợp lệ khi |
|---|---|
| `schemaVersion` (batch và event) | `1` |
| `events.length` | 1–10 |
| `eventId` | chuỗi không rỗng, **khác nhau** giữa mọi event |
| `eventName` | thuộc 11 giá trị ở Mục 6.2 |
| `occurredAt` | ISO 8601 hợp lệ |
| `sessionId` | không rỗng, ≤128, **giống nhau** trong cùng session |
| `route` | bắt đầu `/`, **không** có `?` hoặc `#`, chỉ thuộc dạng `/`, `/[locale]`, `/[locale]/<static>`, `/[locale]/[[...slug]]` |
| `locale` | lowercase, ≤10 |
| `release` | đúng giá trị build (`development` nếu không set) |
| `deviceCategory` | 1 trong 4 giá trị, khớp bề rộng cửa sổ |
| `sampleRate` | đúng `1` |
| `data` | đúng shape theo `eventName`, **không field thừa** |
| Toàn payload | không chứa `http`, `@`, `Bearer`, `eyJ`, `token=`, chuỗi ≥9 chữ số liền |

### 8.2 Unit test tự động (đã có ở nguồn)

| Lệnh | Kỳ vọng | Phủ |
|---|---|---|
| `yarn test:telemetry` | 4 test entity + 6 test session, **0 fail** | Chuẩn hoá route/locale/device (biên 600/601/1024/1025), redact PII, event có `sampleRate:1`, session (trong hạn / đúng mốc 30 phút / non-engagement trễ / session đầu tiên do lỗi), throttle activity, jitter flush |
| `yarn test:request-tracing` | 7 test, **0 fail** | Validate request id, giữ W3C trace context, gắn `app.request_id` chỉ ở canonical span, sanitize, log completion đúng 1 dòng và đúng shape, nested span không log/fail-open, `pathWithoutQuery` |

Nội dung các test nằm ở Phụ lục C1–C3.

**Khoảng trống:** `telemetryPresenter.ts` (queue, dedupe, multi-tab, storage), `Telemetry/index.tsx` và transport **không có unit test** ở nguồn (phụ thuộc browser). Chúng chỉ được phủ bởi test thủ công dưới đây. Nếu muốn, bên đích có thể bổ sung test với jsdom (không bắt buộc, không có trong nguồn).

### 8.3 Test thủ công Client (TC-C)

Chuẩn bị chung: build production (`yarn build && yarn start`) với `NEXT_PUBLIC_TELEMETRY_ENABLED=true`, `NEXT_PUBLIC_TELEMETRY_RELEASE=test-001`; DevTools Network, Preserve log, filter `telemetry`. Xoá localStorage trước mỗi TC trừ khi ghi khác. Dev mode (`yarn dev`) chạy Strict Mode nên dùng riêng cho TC-C05.

Mở console và tham chiếu key: `localStorage.getItem('eventale:telemetry-session:v2')`.

| ID | Mục đích | Các bước | Kỳ vọng | Kết quả |
|---|---|---|---|---|
| C01 | Flag tắt thì không gửi gì | Build với `NEXT_PUBLIC_TELEMETRY_ENABLED` không set (hoặc `false`). Mở trang, cuộn, click, chờ 70s | Không có request nào tới endpoint; không có key `eventale:telemetry-session:v2` trong localStorage | |
| C02 | Lần tải đầu | Flag bật, xoá storage, mở `/vi` | Sau 0.5–1.5s có 1 POST (type `ping`), `Content-Type: application/json`. Batch có `session_start` **đứng trước** `page_view` (`navigationKind:'initial'`); cùng `sessionId`; `route:"/[locale]"`, `locale:"vi"`, `release:"test-001"`, `sampleRate:1`. Có thể kèm `web_vital` (FCP/TTFB) | |
| C03 | Reload giữ session | Sau C02, reload trang | `sessionId` **không đổi**, **không** có `session_start` mới; có `page_view` `initial` mới | |
| C04 | Điều hướng client | Click 1 link nội bộ (không reload) | Có `page_view` với `navigationKind:'client_navigation'`, `route` mới đã chuẩn hoá; cùng `sessionId` | |
| C05 | Dedupe page_view (Strict Mode) | Chạy `yarn dev` (Strict Mode gọi effect 2 lần). Tải trang | Chỉ **1** `page_view` cho lần tải đầu, không nhân đôi | |
| C06 | Activity trễ ~60s + throttle | Mở trang, tương tác (cuộn/click/gõ phím) đều đặn 3 phút | Không có `activity` trước ~60s kể từ lúc mount; sau đó đúng **1 activity/60s**, `data.kind` = loại tương tác gần nhất | |
| C07 | Event do script tạo không tính | Console: `window.dispatchEvent(new Event('scroll'))` lặp liên tục 90s, không tương tác thật | **Không** có `activity` (vì `isTrusted=false`) | |
| C08 | Không heartbeat khi idle | Mở trang, không đụng gì 3 phút | Không có `activity`; chỉ có event lúc load | |
| C09 | Tab ẩn thì flush ngay | Tạo vài event (vd. đổi route), rồi chuyển sang tab khác trước 0.5s | Request gửi **ngay** khi tab hidden, chứa các event đang chờ | |
| C10 | Đóng tab vẫn gửi | Tạo event rồi đóng tab (Preserve log / xem log mock) | Event đã gửi trước khi đóng | |
| C11 | Batch tối đa 10 | Console: `for (let i=0;i<12;i++) setTimeout(()=>{throw new Error('e'+i)})` | Request đầu chứa **đúng 10 event** (gửi ngay, không chờ jitter); phần còn lại ở request sau. Không request nào >10 event | |
| C12 | Jitter flush | Lặp 5 lần: tải trang, đo từ lúc event đầu đến request | Mỗi lần trong khoảng 500–1500ms (đo gần đúng bằng Waterfall) | |
| C13 | Web Vitals | Tải trang, cuộn, rồi chuyển tab/đóng | Có các `web_vital` với `name` ∈ {CLS,FCP,FID,INP,LCP,TTFB}; `value`/`delta` là số; `rating` hợp lệ; `id` không lặp giữa các batch | |
| C14 | Lỗi window + redact | Console: `setTimeout(()=>{throw new Error('x https://a.com/p?token=secret u@a.com Bearer abc.def +84 912 345 678')})` | `client_error`, `source:'window_error'`. `message`/`stack` chứa `[redacted-url]`, `[redacted-email]`, `Bearer [redacted]`, `[redacted-number]`; **không** còn `secret`, `u@a.com`, `abc.def`, `912 345 678` | |
| C15 | Unhandled rejection | Console: `Promise.reject(new Error('rej'))` rồi `Promise.reject('chuoi')` | 2 `client_error`, `source:'unhandled_rejection'`; ca thứ hai `message:'chuoi'`, `errorName:'Error'` | |
| C16 | Lỗi tải resource | Console: `const i=document.createElement('img');i.src='/khong-ton-tai.png';document.body.appendChild(i)` | `client_error` `source:'window_error'`, `message:'Resource load error: img'` | |
| C17 | Dedupe lỗi 10s | Ném cùng 1 lỗi (cùng message) 5 lần liên tiếp; chờ 11s; ném lại | Lần đầu chỉ **1** event; sau 11s có thêm **1** event | |
| C18 | global-error | Production build; cố ý ném lỗi ở root layout/client tree để hiện `global-error` | `client_error` `source:'global_error'`, có `digest`; request gửi **ngay** (không chờ jitter) | |
| C19 | Lỗi không gia hạn session | Console: đặt `lastEngagementAt` = `Date.now()-31*60*1000` trong key session; ném 1 lỗi | Event dùng **cùng** `sessionId`; **không** có `session_start`; `lastEngagementAt` trong storage **không đổi** | |
| C20 | Hết hạn session tại đúng mốc | Đặt `lastEngagementAt = Date.now()-30*60*1000`; click link nội bộ (page_view). Lặp lại với `-(30*60*1000-5000)` | Lần 1: `sessionId` **mới** + `session_start` đứng trước `page_view`. Lần 2: giữ `sessionId` cũ | |
| C21 | Storage bị chặn | Chrome: chặn cookie/site data (localStorage ném lỗi). Tải trang, điều hướng vài lần | App chạy bình thường; vẫn gửi event; `sessionId` **ổn định trong 1 lần tải trang** (dùng session trong RAM); không lỗi console do telemetry. Reload → session mới | |
| C22 | Nhiều tab | Mở 2 tab cùng site, tương tác luân phiên trong 3 phút | Tổng cộng ~1 `activity`/60s trên cả 2 tab (có thể lẻ do race, chấp nhận); 2 tab dùng chung `sessionId` | |
| C23 | Chặn endpoint ngoài origin | Build với `NEXT_PUBLIC_TELEMETRY_ENDPOINT=https://evil.example/x`, rồi `//evil.example/x` | **Không** có request nào ra ngoài (không có request tới `evil.example`) | |
| C24 | Fallback fetch | Đặt override chạy trước app: `navigator.sendBeacon = undefined` (Local Overrides hoặc snippet on-load). Tải trang | Request type **fetch**, `keepalive`, `credentials` same-origin, header `Content-Type: application/json` | |
| C25 | Server nhận lỗi/không có server | Endpoint trả 404, rồi 500 (mock `STATUS=500`), rồi bật Offline | Trang **hoạt động bình thường**, không lỗi/exception do telemetry, UI không đổi; event mất (không retry) | |
| C26 | Chuẩn hoá route | Vào `/vi`, `/vi/register`, `/vi/login`, `/vi/tin-tuc/abc-123`, `/` | `route` lần lượt: `/[locale]`, `/[locale]/register`, `/[locale]/login`, `/[locale]/[[...slug]]`, `/`. **Không** bao giờ lộ slug thật | |
| C27 | Locale | Vào `/en` rồi `/vi` | `locale` = `"en"` rồi `"vi"` | |
| C28 | Device category | DevTools device mode: 375, 600, 601, 1024, 1025 (px) | `mobile, mobile, tablet, tablet, desktop`. Dùng `window.innerWidth` tại lúc tạo event | |
| C29 | Release build-time | Build với `RELEASE=aaa`, rồi đổi env thành `bbb` **không build lại** và chạy lại server | Event vẫn `release:"aaa"` (giá trị đã inline lúc build) | |
| C30 | CSP | Với CSP của đích bật | Không có lỗi CSP `connect-src` trong console khi gửi | |
| C31 | Service worker | Bật PWA/SW (nếu có), tải trang | POST telemetry đi thẳng mạng, không bị SW cache/chặn | |
| C32 | BFCache / back-forward | Vào trang A, sang trang B, bấm Back | Không lỗi; event cuối được flush khi `pagehide`. (Ghi nhận thực tế: BFCache restore không remount component nên có thể **không** phát `page_view` mới, đây là điểm docs nguồn nói cần xác minh) | |
| C33 | Quét PII toàn bộ payload | Thu mọi payload của các TC trên, quét theo dòng cuối của checklist ở 8.1 | Không khớp | |
| C34 | Type-safety compile-time | Trong 1 file thử, gọi `TelemetryPresenter.trackRegistrationEvent(ctx, { eventName: 'registration_success', data: {} })` (thiếu `flow`), `trackRegistrationEvent(ctx, { eventName: 'registration_rejected', data: { flow: 'ticket_registration', reason: 'bogus' } })` và `trackWebVital(ctx, { … name: 'XYZ' … })`, rồi chạy `yarn typecheck` | **Phải báo lỗi type** ở cả 3 chỗ (chứng tỏ discriminated union còn nguyên). Xoá file thử sau đó | |
| C35 | Registration funnel (chỉ khi đích tích hợp) | Nối `trackRegistrationEvent` vào flow, chạy đủ view→start→submit→success/rejected/failed | Payload đúng bảng 6.2; `success` chỉ phát khi server xác nhận; `correlationId` nếu có không chứa PII | |

### 8.4 Test thủ công Server tracing (TC-S)

Chuẩn bị: `yarn build && yarn start`. Đặt env theo 5.4. Để xem span khi chưa có Collector: dùng mock Phụ lục D với `OTEL_EXPORTER_OTLP_PROTOCOL=http/json`. Để xem log completion: `OTEL_REQUEST_COMPLETION_LOG_ENABLED=true`, đọc stdout của process (hoặc `docker logs <container> 2>&1 | grep next_server_request_complete`).

Lệnh mẫu:

```bash
TRACE_ID=11111111111111111111111111111111
curl -s -o /dev/null -w 'status=%{http_code}\n' \
  -H "X-Request-ID: smoke:node-check-01" \
  -H "traceparent: 00-${TRACE_ID}-2222222222222222-01" \
  'http://localhost:3000/vi/?smoke_query=must_not_appear'
```

| ID | Mục đích | Các bước | Kỳ vọng | Kết quả |
|---|---|---|---|---|
| S01 | Khởi động | Start server với env đầy đủ | Khởi động không lỗi; request trang chủ 200 | |
| S02 | Fail-open khi exporter chết | Set `OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:1`, gọi `/vi/` | Status **200 bình thường**, thời gian phản hồi không tăng bất thường; lỗi exporter (nếu có) chỉ nằm ở log diag | |
| S03 | Request id hợp lệ | Lệnh mẫu ở trên | Completion log có `"requestId":"smoke:node-check-01"`; span có `app.request_id` cùng giá trị | |
| S04 | Request id không hợp lệ | Gửi `X-Request-ID` là: chuỗi có khoảng trắng; 65 ký tự; ký tự Unicode; không gửi header | Response **không bị từ chối** (vẫn 200); `requestId` là `null`; span không có `app.request_id` | |
| S05 | Giữ trace context | Lệnh mẫu với `traceparent` | Log có `"traceId":"11111111111111111111111111111111"` | |
| S06 | 1 request = 1 canonical span = 1 log | Gọi 1 request, đếm dòng log có `next_server_request_complete` | Đúng **1** dòng cho mỗi request; không nhân đôi | |
| S07 | Sanitize | Gọi `/vi/?smoke_query=must_not_appear` kèm `-H 'Cookie: session=secret' -H 'Authorization: Bearer secret'` | Log `path:"/vi/"`; toàn bộ log/span **không** chứa `must_not_appear`, `secret`, `Bearer`. Span không có attribute `url.query`, `http.query`, `url.full`, `http.url`, tên chứa `cookie`/`authorization` | |
| S08 | Cờ log tắt/bật đúng chuẩn | Thử `OTEL_REQUEST_COMPLETION_LOG_ENABLED` = `false`, không set, `TRUE`, `1`, `true` | Chỉ giá trị `true` (chữ thường) mới in log; các giá trị khác không in. (Phải restart process mỗi lần đổi) | |
| S09 | Schema dòng log | Bật log, gọi 1 request | Đúng 12 trường: `event, requestId, traceId, spanId, serviceInstanceId, method, path, statusCode, startedAt, endedAt, durationMs, spanStatus`; `startedAt`/`endedAt` ISO UTC; `durationMs` là số | |
| S10 | Trạng thái | Gọi 1 URL trả 200, 1 URL không tồn tại (404), 1 lỗi 500 nếu tạo được | `spanStatus` = `OK`, `OK`, `ERROR` (404 vẫn là `OK` theo thiết kế) | |
| S11 | `service.instance.id` | Chạy 3 cấu hình: (a) chỉ `OTEL_RESOURCE_ATTRIBUTES=...,service.instance.id=node-1`; (b) chỉ `OTEL_SERVICE_INSTANCE_ID=node-2` (+ `NODE_APP_INSTANCE=0`); (c) không set gì | (a) log `serviceInstanceId:"node-1"`. (c) `null`. (b): với **bản nguyên trạng** kỳ vọng `null` (dead code, xem 5.2). Nếu áp dụng phương án sửa ở 5.2 thì kỳ vọng `"node-2-0"`. **Ghi lại kết quả thực tế** để chốt cách dùng | |
| S12 | `/_next/image` | Gọi 1 ảnh qua `/_next/image/?url=<đường dẫn ảnh local>&w=640&q=75` | Có canonical span/log, path không còn query `?url=...` | |
| S13 | Không lan truyền `x-request-id` ra ngoài | Cho server gọi 1 API ngoài đến 1 endpoint có thể xem header (vd. bin tự dựng); gửi request có `X-Request-ID` | Request outbound **không** mang `x-request-id`. (`traceparent` vẫn có thể được truyền, đó là hành vi `auto`) | |
| S14 | Không có exporter env | Chạy không set bất kỳ `OTEL_EXPORTER_*` nào | Server chạy bình thường. Theo đọc source `@vercel/otel@2.1.3`, mặc định có thể thử xuất tới `http://localhost:4318/v1/traces`. **Xác nhận bằng mock/`netstat`** rồi ghi lại | |
| S15 | Sampler | `OTEL_TRACES_SAMPLER=always_on` với mock OTLP | Mọi request đều xuất hiện ở mock | |
| S16 | Hạ tầng thật (khi đã có) | Gọi lệnh mẫu vào môi trường đích | Trong Tempo (Grafana → Explore → Tempo) truy vấn `{ trace:id = "1111…" }` thấy trace; truy vấn `{ span."app.request_id" = "smoke:node-check-01" && span."next.span_type" = "BaseServer.handleRequest" }` ra đúng canonical span. Log HAProxy/Next/Tempo khớp cùng request | |

### 8.5 Tiêu chí nghiệm thu

- [ ] `yarn test:telemetry` 10/10 và `yarn test:request-tracing` 7/7 pass tại đích.
- [ ] `yarn typecheck`, `yarn lint`, `yarn build` pass.
- [ ] TC-C01…C34 pass (C35 chỉ khi có funnel), mọi payload qua checklist 8.1.
- [ ] TC-C25 (server lỗi/offline) và TC-S02 (exporter chết): **không ảnh hưởng người dùng**.
- [ ] TC-C33 (quét PII) không khớp.
- [ ] TC-S07 (sanitize) không rò rỉ.
- [ ] TC-S11 và S14 đã ghi lại kết quả thực tế (điểm còn chưa chắc ở nguồn).

---

## 9. Điểm rủi ro và việc chưa rõ (đọc trước khi bật production)

1. **Dead code ở `instrumentation.ts`** (`serviceInstanceId` không dùng). Xem 5.2 và TC-S11.
2. **Consent chưa được tôn trọng.** `isEnabled()` chỉ xét flag build-time. Ở nguồn, cookie preferences (`analytics`) vẫn cho user từ chối nhưng telemetry **không đọc** giá trị đó (docs nguồn ghi đây là tồn đọng, cần thống nhất chính sách trước khi bật production). Dự án đích thuộc phạm vi GDPR/tương đương cần thêm điều kiện consent vào `isEnabled()`.
3. **`registration_*` chỉ có contract**, chưa có nơi phát. Nếu đích không có funnel, cân nhắc bỏ để giảm bề mặt (sửa cả `entity.ts` và `ENGAGEMENT_EVENT_NAMES`).
4. **`sendBeacon` trả true ≠ server nhận.** Server lỗi thì mất event âm thầm. Đây là thiết kế fail-open. Nếu cần độ tin cậy, phải giám sát phía server nhận.
5. **`NEXT_PUBLIC_*` bị inline lúc build.** Tắt khẩn cấp = build/deploy lại hoặc chặn path ở load balancer.
6. **Activity đầu tiên ~60s sau mount** (do `lastActivitySentAt` khởi tạo bằng thời điểm mount). Đừng "sửa" mà không hiểu: ảnh hưởng tới định nghĩa "engaged".
7. **`FID`** có trong enum nhưng đã bị thay bằng INP ở các bản web-vitals mới. Giữ để tương thích contract.
8. **Sampling:** v1 gửi 100% (`sampleRate:1`, quyết định cho ước tính 20.000 visitor). Muốn đổi phải chọn sampling theo session (deterministic), không random từng metric, và cập nhật `sampleRate`.
9. **Hành vi mặc định của `@vercel/otel` khi không set env** (S14) và cách nó gộp `OTEL_RESOURCE_ATTRIBUTES` (S11): chưa chạy thật, cần đo.
10. **Hạ tầng thật chưa có bằng chứng ở repo nguồn**: địa chỉ Collector trong docs là `172.31.17.173:4318` (đợt load-test) và `otel-collector:4318` (PM2 example). Không có URL Grafana/Tempo trong repo.

---

## 10. Những chỗ phải chỉnh theo dự án đích

| Cái gì | Ở đâu | Ghi chú |
|---|---|---|
| Danh sách route tĩnh | `STATIC_ROUTE_SEGMENTS` (entity.ts) | Thay bằng route tĩnh của đích. Route còn lại rơi vào `/[[...slug]]` |
| Regex locale `^[a-z]{2}(?:-[a-z]{2})?$` | `normalizeTelemetryRoute` | Đích không có locale prefix thì bỏ nhánh này |
| Prefix `eventale:` của key storage/channel | presenter | Đổi thành prefix của đích, **giữ hậu tố `:v2`/`:v1`** để quản lý phiên bản |
| Nhóm `registration_*` | entity.ts, presenter | Bỏ nếu không có funnel ticket |
| `flow: 'ticket_registration'` | entity.ts | Đổi theo nghiệp vụ |
| Ngưỡng 600/1024 | entity.ts | Khớp breakpoint của đích |
| `serviceName` fallback | instrumentation.ts | |
| Endpoint | `NEXT_PUBLIC_TELEMETRY_ENDPOINT` | Phải là same-origin path bắt đầu bằng một `/` |
| Age gate | docs nguồn | Nguồn quyết định tính page view/tương tác ở age gate là visitor. Đích thấy không liên quan thì bỏ qua |

**Không được đổi** (phá contract hoặc tính đúng): `lastEngagementAt` → `lastEventAt`; discriminated union → union rời; bỏ `isTrusted`/`visibilityState`; bỏ fail-open; thêm `HttpInstrumentation`; truyền `x-request-id` ra outbound.

---

## Phụ lục: source nguyên văn

Các khối dưới đây được chép tự động từ đúng file trong repo nguồn, không chỉnh sửa.

## Phụ lục A: Client telemetry

### A1. entity.ts

`src/modules/telemetry/entity.ts`

````ts
export const TELEMETRY_SCHEMA_VERSION = 1 as const;

export type ActivityKind = 'input' | 'keyboard' | 'pointer' | 'scroll' | 'touch';

export type ClientErrorSource = 'global_error' | 'unhandled_rejection' | 'window_error';

export type DeviceCategory = 'desktop' | 'mobile' | 'tablet' | 'unknown';

export type PageViewNavigationKind = 'client_navigation' | 'initial';

export type RegistrationFailureReason =
  | 'dependency_failed'
  | 'network_error'
  | 'server_error'
  | 'timeout'
  | 'unknown';

export type RegistrationRejectionReason =
  | 'duplicate'
  | 'not_eligible'
  | 'rate_limited'
  | 'sold_out'
  | 'unknown'
  | 'validation_failed';

export type WebVitalName = 'CLS' | 'FCP' | 'FID' | 'INP' | 'LCP' | 'TTFB';

export type WebVitalRating = 'good' | 'needs-improvement' | 'poor';

export interface TelemetryContext {
  locale: string;
  route: string;
}

interface RegistrationBaseData {
  correlationId?: string;
  flow: 'ticket_registration';
}

export interface TelemetryEventPayloadMap {
  activity: {
    kind: ActivityKind;
  };
  client_error: {
    digest?: string;
    errorName: string;
    message: string;
    source: ClientErrorSource;
    stack?: string;
  };
  page_view: {
    navigationKind: PageViewNavigationKind;
  };
  registration_failed: RegistrationBaseData & {
    reason: RegistrationFailureReason;
  };
  registration_rejected: RegistrationBaseData & {
    reason: RegistrationRejectionReason;
  };
  registration_start: RegistrationBaseData;
  registration_submit: RegistrationBaseData;
  registration_success: RegistrationBaseData;
  registration_view: RegistrationBaseData;
  session_start: Record<string, never>;
  web_vital: {
    delta: number;
    id: string;
    name: WebVitalName;
    navigationType: string;
    rating: WebVitalRating;
    value: number;
  };
}

export type TelemetryEventName = keyof TelemetryEventPayloadMap;

type TelemetryEventDataMap = {
  [TName in TelemetryEventName]: {
    data: TelemetryEventPayloadMap[TName];
    eventName: TName;
  };
};

export type TelemetryEventData<TName extends TelemetryEventName = TelemetryEventName> =
  TelemetryEventDataMap[TName];

interface TelemetryEventBaseDTO {
  deviceCategory: DeviceCategory;
  eventId: string;
  locale: string;
  occurredAt: string;
  release: string;
  route: string;
  sampleRate: 1;
  schemaVersion: typeof TELEMETRY_SCHEMA_VERSION;
  sessionId: string;
}

type TelemetryEventDTOMap = {
  [TName in TelemetryEventName]: TelemetryEventBaseDTO & TelemetryEventData<TName>;
};

export type TelemetryEventDTO<TName extends TelemetryEventName = TelemetryEventName> =
  TelemetryEventDTOMap[TName];

export interface TelemetryBatchDTO {
  events: TelemetryEventDTO[];
  schemaVersion: typeof TELEMETRY_SCHEMA_VERSION;
}

const MAX_ERROR_MESSAGE_LENGTH = 500;
const MAX_ERROR_STACK_LENGTH = 4000;
const MAX_ROUTE_LENGTH = 256;
const MOBILE_MAX_WIDTH = 600;
const STATIC_ROUTE_SEGMENTS = new Set(['login', 'profile', 'register', 'tim-kiem']);
const TABLET_MAX_WIDTH = 1024;

const createEventId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const redactSensitiveText = (value: string, maxLength: number): string =>
  value
    .replace(/\b(?:blob:)?https?:\/\/[^\s)]+/gi, '[redacted-url]')
    .replace(/([?&][^=\s]+)=([^&#\s]+)/g, '$1=[redacted]')
    .replace(/\bBearer\s+[A-Za-z0-9._~-]+/gi, 'Bearer [redacted]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[redacted-token]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .replace(/\b(?:\+?\d[\d\s().-]{7,}\d)\b/g, '[redacted-number]')
    .slice(0, maxLength);

export const normalizeTelemetryRoute = (route: string): string => {
  const pathname = route.split(/[?#]/, 1)[0] || '/';
  const normalized = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const segments = normalized.split('/').filter(Boolean);

  if (segments.length === 0) return '/';

  const hasLocalePrefix = /^[a-z]{2}(?:-[a-z]{2})?$/i.test(segments[0]);
  const routeSegments = hasLocalePrefix ? segments.slice(1) : segments;
  const prefix = hasLocalePrefix ? '/[locale]' : '';

  if (routeSegments.length === 0) return prefix || '/';

  if (routeSegments.length === 1 && STATIC_ROUTE_SEGMENTS.has(routeSegments[0])) {
    return `${prefix}/${routeSegments[0]}`.slice(0, MAX_ROUTE_LENGTH);
  }

  return `${prefix}/[[...slug]]`.slice(0, MAX_ROUTE_LENGTH);
};

export const normalizeTelemetryLocale = (locale: string): string =>
  locale.trim().toLowerCase().slice(0, 10) || 'unknown';

export const resolveTelemetryDeviceCategory = (viewportWidth?: number): DeviceCategory => {
  if (typeof viewportWidth !== 'number' || !Number.isFinite(viewportWidth)) return 'unknown';
  if (viewportWidth <= MOBILE_MAX_WIDTH) return 'mobile';
  if (viewportWidth <= TABLET_MAX_WIDTH) return 'tablet';

  return 'desktop';
};

const getCurrentDeviceCategory = (): DeviceCategory =>
  resolveTelemetryDeviceCategory(typeof window === 'undefined' ? undefined : window.innerWidth);

export const createTelemetryEvent = (
  event: TelemetryEventData,
  context: TelemetryContext,
  sessionId: string,
  release: string,
): TelemetryEventDTO => ({
  deviceCategory: getCurrentDeviceCategory(),
  ...event,
  eventId: createEventId(),
  locale: normalizeTelemetryLocale(context.locale),
  occurredAt: new Date().toISOString(),
  release: release.slice(0, 128),
  route: normalizeTelemetryRoute(context.route),
  sampleRate: 1,
  schemaVersion: TELEMETRY_SCHEMA_VERSION,
  sessionId,
});

export const createClientErrorData = (
  source: ClientErrorSource,
  error: unknown,
  digest?: string,
): TelemetryEventData<'client_error'> => {
  const normalizedError = error instanceof Error ? error : new Error(String(error));
  const normalizedDigest = digest
    ? redactSensitiveText(digest, MAX_ERROR_MESSAGE_LENGTH)
    : undefined;
  const normalizedStack = normalizedError.stack
    ? redactSensitiveText(normalizedError.stack, MAX_ERROR_STACK_LENGTH)
    : undefined;

  return {
    eventName: 'client_error',
    data: {
      ...(normalizedDigest ? { digest: normalizedDigest } : {}),
      errorName: redactSensitiveText(normalizedError.name || 'Error', 100),
      message: redactSensitiveText(
        normalizedError.message || 'Unknown client error',
        MAX_ERROR_MESSAGE_LENGTH,
      ),
      source,
      ...(normalizedStack ? { stack: normalizedStack } : {}),
    },
  };
};

````

### A2. session.ts

`src/modules/telemetry/session.ts`

````ts
export const TELEMETRY_ACTIVITY_THROTTLE_MS = 60 * 1000;
export const TELEMETRY_FLUSH_DELAY_MAX_MS = 1500;
export const TELEMETRY_FLUSH_DELAY_MIN_MS = 500;
export const TELEMETRY_SESSION_TIMEOUT_MS = 30 * 60 * 1000;

export type TelemetrySessionMode = 'engagement' | 'non_engagement';

export interface StoredTelemetrySession {
  id: string;
  lastEngagementAt: number;
}

interface ResolveTelemetrySessionInput {
  createSessionId: () => string;
  mode: TelemetrySessionMode;
  now: number;
  storedSession: StoredTelemetrySession | null;
}

export interface ResolvedTelemetrySession {
  isNew: boolean;
  session: StoredTelemetrySession;
}

export const resolveTelemetrySession = ({
  createSessionId,
  mode,
  now,
  storedSession,
}: ResolveTelemetrySessionInput): ResolvedTelemetrySession => {
  if (!storedSession) {
    return {
      isNew: true,
      session: {
        id: createSessionId(),
        lastEngagementAt: now,
      },
    };
  }

  const hasExpired = now - storedSession.lastEngagementAt >= TELEMETRY_SESSION_TIMEOUT_MS;
  if (mode === 'engagement' && hasExpired) {
    return {
      isNew: true,
      session: {
        id: createSessionId(),
        lastEngagementAt: now,
      },
    };
  }

  return {
    isNew: false,
    session: mode === 'engagement' ? { ...storedSession, lastEngagementAt: now } : storedSession,
  };
};

export const canSendSharedActivity = (now: number, lastSentAt: number | null): boolean =>
  lastSentAt === null || now - lastSentAt >= TELEMETRY_ACTIVITY_THROTTLE_MS;

export const resolveTelemetryFlushDelay = (randomValue: number): number => {
  const normalizedRandom = Math.min(1, Math.max(0, randomValue));
  const range = TELEMETRY_FLUSH_DELAY_MAX_MS - TELEMETRY_FLUSH_DELAY_MIN_MS;

  return TELEMETRY_FLUSH_DELAY_MIN_MS + Math.floor(normalizedRandom * range);
};

````

### A3. telemetryRepository.ts

`src/modules/telemetry/telemetryRepository.ts`

````ts
import type { TelemetryBatchDTO } from './entity';

const isSameOriginPath = (endpoint: string): boolean =>
  endpoint.startsWith('/') && !endpoint.startsWith('//');

export const sendTelemetryBatch = (endpoint: string, batch: TelemetryBatchDTO): boolean => {
  if (typeof window === 'undefined' || !isSameOriginPath(endpoint)) {
    return false;
  }

  try {
    const body = JSON.stringify(batch);

    if (typeof navigator.sendBeacon === 'function') {
      const payload = new Blob([body], { type: 'application/json' });
      if (navigator.sendBeacon(endpoint, payload)) {
        return true;
      }
    }

    void fetch(endpoint, {
      body,
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
      },
      keepalive: true,
      method: 'POST',
    }).catch(() => undefined);

    return true;
  } catch {
    return false;
  }
};

````

### A4. telemetryPresenter.ts

`src/modules/telemetry/telemetryPresenter.ts`

````ts
import { CONFIG } from '@config';

import {
  type ActivityKind,
  type ClientErrorSource,
  type PageViewNavigationKind,
  TELEMETRY_SCHEMA_VERSION,
  type TelemetryBatchDTO,
  type TelemetryContext,
  type TelemetryEventDTO,
  type TelemetryEventData,
  type TelemetryEventName,
  type TelemetryEventPayloadMap,
  createClientErrorData,
  createTelemetryEvent,
} from './entity';
import {
  type StoredTelemetrySession,
  TELEMETRY_ACTIVITY_THROTTLE_MS,
  type TelemetrySessionMode,
  canSendSharedActivity,
  resolveTelemetryFlushDelay,
  resolveTelemetrySession,
} from './session';
import { sendTelemetryBatch } from './telemetryRepository';

type RegistrationEventName = Extract<TelemetryEventName, `registration_${string}`>;

type RegistrationEventData = TelemetryEventData<RegistrationEventName>;

type WebVitalInput = TelemetryEventPayloadMap['web_vital'];

const ACTIVITY_CHANNEL_NAME = 'eventale:telemetry-activity:v1';
const ACTIVITY_STORAGE_KEY = 'eventale:telemetry-last-activity:v1';
const ENGAGEMENT_EVENT_NAMES: ReadonlySet<TelemetryEventName> = new Set([
  'activity',
  'page_view',
  'registration_start',
  'registration_submit',
  'registration_view',
]);
const ERROR_DEDUPE_LIMIT = 200;
const ERROR_DEDUPE_WINDOW_MS = 10 * 1000;
const MAX_BATCH_SIZE = 10;
const PAGE_VIEW_DEDUPE_WINDOW_MS = 1000;
const SESSION_STORAGE_KEY = 'eventale:telemetry-session:v2';
const WEB_VITAL_DEDUPE_LIMIT = 200;

let activityChannel: BroadcastChannel | null = null;
let fallbackLastActivityAt: number | null = null;
let fallbackSession: StoredTelemetrySession | null = null;
let flushTimer: number | null = null;
let lastPageView: { key: string; trackedAt: number } | null = null;
let queue: TelemetryEventDTO[] = [];
const trackedErrors = new Map<string, number>();
const trackedWebVitalIds = new Set<string>();

const createSessionId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const parseStoredSession = (value: string | null): StoredTelemetrySession | null => {
  if (!value) return null;

  try {
    const parsed = JSON.parse(value) as Record<string, unknown>;
    if (
      typeof parsed.id !== 'string' ||
      parsed.id.length === 0 ||
      parsed.id.length > 128 ||
      typeof parsed.lastEngagementAt !== 'number' ||
      !Number.isFinite(parsed.lastEngagementAt)
    ) {
      return null;
    }

    return {
      id: parsed.id,
      lastEngagementAt: parsed.lastEngagementAt,
    };
  } catch {
    return null;
  }
};

const readSession = (): StoredTelemetrySession | null => {
  if (typeof window === 'undefined') return fallbackSession;

  try {
    return parseStoredSession(window.localStorage.getItem(SESSION_STORAGE_KEY));
  } catch {
    return fallbackSession;
  }
};

const writeSession = (session: StoredTelemetrySession): void => {
  fallbackSession = session;

  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Storage failure must stay fail-open and cannot recursively emit telemetry.
  }
};

const getSession = (mode: TelemetrySessionMode) => {
  const resolved = resolveTelemetrySession({
    createSessionId,
    mode,
    now: Date.now(),
    storedSession: readSession(),
  });
  writeSession(resolved.session);

  return resolved;
};

const parseActivityTimestamp = (value: string | null): number | null => {
  if (!value) return null;

  const timestamp = Number(value);
  return Number.isFinite(timestamp) && timestamp >= 0 ? timestamp : null;
};

const ensureActivityChannel = (): BroadcastChannel | null => {
  if (activityChannel || typeof BroadcastChannel === 'undefined') return activityChannel;

  try {
    activityChannel = new BroadcastChannel(ACTIVITY_CHANNEL_NAME);
    activityChannel.addEventListener('message', event => {
      if (typeof event.data !== 'number' || !Number.isFinite(event.data)) return;
      fallbackLastActivityAt = Math.max(fallbackLastActivityAt ?? 0, event.data);
    });
  } catch {
    activityChannel = null;
  }

  return activityChannel;
};

const readLastActivityAt = (): number | null => {
  if (typeof window === 'undefined') return fallbackLastActivityAt;

  try {
    const storedTimestamp = parseActivityTimestamp(
      window.localStorage.getItem(ACTIVITY_STORAGE_KEY),
    );
    if (storedTimestamp === null) return fallbackLastActivityAt;

    return Math.max(fallbackLastActivityAt ?? 0, storedTimestamp);
  } catch {
    return fallbackLastActivityAt;
  }
};

const writeLastActivityAt = (timestamp: number): void => {
  fallbackLastActivityAt = timestamp;

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(ACTIVITY_STORAGE_KEY, String(timestamp));
    } catch {
      // BroadcastChannel and the in-memory value still reduce duplicates when storage is blocked.
    }
  }

  try {
    ensureActivityChannel()?.postMessage(timestamp);
  } catch {
    // The local timestamp still throttles this tab if the channel closes unexpectedly.
  }
};

const claimSharedActivityWindow = (): boolean => {
  const now = Date.now();
  if (!canSendSharedActivity(now, readLastActivityAt())) return false;

  writeLastActivityAt(now);
  return true;
};

const isEnabled = (): boolean => CONFIG.TELEMETRY_ENABLED && typeof window !== 'undefined';

const flush = (): void => {
  if (flushTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(flushTimer);
  }
  flushTimer = null;

  if (!isEnabled() || queue.length === 0) {
    queue = [];
    return;
  }

  const events = queue.slice(0, MAX_BATCH_SIZE);
  queue = queue.slice(MAX_BATCH_SIZE);
  const batch: TelemetryBatchDTO = {
    events,
    schemaVersion: TELEMETRY_SCHEMA_VERSION,
  };

  sendTelemetryBatch(CONFIG.TELEMETRY_ENDPOINT, batch);

  if (queue.length > 0) {
    flush();
  }
};

const scheduleFlush = (): void => {
  if (!isEnabled() || flushTimer !== null || typeof window === 'undefined') return;

  flushTimer = window.setTimeout(flush, resolveTelemetryFlushDelay(Math.random()));
};

const getSessionMode = (eventName: TelemetryEventName): TelemetrySessionMode =>
  ENGAGEMENT_EVENT_NAMES.has(eventName) ? 'engagement' : 'non_engagement';

const enqueue = (event: TelemetryEventData, context: TelemetryContext): void => {
  if (!isEnabled()) return;

  const { isNew, session } = getSession(getSessionMode(event.eventName));

  if (isNew && event.eventName !== 'session_start') {
    queue.push(
      createTelemetryEvent(
        { eventName: 'session_start', data: {} },
        context,
        session.id,
        CONFIG.TELEMETRY_RELEASE,
      ),
    );
  }

  queue.push(createTelemetryEvent(event, context, session.id, CONFIG.TELEMETRY_RELEASE));

  if (queue.length >= MAX_BATCH_SIZE) {
    flush();
  } else {
    scheduleFlush();
  }
};

const trackPageView = (context: TelemetryContext, navigationKind: PageViewNavigationKind): void => {
  const now = Date.now();
  const key = `${context.locale}:${context.route}`;
  if (lastPageView?.key === key && now - lastPageView.trackedAt < PAGE_VIEW_DEDUPE_WINDOW_MS) {
    return;
  }

  lastPageView = { key, trackedAt: now };
  enqueue({ eventName: 'page_view', data: { navigationKind } }, context);
};

const trackActivity = (context: TelemetryContext, kind: ActivityKind): void => {
  if (!isEnabled() || !claimSharedActivityWindow()) return;

  enqueue({ eventName: 'activity', data: { kind } }, context);
};

const trackWebVital = (context: TelemetryContext, metric: WebVitalInput): void => {
  if (!Number.isFinite(metric.delta) || !Number.isFinite(metric.value)) return;
  if (trackedWebVitalIds.has(metric.id)) return;

  if (trackedWebVitalIds.size >= WEB_VITAL_DEDUPE_LIMIT) {
    trackedWebVitalIds.clear();
  }
  trackedWebVitalIds.add(metric.id);
  enqueue({ eventName: 'web_vital', data: metric }, context);
};

const trackClientError = (
  context: TelemetryContext,
  source: ClientErrorSource,
  error: unknown,
  digest?: string,
): void => {
  const clientError = createClientErrorData(source, error, digest);
  const fingerprint = `${clientError.data.errorName}:${clientError.data.message}:${clientError.data.stack?.split('\n', 1)[0] || ''}`;
  const now = Date.now();
  const lastTrackedAt = trackedErrors.get(fingerprint);
  if (lastTrackedAt && now - lastTrackedAt < ERROR_DEDUPE_WINDOW_MS) return;

  if (trackedErrors.size >= ERROR_DEDUPE_LIMIT) {
    trackedErrors.clear();
  }
  trackedErrors.set(fingerprint, now);
  enqueue(clientError, context);
};

const trackRegistrationEvent = (context: TelemetryContext, event: RegistrationEventData): void => {
  enqueue(event, context);
};

const TelemetryPresenter = {
  flush,
  trackActivity,
  trackClientError,
  trackPageView,
  trackRegistrationEvent,
  trackWebVital,
};

export { TELEMETRY_ACTIVITY_THROTTLE_MS };
export default TelemetryPresenter;

````

### A5. Telemetry/index.tsx

`src/shared/components/Telemetry/index.tsx`

````tsx
'use client';

import type { ActivityKind, TelemetryContext } from '@modules/telemetry/entity';
import TelemetryPresenter, {
  TELEMETRY_ACTIVITY_THROTTLE_MS,
} from '@modules/telemetry/telemetryPresenter';
import { usePathname } from 'next/navigation';
import { useReportWebVitals } from 'next/web-vitals';
import { useCallback, useEffect, useRef } from 'react';

export interface TelemetryProps {
  locale: string;
}

const Telemetry = ({ locale }: TelemetryProps) => {
  const pathname = usePathname() || '/';
  const contextRef = useRef<TelemetryContext>({ locale, route: pathname });
  const hasTrackedPageViewRef = useRef(false);
  contextRef.current = { locale, route: pathname };

  const reportWebVital = useCallback<Parameters<typeof useReportWebVitals>[0]>(metric => {
    TelemetryPresenter.trackWebVital(contextRef.current, {
      delta: metric.delta,
      id: metric.id,
      name: metric.name,
      navigationType: metric.navigationType,
      rating: metric.rating,
      value: metric.value,
    });
  }, []);

  useReportWebVitals(reportWebVital);

  useEffect(() => {
    TelemetryPresenter.trackPageView(
      { locale, route: pathname },
      hasTrackedPageViewRef.current ? 'client_navigation' : 'initial',
    );
    hasTrackedPageViewRef.current = true;
  }, [locale, pathname]);

  useEffect(() => {
    let lastActivitySentAt = Date.now();
    let pendingActivity: ActivityKind | null = null;
    let trailingTimer: number | null = null;

    const clearTrailingTimer = () => {
      if (trailingTimer === null) return;
      window.clearTimeout(trailingTimer);
      trailingTimer = null;
    };

    const sendPendingActivity = () => {
      clearTrailingTimer();
      if (!pendingActivity) return;

      TelemetryPresenter.trackActivity(contextRef.current, pendingActivity);
      pendingActivity = null;
      lastActivitySentAt = Date.now();
    };

    const schedulePendingActivity = () => {
      if (trailingTimer !== null) return;

      const remaining = Math.max(
        0,
        TELEMETRY_ACTIVITY_THROTTLE_MS - (Date.now() - lastActivitySentAt),
      );
      trailingTimer = window.setTimeout(sendPendingActivity, remaining);
    };

    const recordActivity = (kind: ActivityKind, event: Event) => {
      if (!event.isTrusted || document.visibilityState !== 'visible') return;

      pendingActivity = kind;
      if (Date.now() - lastActivitySentAt >= TELEMETRY_ACTIVITY_THROTTLE_MS) {
        sendPendingActivity();
      } else {
        schedulePendingActivity();
      }
    };

    const handlePointer = (event: PointerEvent) => recordActivity('pointer', event);
    const handleKeyboard = (event: KeyboardEvent) => recordActivity('keyboard', event);
    const handleInput = (event: Event) => recordActivity('input', event);
    const handleTouch = (event: TouchEvent) => recordActivity('touch', event);
    const handleScroll = (event: Event) => recordActivity('scroll', event);
    const handlePageHide = () => {
      sendPendingActivity();
      TelemetryPresenter.flush();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handlePageHide();
      }
    };
    const passiveOptions: AddEventListenerOptions = { passive: true };

    window.addEventListener('pointerdown', handlePointer, passiveOptions);
    window.addEventListener('keydown', handleKeyboard);
    window.addEventListener('input', handleInput);
    window.addEventListener('touchstart', handleTouch, passiveOptions);
    window.addEventListener('scroll', handleScroll, passiveOptions);
    window.addEventListener('pagehide', handlePageHide);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearTrailingTimer();
      window.removeEventListener('pointerdown', handlePointer);
      window.removeEventListener('keydown', handleKeyboard);
      window.removeEventListener('input', handleInput);
      window.removeEventListener('touchstart', handleTouch);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('pagehide', handlePageHide);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    const handleWindowError = (event: Event) => {
      const normalizedError =
        event instanceof ErrorEvent
          ? event.error instanceof Error
            ? event.error
            : new Error(event.message || 'Window error')
          : new Error(
              `Resource load error: ${event.target instanceof Element ? event.target.tagName.toLowerCase() : 'unknown'}`,
            );

      TelemetryPresenter.trackClientError(contextRef.current, 'window_error', normalizedError);
    };
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      TelemetryPresenter.trackClientError(contextRef.current, 'unhandled_rejection', event.reason);
    };

    window.addEventListener('error', handleWindowError, true);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);

    return () => {
      window.removeEventListener('error', handleWindowError, true);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, []);

  return null;
};

export default Telemetry;

````

### A6. config (3 key TELEMETRY_*)

`src/config/index.ts` (dòng 23-25)

````ts
  TELEMETRY_ENABLED: process.env.NEXT_PUBLIC_TELEMETRY_ENABLED === 'true',
  TELEMETRY_ENDPOINT: process.env.NEXT_PUBLIC_TELEMETRY_ENDPOINT || '/telemetry/v1/events',
  TELEMETRY_RELEASE: process.env.NEXT_PUBLIC_TELEMETRY_RELEASE || 'development',

````

### A7a. providers.tsx (chỗ mount)

`src/app/providers.tsx` (dòng 61-75)

````tsx
  return (
    <ProgressProvider height="2px" color="#00853A" options={{ showSpinner: true }} shallowRouting>
      <Provider store={store}>
        <PersistStore>
          <ThemeContext theme={initStyle}>
            <TurnstileProvider>
              <Telemetry locale={locale} />
              {children}
            </TurnstileProvider>
          </ThemeContext>
        </PersistStore>
      </Provider>
    </ProgressProvider>
  );
}

````

### A7b. global-error.tsx (effect gửi lỗi)

`src/app/global-error.tsx` (dòng 88-96)

````tsx
  useEffect(() => {
    TelemetryPresenter.trackClientError(
      { locale, route: window.location.pathname },
      'global_error',
      error,
      error.digest,
    );
    TelemetryPresenter.flush();
  }, [error, locale]);

````

## Phụ lục B: Server tracing

### B1. instrumentation.ts

`src/instrumentation.ts`

````ts
import { registerOTel } from '@vercel/otel';

import { requestIdPropagator, requestTracingSpanProcessor } from './shared/lib/requestTracing';

export function register() {
  const pm2InstanceId = process.env.NODE_APP_INSTANCE?.trim();
  const serviceInstanceBase = process.env.OTEL_SERVICE_INSTANCE_ID?.trim();
  const serviceInstanceId = serviceInstanceBase
    ? pm2InstanceId
      ? `${serviceInstanceBase}-${pm2InstanceId}`
      : serviceInstanceBase
    : undefined;

  registerOTel({
    serviceName: process.env.OTEL_SERVICE_NAME || 'eventale-hub-web',
    propagators: ['auto', requestIdPropagator],
    spanProcessors: [requestTracingSpanProcessor, 'auto'],
  });
}

````

### B2. requestTracing.ts

`src/shared/lib/requestTracing.ts`

````ts
import {
  createContextKey,
  SpanKind,
  SpanStatusCode,
  type Attributes,
  type Context,
  type SpanAttributeValue,
  type TextMapGetter,
  type TextMapPropagator,
  type TextMapSetter,
} from '@opentelemetry/api';

const REQUEST_ID_HEADER = 'x-request-id';
const REQUEST_ID_ATTRIBUTE = 'app.request_id';
const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{1,64}$/;
const REQUEST_ID_CONTEXT_KEY = createContextKey('eventale.request-id');
const CANONICAL_SERVER_SPAN_TYPE = 'BaseServer.handleRequest';

type HrTime = readonly [seconds: number, nanoseconds: number];

interface WritableSpanLike {
  attributes: Attributes;
  kind: SpanKind;
  setAttribute(name: string, value: SpanAttributeValue): this;
}

interface ReadableSpanLike {
  attributes: Attributes;
  duration: HrTime;
  endTime: HrTime;
  kind: SpanKind;
  resource: { attributes: Attributes };
  spanContext(): { spanId: string; traceId: string };
  startTime: HrTime;
  status: { code: SpanStatusCode };
}

interface SpanProcessorLike {
  forceFlush(): Promise<void>;
  onEnd(span: ReadableSpanLike): void;
  onStart(span: WritableSpanLike, parentContext: Context): void;
  shutdown(): Promise<void>;
}

type CompletionLogWriter = (line: string) => void;

export interface RequestCompletionLog {
  event: 'next_server_request_complete';
  requestId: string | null;
  traceId: string;
  spanId: string;
  serviceInstanceId: string | null;
  method: string | null;
  path: string | null;
  statusCode: number | null;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  spanStatus: 'OK' | 'ERROR' | 'UNSET';
}

export function validateRequestId(value: unknown): string | undefined {
  if (typeof value !== 'string' || !REQUEST_ID_PATTERN.test(value)) {
    return undefined;
  }

  return value;
}

function firstHeaderValue(value: undefined | string | string[]): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export const requestIdPropagator: TextMapPropagator = {
  extract<Carrier>(context: Context, carrier: Carrier, getter: TextMapGetter<Carrier>): Context {
    try {
      const requestId = validateRequestId(
        firstHeaderValue(getter.get(carrier, REQUEST_ID_HEADER)),
      );

      return requestId ? context.setValue(REQUEST_ID_CONTEXT_KEY, requestId) : context;
    } catch {
      // Correlation is optional and must never affect request handling.
      return context;
    }
  },
  fields: () => [REQUEST_ID_HEADER],
  inject<Carrier>(
    _context: Context,
    _carrier: Carrier,
    _setter: TextMapSetter<Carrier>,
  ): void {
    // X-Request-ID is an inbound operational correlation value, not an outbound propagator.
  },
};

function isCanonicalServerSpan(span: { attributes: Attributes; kind: SpanKind }): boolean {
  return (
    span.kind === SpanKind.SERVER &&
    span.attributes['next.span_type'] === CANONICAL_SERVER_SPAN_TYPE
  );
}

export function pathWithoutQuery(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length === 0) {
    return undefined;
  }

  try {
    if (/^https?:\/\//i.test(value)) {
      return new URL(value).pathname;
    }
  } catch {
    return undefined;
  }

  return value.split(/[?#]/, 1)[0] || '/';
}

function isSensitiveOrQueryAttribute(name: string): boolean {
  const normalizedName = name.toLowerCase();

  return (
    normalizedName === 'url.query' ||
    normalizedName === 'http.query' ||
    normalizedName.includes('authorization') ||
    normalizedName.includes('cookie')
  );
}

export function sanitizeCanonicalServerSpanAttributes(attributes: Attributes): void {
  const safePath =
    pathWithoutQuery(attributes['url.path']) ??
    pathWithoutQuery(attributes['http.target']) ??
    pathWithoutQuery(attributes['url.full']) ??
    pathWithoutQuery(attributes['http.url']);

  for (const name of Object.keys(attributes)) {
    if (
      isSensitiveOrQueryAttribute(name) ||
      name === 'url.full' ||
      name === 'http.url'
    ) {
      delete attributes[name];
    }
  }

  if (safePath) {
    attributes['http.target'] = safePath;
    attributes['url.path'] = safePath;
  }

  const requestId = validateRequestId(attributes[REQUEST_ID_ATTRIBUTE]);
  if (requestId) {
    attributes[REQUEST_ID_ATTRIBUTE] = requestId;
  } else {
    delete attributes[REQUEST_ID_ATTRIBUTE];
  }
}

function readStringAttribute(attributes: Attributes, name: string): string | null {
  const value = attributes[name];
  return typeof value === 'string' ? value : null;
}

function readNumberAttribute(attributes: Attributes, ...names: string[]): number | null {
  for (const name of names) {
    const value = attributes[name];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
  }

  return null;
}

function durationMilliseconds([seconds, nanoseconds]: HrTime): number {
  return Math.round((seconds * 1_000 + nanoseconds / 1_000_000) * 100) / 100;
}

export function hrTimeToUtcIso([seconds, nanoseconds]: HrTime): string {
  return new Date(seconds * 1_000 + Math.floor(nanoseconds / 1_000_000)).toISOString();
}

function completionSpanStatus(
  status: SpanStatusCode,
  statusCode: number | null,
): RequestCompletionLog['spanStatus'] {
  if (status === SpanStatusCode.ERROR || (statusCode !== null && statusCode >= 500)) {
    return 'ERROR';
  }

  if (status === SpanStatusCode.OK || statusCode !== null) {
    return 'OK';
  }

  return 'UNSET';
}

function createCompletionLog(span: ReadableSpanLike): RequestCompletionLog {
  const statusCode = readNumberAttribute(
    span.attributes,
    'http.response.status_code',
    'http.status_code',
  );

  return {
    event: 'next_server_request_complete',
    requestId: readStringAttribute(span.attributes, REQUEST_ID_ATTRIBUTE),
    traceId: span.spanContext().traceId,
    spanId: span.spanContext().spanId,
    serviceInstanceId: readStringAttribute(
      span.resource.attributes,
      'service.instance.id',
    ),
    method:
      readStringAttribute(span.attributes, 'http.request.method') ??
      readStringAttribute(span.attributes, 'http.method'),
    path:
      readStringAttribute(span.attributes, 'url.path') ??
      readStringAttribute(span.attributes, 'http.target'),
    statusCode,
    startedAt: hrTimeToUtcIso(span.startTime),
    endedAt: hrTimeToUtcIso(span.endTime),
    durationMs: durationMilliseconds(span.duration),
    spanStatus: completionSpanStatus(span.status.code, statusCode),
  };
}

const stdoutCompletionLogWriter: CompletionLogWriter = line => {
  process.stdout.write(`${line}\n`);
};

export function createRequestTracingSpanProcessor(
  isCompletionLogEnabled = () =>
    process.env.OTEL_REQUEST_COMPLETION_LOG_ENABLED === 'true',
  writeCompletionLog: CompletionLogWriter = stdoutCompletionLogWriter,
): SpanProcessorLike {
  const completedSpans = new WeakSet<object>();

  return {
    async forceFlush(): Promise<void> {},
    onEnd(span: ReadableSpanLike): void {
      try {
        if (!isCanonicalServerSpan(span)) {
          return;
        }

        sanitizeCanonicalServerSpanAttributes(span.attributes);

        if (!isCompletionLogEnabled() || completedSpans.has(span)) {
          return;
        }

        completedSpans.add(span);
        writeCompletionLog(JSON.stringify(createCompletionLog(span)));
      } catch {
        // Telemetry and logging are deliberately fail-open.
      }
    },
    onStart(span: WritableSpanLike, parentContext: Context): void {
      try {
        if (!isCanonicalServerSpan(span)) {
          return;
        }

        sanitizeCanonicalServerSpanAttributes(span.attributes);
        const requestId = validateRequestId(parentContext.getValue(REQUEST_ID_CONTEXT_KEY));
        if (requestId) {
          span.setAttribute(REQUEST_ID_ATTRIBUTE, requestId);
        }
      } catch {
        // Telemetry and logging are deliberately fail-open.
      }
    },
    async shutdown(): Promise<void> {},
  };
}

export const requestTracingSpanProcessor = createRequestTracingSpanProcessor();

````

## Phụ lục C: Test và cấu hình test

### C1. entity.test.ts

`src/modules/telemetry/entity.test.ts`

````ts
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createClientErrorData,
  createTelemetryEvent,
  normalizeTelemetryLocale,
  normalizeTelemetryRoute,
  resolveTelemetryDeviceCategory,
} from './entity';

test('normalizes static and dynamic routes without query data', () => {
  assert.equal(normalizeTelemetryRoute('/vi/register?token=secret'), '/[locale]/register');
  assert.equal(normalizeTelemetryRoute('/vi/tin-tuc/private-slug'), '/[locale]/[[...slug]]');
  assert.equal(normalizeTelemetryRoute('/'), '/');
});

test('normalizes locale and device category boundaries', () => {
  assert.equal(normalizeTelemetryLocale(' VI '), 'vi');
  assert.equal(resolveTelemetryDeviceCategory(600), 'mobile');
  assert.equal(resolveTelemetryDeviceCategory(601), 'tablet');
  assert.equal(resolveTelemetryDeviceCategory(1024), 'tablet');
  assert.equal(resolveTelemetryDeviceCategory(1025), 'desktop');
  assert.equal(resolveTelemetryDeviceCategory(undefined), 'unknown');
});

test('redacts sensitive client error content', () => {
  const event = createClientErrorData(
    'window_error',
    new Error(
      'Failed https://example.com/path?token=secret for user@example.com +84 912 345 678 with Bearer abc.def',
    ),
  );

  assert.doesNotMatch(event.data.message, /secret|user@example\.com|912 345 678|abc\.def/);
  assert.match(event.data.message, /\[redacted-url\]|\[redacted-email\]|\[redacted-number\]/);
});

test('creates a versioned event with full sampling and correlated page-view payload', () => {
  const event = createTelemetryEvent(
    { eventName: 'page_view', data: { navigationKind: 'initial' } },
    { locale: 'vi', route: '/vi/register' },
    'session-1',
    'release-1',
  );

  assert.equal(event.eventName, 'page_view');
  assert.equal(event.data.navigationKind, 'initial');
  assert.equal(event.sampleRate, 1);
  assert.equal(event.deviceCategory, 'unknown');
  assert.equal(event.route, '/[locale]/register');
});

````

### C2. session.test.ts

`src/modules/telemetry/session.test.ts`

````ts
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  TELEMETRY_ACTIVITY_THROTTLE_MS,
  TELEMETRY_FLUSH_DELAY_MAX_MS,
  TELEMETRY_FLUSH_DELAY_MIN_MS,
  TELEMETRY_SESSION_TIMEOUT_MS,
  canSendSharedActivity,
  resolveTelemetryFlushDelay,
  resolveTelemetrySession,
} from './session';

const createSessionId = () => 'new-session';

test('renews an engagement event inside the session window', () => {
  const resolved = resolveTelemetrySession({
    createSessionId,
    mode: 'engagement',
    now: TELEMETRY_SESSION_TIMEOUT_MS - 1,
    storedSession: { id: 'existing-session', lastEngagementAt: 0 },
  });

  assert.equal(resolved.isNew, false);
  assert.deepEqual(resolved.session, {
    id: 'existing-session',
    lastEngagementAt: TELEMETRY_SESSION_TIMEOUT_MS - 1,
  });
});

test('starts a new session for engagement at the timeout boundary', () => {
  const resolved = resolveTelemetrySession({
    createSessionId,
    mode: 'engagement',
    now: TELEMETRY_SESSION_TIMEOUT_MS,
    storedSession: { id: 'existing-session', lastEngagementAt: 0 },
  });

  assert.equal(resolved.isNew, true);
  assert.equal(resolved.session.id, 'new-session');
});

test('does not create or renew a session for a late non-engagement event', () => {
  const resolved = resolveTelemetrySession({
    createSessionId,
    mode: 'non_engagement',
    now: TELEMETRY_SESSION_TIMEOUT_MS + 1,
    storedSession: { id: 'existing-session', lastEngagementAt: 0 },
  });

  assert.equal(resolved.isNew, false);
  assert.deepEqual(resolved.session, { id: 'existing-session', lastEngagementAt: 0 });
});

test('creates the first session even when the first observable event is an error', () => {
  const resolved = resolveTelemetrySession({
    createSessionId,
    mode: 'non_engagement',
    now: 100,
    storedSession: null,
  });

  assert.equal(resolved.isNew, true);
  assert.equal(resolved.session.id, 'new-session');
});

test('enforces the shared activity interval', () => {
  assert.equal(canSendSharedActivity(100, null), true);
  assert.equal(canSendSharedActivity(TELEMETRY_ACTIVITY_THROTTLE_MS - 1, 0), false);
  assert.equal(canSendSharedActivity(TELEMETRY_ACTIVITY_THROTTLE_MS, 0), true);
});

test('keeps flush jitter inside the configured range', () => {
  assert.equal(resolveTelemetryFlushDelay(-1), TELEMETRY_FLUSH_DELAY_MIN_MS);
  assert.equal(resolveTelemetryFlushDelay(0), TELEMETRY_FLUSH_DELAY_MIN_MS);
  assert.equal(resolveTelemetryFlushDelay(1), TELEMETRY_FLUSH_DELAY_MAX_MS);
});

````

### C3. requestTracing.test.ts

`src/shared/lib/requestTracing.test.ts`

````ts
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ROOT_CONTEXT,
  SpanKind,
  SpanStatusCode,
  trace,
  TraceFlags,
  type Attributes,
  type Context,
} from '@opentelemetry/api';

import {
  createRequestTracingSpanProcessor,
  pathWithoutQuery,
  requestIdPropagator,
  validateRequestId,
  type RequestCompletionLog,
} from './requestTracing';

const TRACE_ID = '11111111111111111111111111111111';
const SPAN_ID = '2222222222222222';

function extractRequestId(value?: string | string[], context: Context = ROOT_CONTEXT): Context {
  return requestIdPropagator.extract(
    context,
    { 'x-request-id': value },
    {
      get: (carrier, key) => carrier[key as 'x-request-id'],
      keys: carrier => Object.keys(carrier),
    },
  );
}

function createWritableSpan(attributes: Attributes = {}) {
  const spanAttributes: Attributes = {
    'http.method': 'GET',
    'http.target': '/vi/?token=secret',
    'next.span_type': 'BaseServer.handleRequest',
    ...attributes,
  };

  return {
    attributes: spanAttributes,
    kind: SpanKind.SERVER,
    setAttribute(name: string, value: string) {
      this.attributes[name] = value;
      return this;
    },
  };
}

function createReadableSpan(attributes: Attributes = {}) {
  const spanAttributes: Attributes = {
    'app.request_id': 'load-test:node-1',
    'http.method': 'GET',
    'http.request.header.authorization': 'Bearer secret',
    'http.request.header.cookie': 'session=secret',
    'http.status_code': 200,
    'http.target': '/_next/image/?url=%2Fprivate.jpg&w=640&q=75',
    'next.span_type': 'BaseServer.handleRequest',
    'url.query': 'url=%2Fprivate.jpg&w=640&q=75',
    ...attributes,
  };

  return {
    attributes: spanAttributes,
    duration: [0, 123_450_000] as const,
    endTime: [1_787_718_582, 300_000_000] as const,
    kind: SpanKind.SERVER,
    resource: { attributes: { 'service.instance.id': 'landing-node-1' } },
    spanContext: () => ({ spanId: SPAN_ID, traceId: TRACE_ID }),
    startTime: [1_787_718_582, 20_000_000] as const,
    status: { code: SpanStatusCode.UNSET },
  };
}

test('accepts only request IDs with the allowed characters and maximum length', () => {
  assert.equal(validateRequestId('jmeter_01:node-1.abc'), 'jmeter_01:node-1.abc');
  assert.equal(validateRequestId('a'.repeat(64)), 'a'.repeat(64));
  assert.equal(validateRequestId(undefined), undefined);
  assert.equal(validateRequestId(''), undefined);
  assert.equal(validateRequestId('contains space'), undefined);
  assert.equal(validateRequestId('a'.repeat(65)), undefined);
});

test('preserves the existing W3C trace context while extracting request ID', () => {
  const parent = trace.setSpanContext(ROOT_CONTEXT, {
    isRemote: true,
    spanId: SPAN_ID,
    traceFlags: TraceFlags.SAMPLED,
    traceId: TRACE_ID,
  });
  const extracted = extractRequestId('request-1', parent);

  assert.deepEqual(trace.getSpanContext(extracted), trace.getSpanContext(parent));
});

test('adds a valid request ID only to the canonical incoming SERVER span', () => {
  const processor = createRequestTracingSpanProcessor(() => false);
  const validSpan = createWritableSpan();
  processor.onStart(validSpan, extractRequestId('request-1'));
  assert.equal(validSpan.attributes['app.request_id'], 'request-1');

  for (const value of [undefined, 'invalid request', 'a'.repeat(65)]) {
    const span = createWritableSpan();
    processor.onStart(span, extractRequestId(value));
    assert.equal(span.attributes['app.request_id'], undefined);
  }

  const nestedSpan = createWritableSpan({ 'next.span_type': 'AppRender.fetch' });
  processor.onStart(nestedSpan, extractRequestId('request-2'));
  assert.equal(nestedSpan.attributes['app.request_id'], undefined);
});

test('removes query and sensitive header attributes from the canonical span and log', () => {
  const lines: string[] = [];
  const processor = createRequestTracingSpanProcessor(() => true, line => lines.push(line));
  const span = createReadableSpan();

  processor.onEnd(span);

  assert.equal(span.attributes['http.target'], '/_next/image/');
  assert.equal(span.attributes['url.path'], '/_next/image/');
  assert.equal(span.attributes['url.query'], undefined);
  assert.equal(span.attributes['http.request.header.authorization'], undefined);
  assert.equal(span.attributes['http.request.header.cookie'], undefined);
  assert.doesNotMatch(lines[0], /private\.jpg|Bearer|session=|url=/);
});

test('writes one completion log with fixed OTel timing, correlation, and node resource data', () => {
  const lines: string[] = [];
  const processor = createRequestTracingSpanProcessor(() => true, line => lines.push(line));
  const span = createReadableSpan();

  processor.onEnd(span);
  processor.onEnd(span);

  assert.equal(lines.length, 1);
  const log = JSON.parse(lines[0]) as RequestCompletionLog;
  assert.deepEqual(log, {
    durationMs: 123.45,
    endedAt: '2026-08-26T04:29:42.300Z',
    event: 'next_server_request_complete',
    method: 'GET',
    path: '/_next/image/',
    requestId: 'load-test:node-1',
    serviceInstanceId: 'landing-node-1',
    spanId: SPAN_ID,
    spanStatus: 'OK',
    startedAt: '2026-08-26T04:29:42.020Z',
    statusCode: 200,
    traceId: TRACE_ID,
  });
  assert.notEqual(log.endedAt, new Date().toISOString());
});

test('does not log nested spans and remains fail-open when logging fails', () => {
  const processor = createRequestTracingSpanProcessor(() => true, () => {
    throw new Error('stdout unavailable');
  });
  const nestedSpan = createReadableSpan({ 'next.span_type': 'AppRender.fetch' });

  assert.doesNotThrow(() => processor.onEnd(nestedSpan));
  assert.doesNotThrow(() => processor.onEnd(createReadableSpan()));
});

test('normalizes relative and absolute paths without query strings', () => {
  assert.equal(pathWithoutQuery('/vi/?secret=value'), '/vi/');
  assert.equal(pathWithoutQuery('https://example.com/vi/?secret=value'), '/vi/');
  assert.equal(pathWithoutQuery('/_next/image/?url=secret'), '/_next/image/');
});

````

### C4. tsconfig.telemetry-tests.json

`tsconfig.telemetry-tests.json`

````json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "incremental": false,
    "module": "commonjs",
    "moduleResolution": "node",
    "noEmit": false,
    "outDir": "./node_modules/.cache/telemetry-tests",
    "rootDir": "./src/modules/telemetry"
  },
  "include": [
    "src/modules/telemetry/entity.ts",
    "src/modules/telemetry/entity.test.ts",
    "src/modules/telemetry/session.ts",
    "src/modules/telemetry/session.test.ts"
  ]
}

````

### C5. tsconfig.request-tracing-tests.json

`tsconfig.request-tracing-tests.json`

````json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "incremental": false,
    "module": "commonjs",
    "moduleResolution": "node",
    "noEmit": false,
    "outDir": "./node_modules/.cache/request-tracing-tests",
    "rootDir": "./src/shared/lib"
  },
  "include": [
    "src/shared/lib/requestTracing.ts",
    "src/shared/lib/requestTracing.test.ts"
  ]
}

````

## Phụ lục D: Mock server kiểm tra dữ liệu gửi đi

Lưu thành `telemetry-mock-server.mjs`, chạy `node telemetry-mock-server.mjs`. Đã kiểm tra cú pháp, **chưa chạy thực tế**. Cách dùng ở Mục 8.1.

````js
// Mock receiver để kiểm tra dữ liệu telemetry gửi đi khi CHƯA có server thật.
// Chạy: node telemetry-mock-server.mjs
//   :4010  POST /v1/events  -> validate batch client telemetry theo contract v1, in OK/FAIL từng event
//   :4318  POST /v1/traces  -> in tóm tắt span OTLP (cần OTEL_EXPORTER_OTLP_PROTOCOL=http/json)
import http from 'node:http';

const EVENTS_PORT = Number(process.env.EVENTS_PORT || 4010);
const OTLP_PORT = Number(process.env.OTLP_PORT || 4318);
const MAX_BATCH = 10;

const ENUM = {
  device: ['desktop', 'mobile', 'tablet', 'unknown'],
  activityKind: ['input', 'keyboard', 'pointer', 'scroll', 'touch'],
  navigation: ['client_navigation', 'initial'],
  errorSource: ['global_error', 'unhandled_rejection', 'window_error'],
  vitalName: ['CLS', 'FCP', 'FID', 'INP', 'LCP', 'TTFB'],
  vitalRating: ['good', 'needs-improvement', 'poor'],
  failure: ['dependency_failed', 'network_error', 'server_error', 'timeout', 'unknown'],
  rejection: ['duplicate', 'not_eligible', 'rate_limited', 'sold_out', 'unknown', 'validation_failed'],
};

const BASE_KEYS = ['data', 'deviceCategory', 'eventId', 'eventName', 'locale', 'occurredAt', 'release', 'route', 'sampleRate', 'schemaVersion', 'sessionId'];
const regBase = { flow: v => v === 'ticket_registration', correlationId: v => typeof v === 'string' && v.length <= 64 };
// mỗi event: { key: validator }, key bắt buộc trừ khi nằm trong optional[]
const PAYLOAD = {
  activity: { spec: { kind: v => ENUM.activityKind.includes(v) } },
  client_error: {
    spec: {
      digest: v => typeof v === 'string' && v.length <= 500,
      errorName: v => typeof v === 'string' && v.length <= 100,
      message: v => typeof v === 'string' && v.length <= 500,
      source: v => ENUM.errorSource.includes(v),
      stack: v => typeof v === 'string' && v.length <= 4000,
    },
    optional: ['digest', 'stack'],
  },
  page_view: { spec: { navigationKind: v => ENUM.navigation.includes(v) } },
  registration_failed: { spec: { ...regBase, reason: v => ENUM.failure.includes(v) }, optional: ['correlationId'] },
  registration_rejected: { spec: { ...regBase, reason: v => ENUM.rejection.includes(v) }, optional: ['correlationId'] },
  registration_start: { spec: regBase, optional: ['correlationId'] },
  registration_submit: { spec: regBase, optional: ['correlationId'] },
  registration_success: { spec: regBase, optional: ['correlationId'] },
  registration_view: { spec: regBase, optional: ['correlationId'] },
  session_start: { spec: {} },
  web_vital: {
    spec: {
      delta: Number.isFinite,
      id: v => typeof v === 'string' && v.length > 0,
      name: v => ENUM.vitalName.includes(v),
      navigationType: v => typeof v === 'string',
      rating: v => ENUM.vitalRating.includes(v),
      value: Number.isFinite,
    },
  },
};

const PII = [/https?:\/\//i, /[?&][^=\s]+=(?!\[redacted\])[^&#\s]+/, /\bBearer\s+(?!\[redacted\])/i, /\beyJ[\w-]+\.[\w-]+\.[\w-]+/, /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i];
const seenSessions = new Map(); // sessionId -> số event đã thấy
const seenEventIds = new Set();

function validateEvent(e) {
  const errs = [];
  const warns = [];
  if (typeof e !== 'object' || e === null) return { errs: ['event không phải object'], warns };
  for (const k of Object.keys(e)) if (!BASE_KEYS.includes(k)) errs.push(`field lạ: ${k}`);
  if (e.schemaVersion !== 1) errs.push('schemaVersion phải = 1');
  if (typeof e.eventId !== 'string' || !e.eventId) errs.push('eventId rỗng');
  if (!PAYLOAD[e.eventName]) errs.push(`eventName không hợp lệ: ${e.eventName}`);
  if (Number.isNaN(Date.parse(e.occurredAt))) errs.push('occurredAt không phải ISO date');
  if (typeof e.sessionId !== 'string' || !e.sessionId || e.sessionId.length > 128) errs.push('sessionId rỗng/>128');
  if (typeof e.route !== 'string' || !e.route.startsWith('/') || /[?#]/.test(e.route) || e.route.length > 256) errs.push(`route không sạch: ${e.route}`);
  if (typeof e.locale !== 'string' || !e.locale || e.locale.length > 10 || e.locale !== e.locale.toLowerCase()) errs.push(`locale sai: ${e.locale}`);
  if (typeof e.release !== 'string' || !e.release || e.release.length > 128) errs.push('release rỗng/>128');
  if (!ENUM.device.includes(e.deviceCategory)) errs.push(`deviceCategory sai: ${e.deviceCategory}`);
  if (e.sampleRate !== 1) errs.push('sampleRate phải = 1');

  const def = PAYLOAD[e.eventName];
  if (def) {
    const data = e.data;
    if (typeof data !== 'object' || data === null) errs.push('data không phải object');
    else {
      for (const k of Object.keys(data)) if (!(k in def.spec)) errs.push(`data field lạ: ${k}`);
      for (const [k, ok] of Object.entries(def.spec)) {
        if (!(k in data)) { if (!(def.optional || []).includes(k)) errs.push(`data thiếu: ${k}`); continue; }
        if (!ok(data[k])) errs.push(`data.${k} sai giá trị: ${JSON.stringify(data[k])}`);
      }
      if (e.eventName === 'client_error')
        for (const f of ['message', 'stack', 'digest', 'errorName'])
          if (typeof data[f] === 'string' && PII.some(re => re.test(data[f]))) errs.push(`data.${f} còn chứa PII/URL chưa redact`);
    }
  }
  if (seenEventIds.has(e.eventId)) warns.push('eventId trùng (retry?) - server phải dedupe');
  seenEventIds.add(e.eventId);
  const n = seenSessions.get(e.sessionId) || 0;
  if (n === 0 && e.eventName !== 'session_start') warns.push('event đầu tiên của session không phải session_start (bình thường nếu mock vừa restart giữa chừng)');
  seenSessions.set(e.sessionId, n + 1);
  return { errs, warns };
}

function handleEvents(raw, ct) {
  let batch;
  try { batch = JSON.parse(raw); } catch { return console.log('\n✖ body không phải JSON'); }
  console.log(`\n── batch @ ${new Date().toISOString()}  content-type=${ct}  bytes=${raw.length}`);
  const top = [];
  if (batch.schemaVersion !== 1) top.push('batch.schemaVersion phải = 1');
  if (!Array.isArray(batch.events) || batch.events.length < 1 || batch.events.length > MAX_BATCH) top.push(`events phải là mảng 1..${MAX_BATCH}`);
  for (const k of Object.keys(batch)) if (!['events', 'schemaVersion'].includes(k)) top.push(`batch field lạ: ${k}`);
  top.forEach(t => console.log(`  ✖ ${t}`));
  for (const e of Array.isArray(batch.events) ? batch.events : []) {
    const { errs, warns } = validateEvent(e);
    const tag = errs.length ? '✖ FAIL' : '✔ OK  ';
    console.log(`  ${tag} ${String(e?.eventName).padEnd(20)} route=${e?.route} sess=${String(e?.sessionId).slice(0, 8)} dev=${e?.deviceCategory} rel=${e?.release}`);
    errs.forEach(x => console.log(`         ↳ ${x}`));
    warns.forEach(x => console.log(`         ⚠ ${x}`));
    if (process.env.VERBOSE) console.log('        ', JSON.stringify(e.data));
  }
}

function handleOtlp(raw, ct) {
  if (!ct.includes('json')) return console.log(`\n[OTLP] nhận ${raw.length} bytes content-type=${ct} (protobuf, không giải mã được; đặt OTEL_EXPORTER_OTLP_PROTOCOL=http/json để xem chi tiết)`);
  const body = JSON.parse(raw);
  for (const rs of body.resourceSpans || []) {
    const res = Object.fromEntries((rs.resource?.attributes || []).map(a => [a.key, Object.values(a.value)[0]]));
    for (const ss of rs.scopeSpans || []) for (const s of ss.spans || []) {
      const at = Object.fromEntries((s.attributes || []).map(a => [a.key, Object.values(a.value)[0]]));
      const canonical = at['next.span_type'] === 'BaseServer.handleRequest';
      console.log(`\n[OTLP] ${canonical ? '★ canonical' : '  child    '} ${s.name}  trace=${s.traceId} span=${s.spanId}`);
      if (canonical) {
        console.log(`        service=${res['service.name']} instance=${res['service.instance.id'] ?? '(none)'} app.request_id=${at['app.request_id'] ?? '(none)'}`);
        console.log(`        method=${at['http.method'] ?? at['http.request.method']} target=${at['http.target']} url.path=${at['url.path']} status=${at['http.status_code'] ?? at['http.response.status_code']}`);
        const leaked = Object.keys(at).filter(k => /query|authorization|cookie|url\.full|http\.url/i.test(k));
        console.log(leaked.length ? `        ✖ RÒ RỈ attribute: ${leaked.join(', ')}` : '        ✔ không có query/cookie/authorization/url.full');
        if (/[?#]/.test(String(at['http.target'] ?? '') + String(at['url.path'] ?? ''))) console.log('        ✖ path còn query string');
      }
    }
  }
}

function serve(port, path, handler, label) {
  http.createServer((req, res) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      if (req.method === 'POST' && req.url.split('?')[0] === path) {
        try { handler(Buffer.concat(chunks).toString('utf8'), req.headers['content-type'] || ''); } catch (err) { console.log('mock error:', err.message); }
        res.writeHead(process.env.STATUS ? Number(process.env.STATUS) : 204).end(); // STATUS=500 để giả lập server lỗi
      } else res.writeHead(404).end();
    });
  }).listen(port, () => console.log(`${label} lắng nghe :${port}${path}`));
}

serve(EVENTS_PORT, '/v1/events', handleEvents, 'client telemetry');
serve(OTLP_PORT, '/v1/traces', handleOtlp, 'OTLP traces');

````

---

## Ghi chú triển khai tại dự án Vam Sat (2026-09-21)

Những chỗ **khác** báo cáo gốc, đã áp dụng khi port vào template này:

1. **Peer dependency bắt buộc:** mục 2.1 nói "không cần cài" `@opentelemetry/api-logs`, `sdk-logs`, `instrumentation`. **Sai.** `@vercel/otel@2.1.3` khai 6 peer dependency không optional: `api-logs`, `instrumentation`, `resources`, `sdk-logs`, `sdk-metrics`, `sdk-trace-base`. Đã cài đủ (`^0.205.0` / `^2.1.0`), kiểm tra `require('@vercel/otel')` nạp được.
2. **Test dùng Vitest, không dùng `node:test` + tsconfig phụ:** 3 file test chỉ đổi `import test from 'node:test'` thành `import { test } from 'vitest'`, giữ nguyên `assert`. Không tạo `tsconfig.*-tests.json` và script `test:telemetry`/`test:request-tracing`; `yarn test` chạy tất cả.
3. **`instrumentation.ts` đã gộp với phần mồi cache Redis:** OTel khởi tạo trước, rồi mới mồi cache. Import động (`await import`), guard `NEXT_RUNTIME === 'nodejs'`.
4. **OTel chỉ khởi tạo khi có `OTEL_EXPORTER_OTLP_ENDPOINT` (hoặc `..._TRACES_ENDPOINT`):** dev/máy không có Collector không bị log lỗi kết nối. Lỗi lúc đăng ký chỉ ghi `console.error`, không chặn khởi động.
5. **`service.instance.id` dùng phương án 2 (mục 5.2):** truyền `attributes` vào `registerOTel`, nối `OTEL_SERVICE_INSTANCE_ID` + `NODE_APP_INSTANCE` (mỗi worker PM2 một id). `docker-compose.pm2.yml` đã set `OTEL_SERVICE_INSTANCE_ID` sẵn. Field `attributes` có trong `types.d.ts:52`; **chưa chạy thật** (TC-S11 vẫn cần đo).
6. **Đổi tên theo dự án:** prefix storage/channel `eventale:` thành `vamsat:`, `serviceName` mặc định `vam-sat-web`, context key `vamsat.request-id`, `STATIC_ROUTE_SEGMENTS` bỏ `register` (không có route này) còn `login`, `profile`, `tim-kiem`. Nhóm `registration_*` giữ nguyên contract, không có nơi phát.
7. **Flag mặc định tắt:** `NEXT_PUBLIC_TELEMETRY_ENABLED` không set nên client telemetry không gửi gì. Dự án này **chưa có server nhận** `/telemetry/v1/events`.

**Còn lại trước khi bật:**
- Có nơi nhận events. Lưu ý `trailingSlash: true` trong `next.config.js` làm path `/telemetry/v1/events` (không dấu `/` cuối) bị redirect 308 nếu đi qua Next.
- `NEXT_PUBLIC_TELEMETRY_RELEASE=$CI_COMMIT_SHORT_SHA` chưa đặt ở `.gitlab-ci.yml` (2 job build).
- Chính sách consent (mục 9.2).
- `yarn build` chưa chạy để xác nhận webpack bundle được `instrumentation.ts` với `@vercel/otel`.
