import { CONFIG } from '@config';
import { logger } from '@core/logger';
import { AppError } from '@shared/lib/app-error';
import axios, { AxiosInstance, AxiosResponseHeaders, RawAxiosResponseHeaders } from 'axios';

export interface IParamsHTTP<TData, TResult = TData> {
  method?: 'get' | 'post' | 'delete' | 'put';
  path: string;
  payload?: unknown;
  params?: Record<string, unknown>;
  config?: {
    responseType?: 'arraybuffer';
    isFormData?: boolean;
    signal?: AbortSignal;
  };
  showSuccess?: boolean;
  showError?: boolean;
  convert?: (response: StrapiExecuteResponse<TData>) => TResult;
}

export interface StrapiExecuteResponse<TData> {
  data: TData;
  meta?: unknown;
  status: number;
  message?: string;
  headers: RawAxiosResponseHeaders | AxiosResponseHeaders;
}

class StrapiHTTP {
  private service: AxiosInstance;

  constructor(baseURL?: string) {
    this.service = axios.create({
      baseURL: baseURL || CONFIG.STRAPI_URL || 'https://nhahangthuyta-cms.dev.altasoftware.vn',
      withCredentials: false,
      headers: {
        Authorization: `Bearer ${CONFIG.AUTH_TOKEN}`,
        'Content-Type': 'application/json',
      },
    });

    this.service.interceptors.request.use(config => config);

    this.service.interceptors.response.use(
      response => response,
      error => {
        return Promise.reject(AppError.fromUnknown(error, 'Strapi API Error'));
      },
    );
  }

  private isPrimitiveOrFile(value: unknown): boolean {
    return (
      typeof value === 'number' ||
      typeof value === 'string' ||
      value instanceof File ||
      value instanceof Blob
    );
  }

  private processData(data: Record<string, unknown>, formData: FormData, parentKey = ''): void {
    const processArrayItem = (
      item: unknown,
      currentFormData: FormData,
      fieldName: string,
      index: number,
    ) => {
      if (item == null) return;

      if (this.isPrimitiveOrFile(item)) {
        formData.append(`${fieldName}[${index}]`, item as string | Blob);
        return;
      }

      if (typeof item === 'object') {
        if (Array.isArray(item)) {
          item.forEach((nestedItem, nestedIndex) =>
            processArrayItem(nestedItem, currentFormData, `${fieldName}[${index}]`, nestedIndex),
          );
        } else {
          this.processData(
            item as Record<string, unknown>,
            currentFormData,
            `${fieldName}[${index}]`,
          );
        }
      }
    };

    for (const key in data) {
      if (!Object.prototype.hasOwnProperty.call(data, key)) continue;

      const value = data[key];
      const fieldName = parentKey ? `${parentKey}.${key}` : key;

      if (value == null) continue;

      if (Array.isArray(value)) {
        value.forEach((item, index) => processArrayItem(item, formData, fieldName, index));
      } else if (this.isPrimitiveOrFile(value)) {
        formData.append(fieldName, value as string | Blob);
      } else if (typeof value === 'object') {
        this.processData(value as Record<string, unknown>, formData, fieldName);
      }
    }
  }

  private getDefaultConfig({ isFormData }: { isFormData?: boolean } = {}) {
    const headers: Record<string, string> = {};
    if (isFormData) headers['Content-Type'] = 'multipart/form-data';
    return { headers };
  }

  async execute<TData = unknown, TResult = TData>({
    method = 'get',
    path,
    payload,
    params,
    config = {},
    showSuccess = true,
    showError = true,
    convert,
  }: IParamsHTTP<TData, TResult>) {
    try {
      const { isFormData, responseType, signal } = config;
      let args: unknown[] = [];

      switch (method) {
        case 'get':
          args = [
            path,
            {
              params,
              responseType,
              signal,
              ...this.getDefaultConfig(),
            },
          ];
          break;

        case 'delete':
          args = [
            path,
            {
              data: payload,
              params,
              signal,
              ...this.getDefaultConfig(),
            },
          ];
          break;

        case 'post':
        case 'put': {
          let dataToSend: unknown = payload;
          if (isFormData) {
            if (payload instanceof FormData) {
              dataToSend = payload;
            } else {
              const formData = new FormData();
              this.processData((payload as Record<string, unknown>) ?? {}, formData);
              dataToSend = formData;
            }
          }

          args = [
            path,
            dataToSend,
            {
              responseType,
              signal,
              ...this.getDefaultConfig({ isFormData }),
            },
          ];
          break;
        }

        default:
          throw new AppError(`Unsupported method: ${method}`, {
            status: 400,
            code: 'UNSUPPORTED_METHOD',
          });
      }

      const response = await (this.service[method] as any)(...args);
      const normalizedData = (response?.data?.data ?? response?.data) as TData;
      const result: StrapiExecuteResponse<TData> = {
        data: normalizedData,
        meta: response?.data?.meta,
        status: response?.status ?? 200,
        message: response?.data?.message,
        headers: response?.headers,
      };

      if (showSuccess) {
        logger.info('strapiHttp', result.message || 'Success', {
          method,
          path,
          status: result.status,
        });
      }

      if (convert) {
        return convert(result);
      }

      return result.data as unknown as TResult;
    } catch (error: unknown) {
      const appError = error instanceof AppError ? error : AppError.fromUnknown(error);
      // Gắn method/path của call này vào AppError để tầng trên (layout.tsx/page.tsx) log lại
      // được đúng method/path/status mà không phải đoán hoặc truyền tay qua nhiều lớp.
      appError.method = method;
      appError.path = path;
      if (showError) {
        // strapiHttp chỉ chạy phía server — antd `message` (client-only) gọi ở đây trước kia
        // không hiển thị gì và không log gì, lỗi bị nuốt hoàn toàn. Log terminal có method/path/
        // status để biết ngay call nào lỗi, không phải đoán.
        logger.error('strapiHttp', appError.message || 'Request failed', {
          method,
          path,
          status: appError.status,
          code: appError.code,
        });
      }
      return Promise.reject(appError);
    }
  }
}

const strapiHttp = new StrapiHTTP();
export default strapiHttp;
