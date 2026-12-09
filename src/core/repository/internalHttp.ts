import { CONFIG } from '@config';
import { getMessageApi } from '@shared/lib/antdMessageBridge';
import { getLocaleAndSlugFromPathname, withLocalePath } from '@shared/lib/localePath';
import { message as staticMessage } from 'antd';
import axios, {
  AxiosInstance,
  AxiosRequestConfig,
  AxiosResponse,
  InternalAxiosRequestConfig,
} from 'axios';

const LOGOUT_ENDPOINT = '/api/auth/logout';
const RETRY_DELAY_MS = 300;

interface IRetryableConfig extends InternalAxiosRequestConfig {
  _retried?: boolean;
}

export interface IInternalHttpOptions {
  params?: Record<string, any>;
  method?: 'get' | 'post' | 'put' | 'delete';
  body?: any;
  headers?: Record<string, string>;
  showSuccess?: boolean;
  showError?: boolean;
  responseType?: AxiosRequestConfig['responseType'];
}

class InternalHttp {
  private service: AxiosInstance;

  constructor() {
    this.service = axios.create({
      baseURL: '',
      withCredentials: false,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.service.interceptors.request.use(
      config => config,
      error => Promise.reject(error),
    );

    this.service.interceptors.response.use(
      response => response,
      async error => {
        const config = error?.config as IRetryableConfig | undefined;
        if (error?.response?.status === 401 && config && !config._retried) {
          // Chưa kết luận logout ngay: gọi lại đúng request đó 1 lần, vì 401 có thể chỉ là thua race refresh.
          config._retried = true;
          await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
          try {
            return await this.service.request(config);
          } catch (retryError: any) {
            if (retryError?.response?.status === 401) {
              await this.handleSessionExpired();
            }
            return Promise.reject(retryError);
          }
        }
        return Promise.reject(error);
      },
    );
  }

  // Phiên hết hạn hẳn: xoá cookie (server) -> xoá profile trong redux -> về trang login giữ nguyên locale.
  // Xoá cookie phải thành công mới redirect, nếu không proxy.ts thấy còn token sẽ đá ngược khỏi trang login và lặp vô hạn.
  private async handleSessionExpired() {
    if (typeof window === 'undefined') return;
    try {
      await axios.post(LOGOUT_ENDPOINT);

      // import động: tránh kéo store ('use client') vào module graph phía server, vì repository.ts cũng được server action import.
      const [{ default: store }, { removeProfile }] = await Promise.all([
        import('@core/store/redux'),
        import('@modules/authentication/profileStore'),
      ]);
      store.dispatch(removeProfile());

      const { locale } = getLocaleAndSlugFromPathname(window.location.pathname);
      const loginPath = withLocalePath(CONFIG.LOGIN_PAGE, locale);
      if (window.location.pathname !== loginPath) {
        window.location.href = loginPath;
      }
    } catch {
      // Không xoá được cookie thì giữ nguyên trạng thái, caller vẫn nhận lỗi 401 gốc.
    }
  }

  async request<T>(url: string, options: IInternalHttpOptions = {}): Promise<T> {
    const {
      method = 'get',
      params,
      body,
      headers,
      showSuccess = false,
      showError = false,
      responseType,
    } = options;

    try {
      const isFormData = body instanceof FormData;

      const config: AxiosRequestConfig = {
        url,
        method,
        params,
        data: body,
        headers: isFormData ? { 'Content-Type': 'multipart/form-data', ...headers } : headers,
        responseType,
      };

      const response: AxiosResponse = await this.service.request(config);

      if (showSuccess) {
        (getMessageApi() ?? staticMessage).success(response?.data?.message || 'Success');
      }

      return response.data as T;
    } catch (error: any) {
      const rawErrMsg = error?.response?.data?.error?.message;
      const errMsg = typeof rawErrMsg === 'string' && rawErrMsg ? rawErrMsg : 'Request failed';
      if (showError) {
        (getMessageApi() ?? staticMessage).error(errMsg);
      }

      return Promise.reject(error);
    }
  }

  get<T>(url: string, params?: Record<string, any>, opts?: Partial<IInternalHttpOptions>) {
    return this.request<T>(url, { method: 'get', params, ...opts });
  }

  post<T>(url: string, body?: any, opts?: Partial<IInternalHttpOptions>) {
    return this.request<T>(url, { method: 'post', body, ...opts });
  }

  put<T>(url: string, body?: any, opts?: Partial<IInternalHttpOptions>) {
    return this.request<T>(url, { method: 'put', body, ...opts });
  }

  delete<T>(url: string, body?: any, opts?: Partial<IInternalHttpOptions>) {
    return this.request<T>(url, { method: 'delete', body, ...opts });
  }
}

const internalHttp = new InternalHttp();
export default internalHttp;
