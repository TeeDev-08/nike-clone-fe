/* eslint-disable import/no-anonymous-default-export */
import internalHttp, { IInternalHttpOptions } from '@repository/internalHttp';
import strapiHttp from '@repository/strapiHttp';

export interface ILoginOtpResponse {
  success: boolean;
  code: string;
  message: string;
  devOtp?: string;
  expiresIn?: number;
}

export interface IVerifyOtpResponse {
  success: boolean;
  code: string;
  message: string;
  jwt?: string;
  refreshToken?: string;
  refreshTokenExpiresIn?: number;
}

export const login = (payload: { identifier: string }) =>
  strapiHttp.execute<ILoginOtpResponse>({
    method: 'post',
    path: '/auth/login/otp',
    payload: { data: payload },
  });

export const verifyOtp = (payload: { identifier: string; otp: string }) =>
  strapiHttp.execute<IVerifyOtpResponse>({
    method: 'post',
    path: '/auth/otp/verify',
    payload: { data: payload },
  });

export const getProfile = (opts?: Partial<IInternalHttpOptions>) =>
  internalHttp.request('/api/protected/user/me', {
    method: 'get',
    showSuccess: false,
    showError: true,
    ...opts,
  });
