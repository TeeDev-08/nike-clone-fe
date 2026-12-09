'use client';

import { useAltaIntl } from '@shared/hook/useTranslate';
import { Form } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useState } from 'react';

export type RegisterGender = 'male' | 'female' | 'other';

export interface RegisterFormValues {
  last_name: string;
  first_name: string;
  email: string;
  phone_number?: string;
  password: string;
  date_of_birth?: Dayjs | null;
  gender?: RegisterGender;
}

/** Body gửi lên API đăng ký: đã bỏ field tuỳ chọn rỗng, `date_of_birth` ở dạng ISO 8601. */
export interface RegisterPayload {
  last_name: string;
  first_name: string;
  email: string;
  password: string;
  phone_number?: string;
  date_of_birth?: string;
  gender?: RegisterGender;
}

export interface UseRegisterFormOptions {
  /** Gọi API đăng ký. Throw Error để hiển thị thông báo lỗi trên form. */
  onSubmit?: (payload: RegisterPayload) => Promise<void>;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^0\d{9}$/;

const isStrongPassword = (password: string) =>
  password.length >= 8 &&
  /[A-Z]/.test(password) &&
  /[a-z]/.test(password) &&
  /\d/.test(password) &&
  /[^A-Za-z0-9]/.test(password);

const buildPayload = (values: RegisterFormValues): RegisterPayload => {
  const phone = values.phone_number?.trim();

  return {
    last_name: values.last_name.trim(),
    first_name: values.first_name.trim(),
    email: values.email.trim(),
    password: values.password,
    ...(phone ? { phone_number: phone } : {}),
    ...(values.date_of_birth
      ? {
          date_of_birth: new Date(
            `${values.date_of_birth.format('YYYY-MM-DD')}T00:00:00.000Z`,
          ).toISOString(),
        }
      : {}),
    ...(values.gender ? { gender: values.gender } : {}),
  };
};

export const useRegisterForm = ({ onSubmit }: UseRegisterFormOptions = {}) => {
  const { formatMessage } = useAltaIntl();
  const [form] = Form.useForm<RegisterFormValues>();
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);

  const rules = {
    last_name: [
      { required: true, whitespace: true, message: formatMessage('register.lastName.required') },
    ],
    first_name: [
      { required: true, whitespace: true, message: formatMessage('register.firstName.required') },
    ],
    email: [
      { required: true, whitespace: true, message: formatMessage('login.email.required') },
      { pattern: EMAIL_REGEX, message: formatMessage('login.email.invalid') },
    ],
    phone_number: [{ pattern: PHONE_REGEX, message: formatMessage('register.phone.invalid') }],
    password: [
      { required: true, message: formatMessage('login.password.required') },
      {
        validator: (_: unknown, value?: string) =>
          !value || isStrongPassword(value)
            ? Promise.resolve()
            : Promise.reject(new Error(formatMessage('register.password.weak'))),
      },
    ],
    date_of_birth: [
      {
        validator: (_: unknown, value?: Dayjs | null) =>
          !value || !value.isAfter(dayjs())
            ? Promise.resolve()
            : Promise.reject(new Error(formatMessage('register.dateOfBirth.future'))),
      },
    ],
  };

  const clearServerError = () => setServerError(null);

  const handleFinish = async (values: RegisterFormValues) => {
    setSubmitted(true);
    setServerError(null);
    if (!onSubmit) return;

    setLoading(true);
    try {
      const payload = buildPayload(values);
      await onSubmit(payload);
      setRegisteredEmail(payload.email);
    } catch (error) {
      setServerError(
        error instanceof Error && error.message
          ? error.message
          : formatMessage('register.error.default'),
      );
    } finally {
      setLoading(false);
    }
  };

  return {
    form,
    rules,
    loading,
    serverError,
    registeredEmail,
    // Lỗi chỉ hiện sau lần submit đầu tiên, sau đó cập nhật theo lúc gõ.
    validateTrigger: submitted ? ('onChange' as const) : (false as const),
    clearServerError,
    handleFinish,
    handleFinishFailed: () => setSubmitted(true),
    resetRegistered: () => setRegisteredEmail(null),
  };
};
