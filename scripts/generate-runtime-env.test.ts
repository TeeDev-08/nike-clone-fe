import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// File .cjs, gọi require trực tiếp (không qua import) để test đúng runtime thật sẽ dùng trong
// Docker CMD — không mock, không transpile riêng.
const { buildEnvObject, escapeForInlineScript } = require('./generate-runtime-env.cjs');

describe('buildEnvObject', () => {
  const ORIGINAL_ENV = process.env;

  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  afterEach(() => {
    process.env = ORIGINAL_ENV;
  });

  it('không set biến nào → object rỗng', () => {
    delete process.env.NEXT_PUBLIC_RECAPTCHA_KEY;
    delete process.env.NEXT_PUBLIC_TELEMETRY_ENABLED;
    delete process.env.NEXT_PUBLIC_TELEMETRY_ENDPOINT;
    delete process.env.NEXT_PUBLIC_APP_NAME;
    delete process.env.NEXT_PUBLIC_LOGIN_PAGE;
    expect(buildEnvObject()).toEqual({});
  });

  it('chuỗi rỗng coi như chưa set, không đưa vào output', () => {
    process.env.NEXT_PUBLIC_RECAPTCHA_KEY = '';
    expect(buildEnvObject()).toEqual({});
  });

  it('chỉ lấy đúng 5 key trong allowlist, bỏ qua biến khác dù có prefix NEXT_PUBLIC_', () => {
    process.env.NEXT_PUBLIC_RECAPTCHA_KEY = 'key-abc';
    process.env.NEXT_PUBLIC_TELEMETRY_ENABLED = 'true';
    process.env.NEXT_PUBLIC_SITE_URL = 'khong-duoc-lay'; // không nằm trong allowlist (chỉ server đọc)
    expect(buildEnvObject()).toEqual({ RECAPTCHA_KEY: 'key-abc', TELEMETRY_ENABLED: 'true' });
  });
});

describe('escapeForInlineScript', () => {
  it('escape "<" để không tạo thẻ </script> giả', () => {
    expect(escapeForInlineScript('</script><script>alert(1)</script>')).not.toContain('</script>');
  });

  it('escape U+2028/U+2029 (line/paragraph separator)', () => {
    const result = escapeForInlineScript('a b c');
    expect(result).not.toContain(' ');
    expect(result).not.toContain(' ');
  });

  it('chuỗi bình thường giữ nguyên', () => {
    expect(escapeForInlineScript('/telemetry/v1/events')).toBe('/telemetry/v1/events');
  });
});
