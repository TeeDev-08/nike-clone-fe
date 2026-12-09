'use client';

import { useAltaIntl } from '@shared/hook/useTranslate';
import { Form } from 'antd';
import { useState } from 'react';

export interface LoginFormValues {
  email: string;
  password: string;
}

export interface UseLoginFormOptions {
  /** Gọi API đăng nhập. Throw Error để hiển thị thông báo lỗi trên form. */
  onSubmit?: (values: LoginFormValues) => Promise<void>;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const useLoginForm = ({ onSubmit }: UseLoginFormOptions = {}) => {
  const { formatMessage } = useAltaIntl();
  const [form] = Form.useForm<LoginFormValues>();
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const rules = {
    email: [
      { required: true, whitespace: true, message: formatMessage('login.email.required') },
      { pattern: EMAIL_REGEX, message: formatMessage('login.email.invalid') },
    ],
    password: [{ required: true, message: formatMessage('login.password.required') }],
  };

  const clearServerError = () => setServerError(null);

  const handleFinish = async (values: LoginFormValues) => {
    setSubmitted(true);
    setServerError(null);
    if (!onSubmit) return;

    setLoading(true);
    try {
      await onSubmit({ ...values, email: values.email.trim() });
    } catch (error) {
      setServerError(
        error instanceof Error && error.message
          ? error.message
          : formatMessage('login.error.default'),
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
    // Lỗi chỉ hiện sau lần submit đầu tiên, sau đó cập nhật theo lúc gõ.
    validateTrigger: submitted ? ('onChange' as const) : (false as const),
    clearServerError,
    handleFinish,
    handleFinishFailed: () => setSubmitted(true),
  };
};
