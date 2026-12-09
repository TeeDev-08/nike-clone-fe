import { CONFIG } from '@config';
import { notFound } from 'next/navigation';

export function generateStaticParams() {
  return CONFIG.LOCALES.map(locale => ({ locale, slug: [] }));
}

export default async function LandingPage({ params }: { params: Promise<any> }) {
  const resolvedParams = await params;
  const locale = resolvedParams?.locale || CONFIG.DEFAULT_LOCALE;
  const slug: string[] = resolvedParams?.slug || [];

  // Mọi path lạ (kể cả locale không hợp lệ) đều rơi vào segment động này → 404 thật.
  if (!CONFIG.LOCALES.includes(locale) || slug.length > 0) {
    notFound();
  }

  return <main>Home</main>;
}
