import { describe, expect, it } from 'vitest';

import {
  getLocaleAndSlugFromPathname,
  isExternalPath,
  replaceLocaleInPathname,
  withLocalePath,
} from './localePath';

describe('isExternalPath', () => {
  it.each(['https://example.com', 'http://example.com', 'mailto:a@b.com', 'tel:0123456789', '#section'])(
    'coi "%s" là external',
    value => {
      expect(isExternalPath(value)).toBe(true);
    },
  );

  it('path nội bộ không phải external', () => {
    expect(isExternalPath('/vi/trang-chu')).toBe(false);
  });
});

describe('withLocalePath', () => {
  it('thêm prefix locale cho path thường', () => {
    expect(withLocalePath('/gioi-thieu', 'vi')).toBe('/vi/gioi-thieu');
  });

  it('tự thêm dấu / đầu nếu path thiếu', () => {
    expect(withLocalePath('gioi-thieu', 'vi')).toBe('/vi/gioi-thieu');
  });

  it('path rỗng/undefined -> trả về root của locale', () => {
    expect(withLocalePath(undefined, 'vi')).toBe('/vi');
    expect(withLocalePath('', 'vi')).toBe('/vi');
  });

  it('không prefix 2 lần nếu path đã có sẵn locale', () => {
    expect(withLocalePath('/vi/gioi-thieu', 'vi')).toBe('/vi/gioi-thieu');
    expect(withLocalePath('/vi', 'vi')).toBe('/vi');
  });

  it('giữ nguyên URL external, không prefix', () => {
    expect(withLocalePath('https://example.com', 'vi')).toBe('https://example.com');
  });
});

describe('replaceLocaleInPathname', () => {
  it('đổi đúng segment locale đầu tiên', () => {
    expect(replaceLocaleInPathname('/vi/gioi-thieu', 'vi', 'en')).toBe('/en/gioi-thieu');
  });

  it('fallback qua withLocalePath khi path chưa có locale', () => {
    expect(replaceLocaleInPathname('/gioi-thieu', 'vi', 'en')).toBe('/en/gioi-thieu');
  });
});

describe('getLocaleAndSlugFromPathname', () => {
  it('tách đúng locale hợp lệ + slug còn lại', () => {
    expect(getLocaleAndSlugFromPathname('/en/gioi-thieu/team')).toEqual({
      locale: 'en',
      slugSegments: ['gioi-thieu', 'team'],
    });
  });

  it('segment đầu không phải locale hợp lệ -> coi cả path là slug, fallback default locale', () => {
    const result = getLocaleAndSlugFromPathname('/gioi-thieu');
    expect(result.slugSegments).toEqual(['gioi-thieu']);
  });

  it('path gốc "/" -> slugSegments rỗng', () => {
    expect(getLocaleAndSlugFromPathname('/').slugSegments).toEqual([]);
  });
});
