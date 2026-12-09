'use client';

import { loginLogo } from '@assets/images';
import { useLocaleRouteInfo } from '@shared/hook/useLocaleRouteInfo';
import { useAltaIntl } from '@shared/hook/useTranslate';
import { withLocalePath } from '@shared/lib/localePath';
import Image from 'next/image';
import Link from 'next/link';
import { X } from 'react-feather';

import './style.scss';

export default function RegisterHeader() {
  const { formatMessage } = useAltaIntl();
  const { locale } = useLocaleRouteInfo();

  return (
    <header className="register-header">
      <Link href={withLocalePath('/', locale)} className="register-header__logo">
        <Image
          src={loginLogo}
          alt={formatMessage('login.logoLabel')}
          width={1133}
          height={559}
          priority
          className="register-header__logo-image"
        />
      </Link>

      <p className="register-header__login">
        {formatMessage('register.hasAccount')}{' '}
        <Link href={withLocalePath('/login', locale)}>{formatMessage('register.login')}</Link>
      </p>

      <Link
        href={withLocalePath('/', locale)}
        className="register-header__close"
        aria-label={formatMessage('login.close')}
      >
        <X size={22} aria-hidden="true" />
      </Link>
    </header>
  );
}
