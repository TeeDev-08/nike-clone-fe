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
const REQUEST_ID_CONTEXT_KEY = createContextKey('app.request-id');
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

// console.error (không phải process.stdout.write hay console.log):
//  - process.stdout không tồn tại ở Edge Runtime — dùng nó khiến Next cảnh báo lúc build vì
//    instrumentation.ts luôn được build cho cả Node lẫn Edge (xem docs instrumentation.md).
//    console.* nằm trong danh sách API Edge Runtime hỗ trợ (xem docs edge.md).
//  - console.log bị next.config.js xoá khỏi bundle production (compiler.removeConsole chỉ giữ
//    lại 'error') — dùng log sẽ làm dòng log hoàn tất request. im lặng biến mất ở production.
const stdoutCompletionLogWriter: CompletionLogWriter = line => {
  console.error(line);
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

