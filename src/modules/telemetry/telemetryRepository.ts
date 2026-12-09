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
