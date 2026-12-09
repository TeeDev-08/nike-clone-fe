import { CONFIG } from '@config';
import { LOGGED_IN_COOKIE } from '@shared/lib/authSession';
import axios, { AxiosInstance } from 'axios';
import { cookies } from 'next/headers';
import 'server-only';

export const ACCESS_TOKEN_COOKIE = 'token';
export const REFRESH_TOKEN_COOKIE = 'refreshToken';
export const REMEMBER_COOKIE = 'rememberMe';

const COOKIE_BASE_OPTIONS = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' } as const;

class AuthCookieHttp {
  private service: AxiosInstance;

  private inFlightRefreshByToken = new Map<string, Promise<string | null>>();

  constructor() {
    // validateStatus: luôn true để tự đọc `status` như fetch (không throw ở 4xx/5xx) — giữ code xử lý
    // 401/retry ở dưới gọn, khớp đúng cấu trúc đã thiết kế cho execute()/refreshAccessToken().
    this.service = axios.create({
      baseURL: CONFIG.API_BASE_URL,
      timeout: 10000,
      validateStatus: () => true,
    });
  }

  async applyAuthCookies(token: string, refreshToken: string, remember = false) {
    const store = await cookies();
    const options = (maxAge: number) => ({
      ...COOKIE_BASE_OPTIONS,
      ...(remember ? { maxAge } : {}),
    });

    store.set(ACCESS_TOKEN_COOKIE, token, options(CONFIG.ACCESS_TOKEN_MAX_AGE));
    store.set(REFRESH_TOKEN_COOKIE, refreshToken, options(CONFIG.REFRESH_TOKEN_MAX_AGE));
    store.set(REMEMBER_COOKIE, String(remember), options(CONFIG.REFRESH_TOKEN_MAX_AGE));
    store.set(LOGGED_IN_COOKIE, '1', { ...options(CONFIG.REFRESH_TOKEN_MAX_AGE), httpOnly: false });
  }

  async clearAuthCookies() {
    const store = await cookies();
    store.delete(ACCESS_TOKEN_COOKIE);
    store.delete(REFRESH_TOKEN_COOKIE);
    store.delete(REMEMBER_COOKIE);
    store.delete(LOGGED_IN_COOKIE);
  }

  async refreshAccessToken(): Promise<string | null> {
    const store = await cookies();
    const refreshToken = store.get(REFRESH_TOKEN_COOKIE)?.value;
    if (!refreshToken) return null;

    const existing = this.inFlightRefreshByToken.get(refreshToken);
    if (existing) return existing; // request khác của CÙNG user này đang refresh -> chờ chung, không gọi thêm

    const promise = (async () => {
      try {
        const res = await this.service.post(
          '/auth/token/refresh',
          { data: { refreshToken } },
          { headers: { Authorization: `Bearer ${CONFIG.AUTH_TOKEN}` } },
        );

        if (res.status < 200 || res.status >= 300) return null; // refresh_token sai/hết hạn/đã bị rotate

        const { jwt, refreshToken: newRefreshToken } = res.data?.data ?? {};

        if (!jwt || !newRefreshToken) return null;

        const remember = store.get(REMEMBER_COOKIE)?.value === 'true';
        await this.applyAuthCookies(jwt, newRefreshToken, remember);
        return jwt as string;
      } catch {
        // Không clear cookie ở đây: lỗi này có thể chỉ do thua race refresh với 1 worker khác (nếu CPU chạy nhiều worker),
        // không chắc session đã chết — xoá nhầm sẽ mất cookie mới mà worker thắng vừa set.
        return null;
      }
    })();

    this.inFlightRefreshByToken.set(refreshToken, promise);
    try {
      return await promise;
    } finally {
      this.inFlightRefreshByToken.delete(refreshToken); // dọn để lần 401 tiếp theo được refresh lại, không kẹt promise cũ mãi mãi
    }
  }

  async execute(
    path: string,
    init: { method: string; headers: Headers; body?: ArrayBuffer },
  ): Promise<Response> {
    const store = await cookies();
    const token = store.get(ACCESS_TOKEN_COOKIE)?.value;

    const sendRequest = (authToken?: string) => {
      const headers: Record<string, string> = {};
      init.headers.forEach((value, key) => {
        headers[key] = value;
      });
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      return this.service.request({
        url: `/${path}`,
        method: init.method,
        headers,
        data: init.body ? Buffer.from(init.body) : undefined,
        responseType: 'text',
      });
    };

    let res = await sendRequest(token);
    if (res.status === 401) {
      const newAccessToken = await this.refreshAccessToken();
      if (newAccessToken) res = await sendRequest(newAccessToken);
    }

    // 204/205/304 không được có body — `new Response(body, { status })` ném TypeError nếu body khác null.
    const isNullBodyStatus = [204, 205, 304].includes(res.status);
    return new Response(isNullBodyStatus ? null : res.data, { status: res.status });
  }
}

const authCookieHttp = new AuthCookieHttp();
export default authCookieHttp;
