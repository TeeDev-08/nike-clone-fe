import assert from 'node:assert/strict';
import { test } from 'vitest';

import {
  createClientErrorData,
  createTelemetryEvent,
  normalizeTelemetryLocale,
  normalizeTelemetryRoute,
  resolveTelemetryDeviceCategory,
} from './entity';

test('normalizes static and dynamic routes without query data', () => {
  assert.equal(normalizeTelemetryRoute('/vi/login?token=secret'), '/[locale]/login');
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
    { locale: 'vi', route: '/vi/login' },
    'session-1',
    'release-1',
  );

  assert.equal(event.eventName, 'page_view');
  assert.equal(event.data.navigationKind, 'initial');
  assert.equal(event.sampleRate, 1);
  assert.equal(event.deviceCategory, 'unknown');
  assert.equal(event.route, '/[locale]/login');
});
