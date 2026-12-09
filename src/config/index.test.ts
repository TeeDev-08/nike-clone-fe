import { afterEach, describe, expect, it, vi } from 'vitest';

import { getRuntimeEnv } from './index';

describe('getRuntimeEnv', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('không có window (server) → luôn undefined', () => {
    // Vitest environment: 'node' — window vốn đã undefined, không cần stub, chỉ xác nhận rõ ràng.
    expect(getRuntimeEnv('RECAPTCHA_KEY')).toBeUndefined();
  });

  it('có window nhưng window.__ENV__ chưa có (file public/env.js chưa tồn tại) → undefined', () => {
    vi.stubGlobal('window', {});
    expect(getRuntimeEnv('RECAPTCHA_KEY')).toBeUndefined();
  });

  it('có window.__ENV__ nhưng thiếu đúng key đang hỏi → undefined', () => {
    vi.stubGlobal('window', { __ENV__: { TELEMETRY_ENABLED: 'true' } });
    expect(getRuntimeEnv('RECAPTCHA_KEY')).toBeUndefined();
  });

  it('có đủ key → trả đúng giá trị runtime', () => {
    vi.stubGlobal('window', { __ENV__: { RECAPTCHA_KEY: 'runtime-key' } });
    expect(getRuntimeEnv('RECAPTCHA_KEY')).toBe('runtime-key');
  });
});
