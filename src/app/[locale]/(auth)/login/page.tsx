import { BeVietnamPro } from '@assets/fonts/BeVietnamPro';
import { Oswald } from '@assets/fonts/Oswald';
import { CONFIG } from '@config';
import { withLocalePath } from '@shared/lib/localePath';
import type { Metadata } from 'next';

import LoginForm from './components/LoginForm';
import LoginHeader from './components/LoginHeader';
import LoginHero from './components/LoginHero';
import './login.scss';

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

export default function LoginPage() {
  return (
    <div className={`login-page ${Oswald.variable} ${BeVietnamPro.variable}`}>
      <LoginHeader />
      <main className="login-page__main">
        <LoginHero />
        <section className="login-page__form">
          <LoginForm />
        </section>
      </main>
    </div>
  );
}
