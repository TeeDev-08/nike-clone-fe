'use client';

import { loginHero } from '@assets/images';
import { useAltaIntl } from '@shared/hook/useTranslate';
import Image from 'next/image';

import './style.scss';

export default function RegisterHero() {
  const { formatMessage } = useAltaIntl();

  return (
    <section className="register-hero">
      <div className="register-hero__content">
        <span className="register-hero__badge">{formatMessage('register.hero.badge')}</span>
        <h2 className="register-hero__title">
          {formatMessage('register.hero.titleLine1')}
          <br />
          {formatMessage('register.hero.titleLine2')}
        </h2>
        <p className="register-hero__description">{formatMessage('register.hero.description')}</p>
      </div>

      <div className="register-hero__media">
        <Image
          src={loginHero}
          alt=""
          fill
          priority
          sizes="(max-width: 1024px) 40vw, 36vw"
          className="register-hero__image"
        />
      </div>
    </section>
  );
}
