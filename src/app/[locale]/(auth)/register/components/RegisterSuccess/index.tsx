'use client';

import { useLocaleRouteInfo } from '@shared/hook/useLocaleRouteInfo';
import { useAltaIntl } from '@shared/hook/useTranslate';
import { withLocalePath } from '@shared/lib/localePath';
import { Button } from 'antd';
import Link from 'next/link';
import { Mail } from 'react-feather';

import './style.scss';

interface RegisterSuccessProps {
  email: string;
  onResend: () => void;
}

export default function RegisterSuccess({ email, onResend }: RegisterSuccessProps) {
  const { formatMessage } = useAltaIntl();
  const { locale } = useLocaleRouteInfo();

  return (
    <div className="register-success" role="status">
      <span className="register-success__icon">
        <Mail size={26} aria-hidden="true" />
      </span>
      <h2 className="register-success__title">{formatMessage('register.success.title')}</h2>
      <p className="register-success__description">
        {formatMessage('register.success.descriptionPrefix')} <strong>{email}</strong>.{' '}
        {formatMessage('register.success.descriptionSuffix')}
      </p>
      <div className="register-success__actions">
        <Link className="register-success__login" href={withLocalePath('/login', locale)}>
          {formatMessage('register.success.backToLogin')}
        </Link>
        <Button className="register-success__resend" shape="round" onClick={onResend}>
          {formatMessage('register.success.resend')}
        </Button>
      </div>
    </div>
  );
}
