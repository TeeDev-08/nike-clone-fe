import { CONFIG } from '@config';
import { logger } from '@core/logger';
import { getAllPageSlugs } from '@modules/views/viewsRepository';
import { withLocalePath } from '@shared/lib/localePath';
import { PageViewDTO } from '@shared/types/be-driven';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { getLandingView, notFoundOrRethrow } from '../landing-data';
import LandingPageClient from '../landing-page-client';
import { renderChildren } from '../render-blocks';

// ISR — tầng cache duy nhất của dự án
export const revalidate = 900; // 15'

export async function generateStaticParams() {
  let pages: Awaited<ReturnType<typeof getAllPageSlugs>> = [];
  try {
    pages = await getAllPageSlugs();
  } catch (err: any) {
    logger.error('generateStaticParams', err?.message || 'Unknown error', {
      method: err?.method,
      path: err?.path,
      status: err?.status,
      code: err?.code,
    });
  }

  return [
    ...CONFIG.LOCALES.map(locale => ({ locale, slug: [] })), // trang chủ mỗi locale
    ...pages.map(page => ({ locale: page.locale, slug: page.slug.split('/') })),
  ];
}

export async function generateMetadata({ params }: { params: Promise<any> }): Promise<Metadata> {
  try {
    const resolvedParams = await params;
    const locale = resolvedParams?.locale || CONFIG.DEFAULT_LOCALE;
    const slug = resolvedParams?.slug || [];
    const views = await getLandingView(locale, slug);

    if (views == null) {
      return {};
    }

    const title = views?.seo?.metaTitle || views?.title;
    const description = views?.seo?.metaDescription;
    const keywords = views?.seo?.keywords;
    const robots = views?.seo?.metaRobots;
    const image = views?.seo?.metaImage?.url;

    const rawSlugPath = slug.join('/');
    const canonical = views?.seo?.canonicalURL || withLocalePath(rawSlugPath, locale);
    const languages = Object.fromEntries(
      CONFIG.LOCALES.map(loc => [loc, withLocalePath(rawSlugPath, loc)]),
    );

    return {
      title,
      description,
      keywords,
      robots,
      alternates: {
        canonical,
        languages,
      },
      openGraph: {
        type: 'website',
        title,
        description,
        images: image ? [image] : undefined,
      },
    };
  } catch {
    return {};
  }
}

export default async function LandingPage({ params }: { params: Promise<any> }) {
  const resolvedParams = await params;
  const locale = resolvedParams?.locale || CONFIG.DEFAULT_LOCALE;
  const slug = resolvedParams?.slug || [];

  let views: PageViewDTO | null;

  try {
    views = await getLandingView(locale, slug);
  } catch (err: any) {
    logger.error('getLandingView', err?.message || 'Unknown error', {
      method: err?.method,
      path: err?.path,
      status: err?.status,
      code: err?.code,
      locale,
      slug: slug.join('/') || CONFIG.HOME_PAGE,
    });
    notFoundOrRethrow(err);
  }

  if (views == null) {
    notFound();
  }

  const pageSlug = slug.join('/') || CONFIG.HOME_PAGE;
  const bgColor = (views as any)?.colorBg || '#fff5f5';

  return (
    <LandingPageClient locale={locale} bgColor={bgColor}>
      {renderChildren(views?.dynamicZone, locale, pageSlug)}
    </LandingPageClient>
  );
}
