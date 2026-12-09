import { CONFIG } from '@config';
import { withLocalePath } from '@shared/lib/localePath';
import type { Metadata } from 'next';

import ProfileClient from './ProfileClient';

const AUTH_PATH = 'profile';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;

  return {
    title: 'Profile',
    robots: { index: false, follow: false },
    alternates: {
      canonical: withLocalePath(AUTH_PATH, locale),
      languages: Object.fromEntries(
        CONFIG.LOCALES.map(loc => [loc, withLocalePath(AUTH_PATH, loc)]),
      ),
    },
  };
}

export default async function ProfilePage({ params }: { params: Promise<{ locale: string }> }) {
  return <ProfileClient />;
}
