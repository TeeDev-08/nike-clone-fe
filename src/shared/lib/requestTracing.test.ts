import assert from 'node:assert/strict';
import { test } from 'vitest';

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

