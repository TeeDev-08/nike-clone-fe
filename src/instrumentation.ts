// Next.js tự gọi register() đúng 1 lần khi server khởi động thật (yarn start/production), TRƯỚC
// KHI phục vụ bất kỳ request nào — KHÔNG chạy lúc `next build`. Làm 2 việc độc lập, theo thứ tự:
//  1. Khởi tạo OpenTelemetry (server tracing) — xem docs/guidelines/TELEMETRY_PORTING_REPORT.md.
//  2. Mồi sẵn Redis từ dữ liệu đã pre-render lúc build (.next/prerender-manifest.json,
//     .next/server/app/**) để user đầu tiên sau mỗi lần deploy không phải chờ render lại từ đầu.
//     Xem luồng đầy đủ ở docs/guidelines/strapi-cache-fortedigital-plan.md (mục 2a).
//
// Dùng console.error (không phải log/debug) cho log khởi động: next.config.js có
// compiler.removeConsole: { exclude: ['error'] } ở production, xoá mọi console.* khác khỏi bundle.

async function registerTracing() {
  // Chỉ bật khi có địa chỉ Collector. Không có thì bỏ qua hẳn: máy dev/member không có Collector sẽ
  // không bị log lỗi kết nối lặp lại (cùng lý do dev không kết nối Redis).
  const hasCollector = Boolean(
    process.env.OTEL_EXPORTER_OTLP_ENDPOINT || process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT,
  );
  if (!hasCollector) return;

  // Fail-open: telemetry không bao giờ được làm server không khởi động được.
  try {
    const { registerOTel } = await import('@vercel/otel');
    const { CONFIG } = await import('@config');
    const { requestIdPropagator, requestTracingSpanProcessor } = await import(
      './shared/lib/requestTracing'
    );

    // PM2 cluster: các worker trong cùng container dùng chung env, chỉ khác NODE_APP_INSTANCE.
    // Nối vào để mỗi worker có service.instance.id riêng (thiếu OTEL_SERVICE_INSTANCE_ID thì bỏ
    // qua, không tự sinh — lộ ra lỗi cấu hình thay vì che đi).
    const pm2InstanceId = process.env.NODE_APP_INSTANCE?.trim();
    const serviceInstanceBase = process.env.OTEL_SERVICE_INSTANCE_ID?.trim();
    const serviceInstanceId = serviceInstanceBase
      ? pm2InstanceId
        ? `${serviceInstanceBase}-${pm2InstanceId}`
        : serviceInstanceBase
      : undefined;

    registerOTel({
      serviceName: process.env.OTEL_SERVICE_NAME || `${CONFIG.PROJECT_SLUG}-web`,
      ...(serviceInstanceId ? { attributes: { 'service.instance.id': serviceInstanceId } } : {}),
      propagators: ['auto', requestIdPropagator],
      spanProcessors: [requestTracingSpanProcessor, 'auto'],
    });
    console.error('[instrumentation] OpenTelemetry registered');
  } catch (err) {
    console.error('[instrumentation] OpenTelemetry register failed:', err);
  }
}

async function primeCache() {
  // Dev không có prerender-manifest/Redis để mồi, bỏ qua để member không cài Redis không bị log lỗi.
  const isDev = process.env.NODE_ENV !== 'production';
  if (isDev || process.env.DISABLE_REDIS === 'true') return;

  console.error('[instrumentation] register() start — registerInitialCache...');

  try {
    const { registerInitialCache } = await import('@fortedigital/nextjs-cache-handler/instrumentation');
    const CacheHandler = (await import('../cache-handler.mjs')).default;

    await registerInitialCache(CacheHandler);
    console.error('[instrumentation] registerInitialCache done');
  } catch (err) {
    console.error('[instrumentation] registerInitialCache failed:', err);
  }
}

export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;

  await registerTracing();
  await primeCache();
}
