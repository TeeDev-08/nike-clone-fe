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
