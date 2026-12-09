import { CONFIG } from '@config';
import { logger } from '@core/logger';
import DefaultLayout from '@layout/index';
import { LayoutDTO } from '@shared/types/be-driven';

import { getLayoutsByLocale, notFoundOrRethrow } from './landing-data';

export default async function LandingLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<any>;
}) {
  const resolvedParams = await params;
  const locale = resolvedParams?.locale || CONFIG.DEFAULT_LOCALE;

  let layouts: LayoutDTO;

  try {
    layouts = await getLayoutsByLocale(locale);
  } catch (err: any) {
    logger.error('getLayoutsByLocale', err?.message || 'Unknown error', {
      method: err?.method,
      path: err?.path,
      status: err?.status,
      code: err?.code,
      locale,
    });
    notFoundOrRethrow(err);
  }

  return (
    <DefaultLayout layouts={layouts} locale={locale}>
      {children}
    </DefaultLayout>
  );
}
