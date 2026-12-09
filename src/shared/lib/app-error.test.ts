import { describe, expect, it } from 'vitest';

import { AppError } from './app-error';

describe('AppError.fromUnknown', () => {
  it('parse đúng shape lỗi Strapi v5 (axios response.data.error)', () => {
    const axiosLikeError = {
      response: {
        status: 404,
        data: {
          error: { name: 'NotFoundError', message: 'Not Found', details: { field: 'slug' } },
        },
      },
    };

    const err = AppError.fromUnknown(axiosLikeError);

    expect(err.status).toBe(404);
    expect(err.code).toBe('NotFoundError');
    expect(err.message).toBe('Not Found');
    expect(err.details).toEqual({ field: 'slug' });
  });

  it('fallback về err.message/err.code khi không có response (lỗi mạng kiểu ECONNREFUSED)', () => {
    const networkError = { message: 'connect ECONNREFUSED 127.0.0.1:1', code: 'ECONNREFUSED' };

    const err = AppError.fromUnknown(networkError);

    expect(err.status).toBe(500);
    expect(err.code).toBe('ECONNREFUSED');
    expect(err.message).toBe('connect ECONNREFUSED 127.0.0.1:1');
  });

  it('dùng fallbackMessage khi input rỗng, không có gì đọc được', () => {
    const err = AppError.fromUnknown({}, 'Custom fallback');

    expect(err.message).toBe('Custom fallback');
    expect(err.status).toBe(500);
    expect(err.code).toBe('APP_ERROR');
    expect(err.details).toEqual({});
  });

  it('không throw khi input là string thuần', () => {
    const err = AppError.fromUnknown('just a string', 'fallback');
    expect(err.message).toBe('fallback');
  });

  it('không throw khi input là null/undefined', () => {
    expect(() => AppError.fromUnknown(null)).not.toThrow();
    expect(() => AppError.fromUnknown(undefined)).not.toThrow();
  });
});

describe('AppError constructor defaults', () => {
  it('dùng default status/code/details khi không truyền options', () => {
    const err = new AppError('boom');
    expect(err.status).toBe(500);
    expect(err.code).toBe('APP_ERROR');
    expect(err.details).toEqual({});
    expect(err.name).toBe('AppError');
  });

  it('method/path là optional, không set thì undefined (strapiHttp gán sau khi tạo)', () => {
    const err = new AppError('boom');
    expect(err.method).toBeUndefined();
    expect(err.path).toBeUndefined();
  });
});
