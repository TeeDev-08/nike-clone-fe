'use client';

import { MTDValky, Manrope } from '@assets/fonts';
import { CONFIG } from '@config';
import TelemetryPresenter from '@modules/telemetry/telemetryPresenter';
import ErrorState from '@shared/components/ErrorState';
import { useEffect } from 'react';

import styles from './global-error.module.scss';

type GlobalErrorLocale = 'vi' | 'en';

interface GlobalErrorProps {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}

const messages: Record<
  GlobalErrorLocale,
  {
    eyebrow: string;
    codeLabel: string;
    title: string;
    description: string;
    retry: string;
    home: string;
    devSummary: string;
    noDetails: string;
  }
> = {
  vi: {
    eyebrow: 'Lỗi 500',
    codeLabel: 'Server Error',
    title: 'Đã có lỗi xảy ra',
    description: 'Trang đang gặp sự cố tạm thời. Vui lòng thử lại hoặc quay về trang chủ.',
    retry: 'Thử lại',
    home: 'Về trang chủ',
    devSummary: 'Thông tin lỗi dành cho dev',
    noDetails: 'Không có thông tin lỗi.',
  },
  en: {
    eyebrow: 'Error 500',
    codeLabel: 'Server Error',
    title: 'Something went wrong',
    description:
      'This page is temporarily unavailable. Please try again or return to the homepage.',
    retry: 'Try again',
    home: 'Back to home',
    devSummary: 'Developer error details',
    noDetails: 'No error details available.',
  },
};

// Bản dịch chỉ có cho các ngôn ngữ khai trong `messages` — thêm ngôn ngữ mới vào project.config.json
// thì thêm bản dịch tương ứng ở trên, không thì tự rơi về ngôn ngữ mặc định.
const isMessageLocale = (value: string | undefined): value is GlobalErrorLocale =>
  value != null && value in messages;

const getLocale = (): GlobalErrorLocale => {
  const fallback = CONFIG.DEFAULT_LOCALE as GlobalErrorLocale;
  if (typeof window === 'undefined') {
    return fallback;
  }

  const localeSegment = window.location.pathname.split('/').filter(Boolean)[0];
  return isMessageLocale(localeSegment) ? localeSegment : fallback;
};

export default function GlobalError({ error, unstable_retry }: GlobalErrorProps) {
  const locale = getLocale();
  const t = messages[locale];
  const isDevelopment = process.env.NODE_ENV === 'development';

  // global-error thay thế cả cây app nên component <Telemetry> không còn sống — phải báo lỗi và
  // flush ngay từ đây, vì trang có thể bị đóng ngay sau khi hiện lỗi.
  useEffect(() => {
    TelemetryPresenter.trackClientError(
      { locale, route: window.location.pathname },
      'global_error',
      error,
      error.digest,
    );
    TelemetryPresenter.flush();
  }, [error, locale]);

  const goHome = () => {
    window.location.assign(`/${locale}`);
  };

  const errorDetails =
    [
      error.message ? `Message: ${error.message}` : '',
      error.digest ? `Digest: ${error.digest}` : '',
    ]
      .filter(Boolean)
      .join('\n') || t.noDetails;

  return (
    <html lang={locale} className={`${MTDValky.variable} ${Manrope.variable}`}>
      <body className={styles.body}>
        <ErrorState
          eyebrow={t.eyebrow}
          code="500"
          codeLabel={t.codeLabel}
          title={t.title}
          description={t.description}
          primaryAction={{ label: t.retry, onClick: unstable_retry }}
          secondaryAction={{ label: t.home, onClick: goHome }}
          details={isDevelopment ? { summary: t.devSummary, content: errorDetails } : undefined}
        />
      </body>
    </html>
  );
}
