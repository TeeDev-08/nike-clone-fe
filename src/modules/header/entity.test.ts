import { describe, expect, it } from 'vitest';

import { mapHeaderDTO, mapHeaderListDTO } from './entity';

describe('mapHeaderDTO', () => {
  it('input không phải object → {}', () => {
    expect(mapHeaderDTO(undefined)).toEqual({});
    expect(mapHeaderDTO([1, 2])).toEqual({});
  });

  it('map đúng field, ép kiểu sai thành undefined', () => {
    const result = mapHeaderDTO({ id: 1, documentId: 123, locale: 'vi' });
    expect(result.documentId).toBeUndefined(); // 123 không phải string
    expect(result.locale).toBe('vi');
  });

  it('logo/logoMobile không phải object → null', () => {
    const result = mapHeaderDTO({ logo: 'x', logoMobile: null });
    expect(result.logo).toBeNull();
    expect(result.logoMobile).toBeNull();
  });

  it('pageContact không phải object → null, là object → giữ nguyên', () => {
    expect(mapHeaderDTO({ pageContact: 'x' }).pageContact).toBeNull();
    expect(mapHeaderDTO({ pageContact: { path: 'lien-he' } }).pageContact).toEqual({
      path: 'lien-he',
    });
  });

  it('localizations không phải mảng → []', () => {
    expect(mapHeaderDTO({}).localizations).toEqual([]);
    expect(mapHeaderDTO({ localizations: [1, 2] }).localizations).toEqual([1, 2]);
  });
});

describe('mapHeaderListDTO', () => {
  it('không phải mảng → []', () => {
    expect(mapHeaderListDTO(undefined)).toEqual([]);
  });

  it('map từng phần tử trong mảng', () => {
    expect(mapHeaderListDTO([{ locale: 'vi' }, { locale: 'en' }])).toHaveLength(2);
  });
});
