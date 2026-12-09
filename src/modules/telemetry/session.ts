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
