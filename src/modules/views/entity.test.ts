import { describe, expect, it } from 'vitest';

import { mapPageViewDTO, mapPageViewListDTO } from './entity';

describe('mapPageViewDTO', () => {
  it('map đúng object Strapi v5 flat (không có .attributes)', () => {
    const result = mapPageViewDTO({
      id: 1,
      documentId: 'abc',
      title: 'Trang chủ',
      slug: 'trang-chu',
      locale: 'vi',
      seo: { metaTitle: 'SEO title' },
      dynamicZone: [{ __component: 'block.hero', id: 1 }],
    });

    expect(result?.title).toBe('Trang chủ');
    expect(result?.slug).toBe('trang-chu');
    expect(result?.dynamicZone).toHaveLength(1);
    expect(result?.dynamicZone?.[0]?.__component).toBe('block.hero');
  });

  it('unwrap mảng 1 phần tử (kiểu response list của Strapi)', () => {
    const result = mapPageViewDTO([{ id: 1, slug: 'trang-chu' }]);
    expect(result?.slug).toBe('trang-chu');
  });

  it('mảng rỗng -> null (not-found hợp lệ, không phải lỗi)', () => {
    expect(mapPageViewDTO([])).toBeNull();
  });

  it('input null/undefined -> null, không throw', () => {
    expect(mapPageViewDTO(null)).toBeNull();
    expect(mapPageViewDTO(undefined)).toBeNull();
  });

  it('loại block không có __component', () => {
    const result = mapPageViewDTO({
      slug: 'x',
      dynamicZone: [{ id: 1 }, { __component: 'block.hero', id: 2 }],
    });
    expect(result?.dynamicZone).toHaveLength(1);
  });

  it('map đệ quy block con lồng nhau', () => {
    const result = mapPageViewDTO({
      slug: 'x',
      dynamicZone: [{ __component: 'block.wrapper', blocks: [{ __component: 'block.child' }] }],
    });
    expect(result?.dynamicZone?.[0]?.blocks?.[0]?.__component).toBe('block.child');
  });
});

describe('mapPageViewListDTO', () => {
  it('map mảng page, loại entry không hợp lệ', () => {
    const result = mapPageViewListDTO([{ slug: 'a' }, null, { slug: 'b' }]);
    expect(result).toHaveLength(2);
  });

  it('input không phải mảng -> trả mảng rỗng', () => {
    expect(mapPageViewListDTO(null)).toEqual([]);
    expect(mapPageViewListDTO('not-an-array')).toEqual([]);
  });
});
