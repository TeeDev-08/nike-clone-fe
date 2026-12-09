import { CONFIG } from '@config';
import { withLocalePath } from '@shared/lib/localePath';
import type { Metadata } from 'next';

import LoginClient from './LoginClient';

const AUTH_PATH = 'login';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;

  return {
    title: 'Login',
    robots: { index: false, follow: false },
    alternates: {
      canonical: withLocalePath(AUTH_PATH, locale),
      languages: Object.fromEntries(
        CONFIG.LOCALES.map(loc => [loc, withLocalePath(AUTH_PATH, loc)]),
      ),
    },
  };
}

export default async function LoginPage({ params }: { params: Promise<{ locale: string }> }) {
  return <LoginClient />;
}
