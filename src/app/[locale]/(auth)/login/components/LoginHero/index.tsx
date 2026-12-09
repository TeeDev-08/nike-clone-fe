'use client';

import { loginHero } from '@assets/images';
import { useAltaIntl } from '@shared/hook/useTranslate';
import Image from 'next/image';

import './style.scss';

export default function LoginHero() {
  const { formatMessage } = useAltaIntl();

  return (
    <section className="login-hero">
      <div className="login-hero__content">
        <span className="login-hero__badge">{formatMessage('login.hero.badge')}</span>
        <h2 className="login-hero__title">
          {formatMessage('login.hero.titleLine1')}
          <br />
          {formatMessage('login.hero.titleLine2')}
        </h2>
        <p className="login-hero__description">{formatMessage('login.hero.description')}</p>
      </div>

      <div className="login-hero__media">
        <Image
          src={loginHero}
          alt=""
          fill
          priority
          sizes="(max-width: 1024px) 40vw, 36vw"
          className="login-hero__image"
        />
      </div>
    </section>
  );
}
