'use client';

import { useAltaIntl } from '@shared/hook/useTranslate';
import { useLocaleRouteInfo } from '@shared/hook/useLocaleRouteInfo';
import { withLocalePath } from '@shared/lib/localePath';
import { Alert, Button, Form, Input } from 'antd';
import Link from 'next/link';
import { useState } from 'react';
import { Eye, EyeOff } from 'react-feather';

import { type UseLoginFormOptions, useLoginForm } from '../../hooks/useLoginForm';
import SocialButtons from '../SocialButtons';
import './style.scss';

export default function LoginForm(props: UseLoginFormOptions) {
  const { formatMessage } = useAltaIntl();
  const { locale } = useLocaleRouteInfo();
  const [showPassword, setShowPassword] = useState(false);
  const {
    form,
    rules,
    loading,
    serverError,
    validateTrigger,
    clearServerError,
    handleFinish,
    handleFinishFailed,
  } = useLoginForm(props);

  return (
    <div className="login-form">
      <div className="login-form__heading">
        <span className="login-form__badge">{formatMessage('login.hero.badge')}</span>
        <h1 className="login-form__title">{formatMessage('login.title')}</h1>
        <p className="login-form__subtitle">{formatMessage('login.subtitle')}</p>
      </div>

      {serverError && (
        <Alert
          className="login-form__alert"
          type="error"
          showIcon
          role="alert"
          title={serverError}
        />
      )}

      <Form
        form={form}
        name="login"
        layout="vertical"
        requiredMark={false}
        autoComplete="on"
        noValidate
        validateTrigger={validateTrigger}
        onValuesChange={clearServerError}
        onFinish={handleFinish}
        onFinishFailed={handleFinishFailed}
        className="login-form__form"
      >
        <div className="login-form__field">
          <label className="login-form__label" htmlFor="login_email">
            {formatMessage('login.email.label')}
          </label>
          <Form.Item name="email" rules={rules.email}>
            <Input
              type="email"
              autoComplete="email"
              placeholder={formatMessage('login.email.placeholder')}
              className="login-form__input"
            />
          </Form.Item>
        </div>

        <div className="login-form__field">
          <div className="login-form__label-row">
            <label className="login-form__label" htmlFor="login_password">
              {formatMessage('login.password.label')}
            </label>
            <Link
              className="login-form__forgot"
              href={withLocalePath('/forgot-password', locale)}
            >
              {formatMessage('login.forgotPassword')}
            </Link>
          </div>
          <Form.Item name="password" rules={rules.password}>
            <Input
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder={formatMessage('login.password.placeholder')}
              className="login-form__input"
              suffix={
                <button
                  type="button"
                  className="login-form__toggle"
                  aria-label={formatMessage(
                    showPassword ? 'login.password.hide' : 'login.password.show',
                  )}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword(prev => !prev)}
                >
                  {showPassword ? (
                    <EyeOff size={20} aria-hidden="true" />
                  ) : (
                    <Eye size={20} aria-hidden="true" />
                  )}
                </button>
              }
            />
          </Form.Item>
        </div>

        <Button
          className="login-form__submit"
          type="primary"
          htmlType="submit"
          shape="round"
          loading={loading}
          block
        >
          {formatMessage(loading ? 'login.submitting' : 'login.submit')}
        </Button>
      </Form>

      <SocialButtons />

      <p className="login-form__register">
        {formatMessage('login.noAccount')}{' '}
        <Link href={withLocalePath('/register', locale)}>{formatMessage('login.register')}</Link>
      </p>
    </div>
  );
}
