'use client';

import { loginLogo } from '@assets/images';
import { useAltaIntl } from '@shared/hook/useTranslate';
import { useLocaleRouteInfo } from '@shared/hook/useLocaleRouteInfo';
import { withLocalePath } from '@shared/lib/localePath';
import Image from 'next/image';
import Link from 'next/link';
import { X } from 'react-feather';

import './style.scss';

export default function LoginHeader() {
  const { formatMessage } = useAltaIntl();
  const { locale } = useLocaleRouteInfo();

  return (
    <header className="login-header">
      <Link href={withLocalePath('/', locale)} className="login-header__logo">
        <Image
          src={loginLogo}
          alt={formatMessage('login.logoLabel')}
          width={1133}
          height={559}
          priority
          className="login-header__logo-image"
        />
      </Link>

      <p className="login-header__register">
        {formatMessage('login.noAccount')}{' '}
        <Link href={withLocalePath('/register', locale)}>{formatMessage('login.register')}</Link>
      </p>

      <Link
        href={withLocalePath('/', locale)}
        className="login-header__close"
        aria-label={formatMessage('login.close')}
      >
        <X size={22} aria-hidden="true" />
      </Link>
    </header>
  );
}
