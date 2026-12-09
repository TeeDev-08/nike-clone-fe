'use client';

import { useLocaleRouteInfo } from '@shared/hook/useLocaleRouteInfo';
import { useAltaIntl } from '@shared/hook/useTranslate';
import { withLocalePath } from '@shared/lib/localePath';
import { Alert, Button, DatePicker, Form, Input, Select } from 'antd';
import dayjs from 'dayjs';
import Link from 'next/link';
import { useState } from 'react';
import { Eye, EyeOff } from 'react-feather';

import { type UseRegisterFormOptions, useRegisterForm } from '../../hooks/useRegisterForm';
import RegisterField from '../RegisterField';
import RegisterSuccess from '../RegisterSuccess';
import './style.scss';

export default function RegisterForm(props: UseRegisterFormOptions) {
  const { formatMessage } = useAltaIntl();
  const { locale } = useLocaleRouteInfo();
  const [showPassword, setShowPassword] = useState(false);
  const {
    form,
    rules,
    loading,
    serverError,
    registeredEmail,
    validateTrigger,
    clearServerError,
    handleFinish,
    handleFinishFailed,
    resetRegistered,
  } = useRegisterForm(props);

  if (registeredEmail) {
    return (
      <div className="register-form">
        <RegisterSuccess email={registeredEmail} onResend={resetRegistered} />
      </div>
    );
  }

  const genderOptions = [
    { value: 'male', label: formatMessage('register.gender.male') },
    { value: 'female', label: formatMessage('register.gender.female') },
    { value: 'other', label: formatMessage('register.gender.other') },
  ];

  return (
    <div className="register-form">
      <div className="register-form__heading">
        <span className="register-form__badge">{formatMessage('register.hero.badge')}</span>
        <h1 className="register-form__title">{formatMessage('register.title')}</h1>
      </div>

      {serverError && (
        <Alert
          className="register-form__alert"
          type="error"
          showIcon
          role="alert"
          title={serverError}
        />
      )}

      <Form
        form={form}
        name="register"
        layout="vertical"
        requiredMark={false}
        autoComplete="on"
        noValidate
        validateTrigger={validateTrigger}
        onValuesChange={clearServerError}
        onFinish={handleFinish}
        onFinishFailed={handleFinishFailed}
        className="register-form__form"
      >
        <div className="register-form__row">
          <RegisterField
            name="last_name"
            label={formatMessage('register.lastName.label')}
            rules={rules.last_name}
            required
          >
            <Input
              autoComplete="family-name"
              placeholder={formatMessage('register.lastName.placeholder')}
              className="register-field__control"
            />
          </RegisterField>
          <RegisterField
            name="first_name"
            label={formatMessage('register.firstName.label')}
            rules={rules.first_name}
            required
          >
            <Input
              autoComplete="given-name"
              placeholder={formatMessage('register.firstName.placeholder')}
              className="register-field__control"
            />
          </RegisterField>
        </div>

        <div className="register-form__row">
          <RegisterField
            name="email"
            label={formatMessage('login.email.label')}
            rules={rules.email}
            required
          >
            <Input
              type="email"
              autoComplete="email"
              placeholder={formatMessage('login.email.placeholder')}
              className="register-field__control"
            />
          </RegisterField>
          <RegisterField
            name="phone_number"
            label={formatMessage('register.phone.label')}
            rules={rules.phone_number}
          >
            <Input
              type="tel"
              autoComplete="tel"
              placeholder={formatMessage('register.phone.placeholder')}
              className="register-field__control"
            />
          </RegisterField>
        </div>

        <RegisterField
          name="password"
          label={formatMessage('login.password.label')}
          rules={rules.password}
          required
        >
          <Input
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder={formatMessage('register.password.placeholder')}
            className="register-field__control"
            suffix={
              <button
                type="button"
                className="register-form__toggle"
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
        </RegisterField>

        <div className="register-form__row">
          <RegisterField
            name="date_of_birth"
            label={formatMessage('register.dateOfBirth.label')}
            rules={rules.date_of_birth}
          >
            <DatePicker
              format="DD/MM/YYYY"
              placeholder={formatMessage('register.dateOfBirth.placeholder')}
              disabledDate={current => current.isAfter(dayjs(), 'day')}
              inputReadOnly={false}
              className="register-field__control"
            />
          </RegisterField>
          <RegisterField name="gender" label={formatMessage('register.gender.label')}>
            <Select
              allowClear
              options={genderOptions}
              placeholder={formatMessage('register.gender.placeholder')}
              className="register-field__control"
            />
          </RegisterField>
        </div>

        <Button
          className="register-form__submit"
          type="primary"
          htmlType="submit"
          shape="round"
          loading={loading}
          block
        >
          {formatMessage(loading ? 'register.submitting' : 'register.submit')}
        </Button>
      </Form>

      <p className="register-form__login">
        {formatMessage('register.hasAccount')}{' '}
        <Link href={withLocalePath('/login', locale)}>{formatMessage('register.login')}</Link>
      </p>
    </div>
  );
}
