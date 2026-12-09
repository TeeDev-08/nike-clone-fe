import { describe, expect, it } from 'vitest';

import { mapLocaleDTO, mapLocaleListDTO } from './entity';

describe('mapLocaleDTO', () => {
  it('input không phải object → {}', () => {
    expect(mapLocaleDTO(undefined)).toEqual({});
    expect(mapLocaleDTO([1, 2])).toEqual({});
  });

  it('map đúng field hợp lệ', () => {
    const result = mapLocaleDTO({ id: 1, code: 'vi', name: 'Tiếng Việt', isDefault: true });
    expect(result).toEqual({ id: 1, code: 'vi', name: 'Tiếng Việt', isDefault: true });
  });

  it('ép kiểu sai (code không phải string) → loại bỏ, không lộ giá trị thô', () => {
    expect(mapLocaleDTO({ code: 123 }).code).toBeUndefined();
  });
});

describe('mapLocaleListDTO', () => {
  it('không phải mảng → []', () => {
    expect(mapLocaleListDTO(undefined)).toEqual([]);
  });

  it('map từng phần tử trong mảng', () => {
    expect(mapLocaleListDTO([{ code: 'vi' }, { code: 'en' }])).toHaveLength(2);
  });
});
