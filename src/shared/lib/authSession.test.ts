import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  AUTH_LOADING_ATTR,
  AUTH_LOADING_SCRIPT,
  clearAuthLoading,
  hasLoggedInCookie,
} from './authSession';

// environment: 'node' nên dựng document giả, đủ dùng cho những gì authSession chạm tới.
const stubDocument = (cookie: string | (() => string)) => {
  const attrs = new Set<string>();
  const doc = {
    get cookie() {
      return typeof cookie === 'function' ? cookie() : cookie;
    },
    documentElement: {
      setAttribute: (name: string) => attrs.add(name),
      removeAttribute: (name: string) => attrs.delete(name),
      hasAttribute: (name: string) => attrs.has(name),
    },
  };
  vi.stubGlobal('document', doc);
  return doc;
};

const runScript = () => new Function(AUTH_LOADING_SCRIPT)();

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('hasLoggedInCookie', () => {
  it.each([
    ['isLoggedIn=1', true],
    ['a=b; isLoggedIn=1; c=d', true],
    ['a=b; isLoggedIn=1', true],
    ['', false],
    ['isLoggedIn=0', false],
    ['isLoggedIn=10', false],
    ['xisLoggedIn=1', false],
    ['token=abc', false],
  ])('cookie %j → %s', (cookie, expected) => {
    stubDocument(cookie);
    expect(hasLoggedInCookie()).toBe(expected);
  });

  it('không có document (SSR) → false, không ném lỗi', () => {
    expect(hasLoggedInCookie()).toBe(false);
  });
});

describe('AUTH_LOADING_SCRIPT', () => {
  it('có cờ → gắn thuộc tính lên <html>', () => {
    const doc = stubDocument('a=b; isLoggedIn=1');
    runScript();
    expect(doc.documentElement.hasAttribute(AUTH_LOADING_ATTR)).toBe(true);
  });

  it('không có cờ → không gắn gì', () => {
    const doc = stubDocument('a=b');
    runScript();
    expect(doc.documentElement.hasAttribute(AUTH_LOADING_ATTR)).toBe(false);
  });

  it('cho cùng kết quả với hasLoggedInCookie() trên mọi dạng cookie', () => {
    const cases = [
      '',
      'isLoggedIn=1',
      'a=b; isLoggedIn=1',
      'isLoggedIn=0',
      'xisLoggedIn=1',
      'isLoggedIn=10',
    ];
    cases.forEach(cookie => {
      const doc = stubDocument(cookie);
      runScript();
      expect(doc.documentElement.hasAttribute(AUTH_LOADING_ATTR)).toBe(hasLoggedInCookie());
    });
  });

  it('đọc document.cookie ném lỗi → nuốt lỗi, không làm hỏng việc parse trang', () => {
    stubDocument(() => {
      throw new Error('cookie bị chặn');
    });
    expect(() => runScript()).not.toThrow();
  });
});

describe('clearAuthLoading', () => {
  it('gỡ thuộc tính khỏi <html>', () => {
    const doc = stubDocument('isLoggedIn=1');
    runScript();
    clearAuthLoading();
    expect(doc.documentElement.hasAttribute(AUTH_LOADING_ATTR)).toBe(false);
  });

  it('không có document (SSR) → không ném lỗi', () => {
    expect(() => clearAuthLoading()).not.toThrow();
  });
});
