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
const STATIC_ROUTE_SEGMENTS = new Set(['login', 'profile', 'tim-kiem']);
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
