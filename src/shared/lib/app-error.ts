export class AppError extends Error {
  status: number;
  code: string;
  details: Record<string, unknown>;
  // Gán thêm sau khi tạo (không qua constructor) — nơi bắt lỗi (strapiHttp) biết method/path
  // của call vừa thất bại, còn AppError.fromUnknown thì không. Optional vì lỗi không phải lúc
  // nào cũng phát sinh từ 1 HTTP call có method/path (vd lỗi validate nội bộ).
  method?: string;
  path?: string;

  constructor(
    message: string,
    options?: { status?: number; code?: string; details?: Record<string, unknown> },
  ) {
    super(message);
    this.name = 'AppError';
    this.status = options?.status ?? 500;
    this.code = options?.code ?? 'APP_ERROR';
    this.details = options?.details ?? {};
  }

  static fromUnknown(error: unknown, fallbackMessage = 'Internal Server Error') {
    const err = error as any;
    const message = err?.response?.data?.error?.message || err?.message || fallbackMessage;
    const status =
      err?.response?.status || err?.status || err?.response?.data?.error?.status || 500;
    const code = err?.response?.data?.error?.name || err?.code || 'APP_ERROR';
    const details = err?.response?.data?.error?.details || {};

    return new AppError(message, { status, code, details });
  }
}
