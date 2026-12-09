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

const ACTIVITY_CHANNEL_NAME = `${CONFIG.PROJECT_SLUG}:telemetry-activity:v1`;
const ACTIVITY_STORAGE_KEY = `${CONFIG.PROJECT_SLUG}:telemetry-last-activity:v1`;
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
const SESSION_STORAGE_KEY = `${CONFIG.PROJECT_SLUG}:telemetry-session:v2`;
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
