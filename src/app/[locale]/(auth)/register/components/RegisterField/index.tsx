import { Form } from 'antd';
import type { Rule } from 'antd/es/form';
import type { ReactNode } from 'react';

import './style.scss';

interface RegisterFieldProps {
  name: string;
  label: string;
  rules?: Rule[];
  required?: boolean;
  children: ReactNode;
}

/** Label + Form.Item: `htmlFor` khớp id antd sinh ra (`register_<name>`). */
export default function RegisterField({
  name,
  label,
  rules,
  required = false,
  children,
}: RegisterFieldProps) {
  return (
    <div className="register-field">
      <label className="register-field__label" htmlFor={`register_${name}`}>
        {label}
        {required && (
          <span className="register-field__required" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      <Form.Item name={name} rules={rules}>
        {children}
      </Form.Item>
    </div>
  );
}
