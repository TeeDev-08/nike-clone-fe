import { BeVietnamPro } from '@assets/fonts/BeVietnamPro';
import { Oswald } from '@assets/fonts/Oswald';
import { CONFIG } from '@config';
import { withLocalePath } from '@shared/lib/localePath';
import type { Metadata } from 'next';

import '../login/login.scss';
import RegisterForm from './components/RegisterForm';
import RegisterHeader from './components/RegisterHeader';
import RegisterHero from './components/RegisterHero';

const AUTH_PATH = 'register';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;

  return {
    title: 'Register',
    robots: { index: false, follow: false },
    alternates: {
      canonical: withLocalePath(AUTH_PATH, locale),
      languages: Object.fromEntries(
        CONFIG.LOCALES.map(loc => [loc, withLocalePath(AUTH_PATH, loc)]),
      ),
    },
  };
}

// Dùng chung shell + biến màu (`--login*`) của trang đăng nhập qua class `login-page`.
export default function RegisterPage() {
  return (
    <div className={`login-page ${Oswald.variable} ${BeVietnamPro.variable}`}>
      <RegisterHeader />
      <main className="login-page__main">
        <RegisterHero />
        <section className="login-page__form">
          <RegisterForm />
        </section>
      </main>
    </div>
  );
}
