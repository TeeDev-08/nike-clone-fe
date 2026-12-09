import { describe, expect, it } from 'vitest';

import { mapMenuDTO, mapMenuListDTO } from './entity';

describe('mapMenuDTO', () => {
  it('input không phải object → null', () => {
    expect(mapMenuDTO(undefined)).toBeNull();
    expect(mapMenuDTO([1, 2])).toBeNull();
  });

  it('map đúng field từ input hợp lệ', () => {
    const result = mapMenuDTO({
      documentId: 'doc-1',
      title: 'Trang chủ',
      slug: 'trang-chu',
      path: '/trang-chu',
      type: 'WRAPPER',
      items: [],
    });
    expect(result).toEqual({
      id: 'doc-1',
      title: 'Trang chủ',
      slug: 'trang-chu',
      path: '/trang-chu',
      type: 'WRAPPER',
      items: [],
    });
  });
});

describe('mapMenuListDTO', () => {
  it('không phải mảng → []', () => {
    expect(mapMenuListDTO(undefined)).toEqual([]);
  });

  it('lọc bỏ phần tử map ra null', () => {
    expect(mapMenuListDTO([{ documentId: 'a' }, 'invalid', { documentId: 'b' }])).toHaveLength(2);
  });
});
