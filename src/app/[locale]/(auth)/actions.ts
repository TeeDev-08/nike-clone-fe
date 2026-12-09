'use server';

import { CONFIG } from '@config';
import { login, verifyOtp } from '@modules/authentication/repository';
import authCookieHttp from '@repository/authCookieHttp';

export interface LoginResult {
  success: boolean;
  message: string;
  accessToken?: string;
  refreshToken?: string;
}

export async function loginAction(identifier: string, remember = false): Promise<LoginResult> {
  if (!CONFIG.AUTH_ENABLED) return { success: false, message: 'Auth is disabled' };

  try {
    const loginRes = await login({ identifier });
    if (!loginRes?.devOtp) {
      return { success: false, message: loginRes?.message || 'Login failed' };
    }

    const verifyRes = await verifyOtp({ identifier, otp: loginRes.devOtp });
    if (!verifyRes?.jwt || !verifyRes?.refreshToken) {
      return { success: false, message: verifyRes?.message || 'Verify OTP failed' };
    }

    await authCookieHttp.applyAuthCookies(verifyRes.jwt, verifyRes.refreshToken, remember);
    return {
      success: true,
      message: 'Logined',
      accessToken: verifyRes.jwt,
      refreshToken: verifyRes.refreshToken,
    };
  } catch (error: any) {
    return { success: false, message: error?.message || 'Login failed' };
  }
}

export async function logoutAction(): Promise<void> {
  if (!CONFIG.AUTH_ENABLED) return;

  await authCookieHttp.clearAuthCookies();
}
