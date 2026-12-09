'use client';

import { useAltaIntl } from '@shared/hook/useTranslate';
import { Button } from 'antd';

import './style.scss';

// Chưa có social login ở backend — nút để disabled, bật lại khi có API.
export default function SocialButtons() {
  const { formatMessage } = useAltaIntl();

  return (
    <div className="login-social">
      <div className="login-social__divider">
        <span className="login-social__line" aria-hidden="true" />
        {formatMessage('login.or')}
        <span className="login-social__line" aria-hidden="true" />
      </div>

      <div className="login-social__buttons">
        <Button className="login-social__btn" shape="round" disabled>
          {formatMessage('login.google')}
        </Button>
        <Button className="login-social__btn" shape="round" disabled>
          {formatMessage('login.facebook')}
        </Button>
      </div>
    </div>
  );
}
