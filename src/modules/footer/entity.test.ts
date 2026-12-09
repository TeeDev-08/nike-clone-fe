import { describe, expect, it } from 'vitest';

import { mapFooterDTO, mapFooterListDTO } from './entity';

describe('mapFooterDTO', () => {
  it('input không phải object → {}', () => {
    expect(mapFooterDTO(undefined)).toEqual({});
    expect(mapFooterDTO([1, 2])).toEqual({});
    expect(mapFooterDTO('string')).toEqual({});
  });

  it('map đúng field, ép kiểu sai thành undefined', () => {
    const result = mapFooterDTO({ id: 1, documentId: 123, locale: 'vi' });
    expect(result.documentId).toBeUndefined(); // 123 không phải string
    expect(result.locale).toBe('vi');
  });

  it('absoluteFooter/footer không phải object → null', () => {
    const result = mapFooterDTO({ absoluteFooter: 'x', footer: null });
    expect(result.absoluteFooter).toBeNull();
    expect(result.footer).toBeNull();
  });

  it('absoluteFooter/footer hợp lệ → giữ nguyên object', () => {
    const result = mapFooterDTO({
      absoluteFooter: { copyRight: 'C' },
      footer: { column1: { zalo: 'z' } },
    });
    expect(result.absoluteFooter).toEqual({ copyRight: 'C' });
    expect(result.footer).toEqual({ column1: { zalo: 'z' } });
  });
});

describe('mapFooterListDTO', () => {
  it('không phải mảng → []', () => {
    expect(mapFooterListDTO(undefined)).toEqual([]);
  });

  it('map từng phần tử trong mảng', () => {
    expect(mapFooterListDTO([{ locale: 'vi' }, { locale: 'en' }])).toHaveLength(2);
  });
});
