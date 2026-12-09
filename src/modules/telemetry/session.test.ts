import assert from 'node:assert/strict';
import { test } from 'vitest';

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
