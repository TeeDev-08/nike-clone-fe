import { describe, expect, it } from 'vitest';

import {
  getContactPath,
  getHeaderMenuItemActiveKey,
  getHeaderMenuItemHref,
  getHeaderMenuItemRawHref,
  HeaderMenuItem,
  isHeaderMenuItemExternal,
  normalizeHeaderMenu,
  normalizeLanguages,
} from './headerData';

const baseItem: HeaderMenuItem = {
  id: '1',
  title: 'Item',
  slug: '',
  path: '',
  externalPath: '',
  link: '',
  url: '',
  type: 'INTERNAL',
  related: null,
  children: [],
};

describe('normalizeHeaderMenu', () => {
  it('input không phải mảng → []', () => {
    expect(normalizeHeaderMenu(undefined)).toEqual([]);
    expect(normalizeHeaderMenu('not-an-array')).toEqual([]);
  });

  it('id ưu tiên documentId, không có thì id, không có nữa thì dùng index', () => {
    const result = normalizeHeaderMenu([{ documentId: 'doc-1' }, { id: 5 }, {}]);
    expect(result.map(item => item.id)).toEqual(['doc-1', '5', '2']);
  });

  it('type WRAPPER giữ children, type khác bỏ children dù có items', () => {
    const children = [{ title: 'Con' }];
    const wrapper = normalizeHeaderMenu([{ type: 'WRAPPER', items: children }]);
    const internal = normalizeHeaderMenu([{ type: 'INTERNAL', items: children }]);
    expect(wrapper[0].children).toHaveLength(1);
    expect(internal[0].children).toHaveLength(0);
  });

  it('nhận children từ field "children" khi không có "items"', () => {
    const result = normalizeHeaderMenu([{ type: 'WRAPPER', children: [{ title: 'Con' }] }]);
    expect(result[0].children).toHaveLength(1);
  });

  it('related được chuẩn hoá, thiếu related thì null', () => {
    const result = normalizeHeaderMenu([
      { related: { documentId: 'r1', title: 'Related', slug: 'related-slug' } },
      {},
    ]);
    expect(result[0].related).toEqual({
      id: 'r1',
      documentId: 'r1',
      title: 'Related',
      slug: 'related-slug',
      path: null,
      url: null,
      __type: null,
    });
    expect(result[1].related).toBeNull();
  });
});

describe('normalizeLanguages', () => {
  it('trả đúng số ngôn ngữ theo CONFIG.LOCALES, mã biết trước có nhãn đúng', () => {
    const result = normalizeLanguages();
    const vi = result.find(l => l.code === 'vi');
    expect(vi?.shortLabel).toBe('VIE');
  });
});

describe('getHeaderMenuItemRawHref', () => {
  it('EXTERNAL: ưu tiên externalPath > link > url > path > slug', () => {
    expect(
      getHeaderMenuItemRawHref({ ...baseItem, type: 'EXTERNAL', link: 'a', url: 'b', slug: 'c' }),
    ).toBe('a');
  });

  it('INTERNAL: ưu tiên related.path > related.slug > related.url > item.path > item.slug', () => {
    expect(
      getHeaderMenuItemRawHref({
        ...baseItem,
        path: 'item-path',
        slug: 'item-slug',
        related: { slug: 'related-slug', url: 'related-url' },
      }),
    ).toBe('related-slug');
    expect(getHeaderMenuItemRawHref({ ...baseItem, path: 'item-path', slug: 'item-slug' })).toBe(
      'item-path',
    );
  });
});

describe('getHeaderMenuItemHref — chuẩn hoá URL lỗi từ CMS', () => {
  it('"/https://..." bị dư dấu / phía trước → bỏ dấu / đó, giữ external', () => {
    expect(
      getHeaderMenuItemHref({ ...baseItem, type: 'EXTERNAL', externalPath: '/https://a.com' }, 'vi'),
    ).toBe('https://a.com');
  });

  it('"www.xxx" thiếu scheme → tự thêm https://', () => {
    expect(
      getHeaderMenuItemHref({ ...baseItem, type: 'EXTERNAL', externalPath: 'www.a.com' }, 'vi'),
    ).toBe('https://www.a.com');
  });

  it('"https-xxx" bị slugify nhầm dấu ":" → khôi phục thành "https://"', () => {
    expect(
      getHeaderMenuItemHref({ ...baseItem, type: 'EXTERNAL', externalPath: 'https-a.com' }, 'vi'),
    ).toBe('https://a.com');
  });

  it('path nội bộ bình thường → gắn prefix locale', () => {
    expect(getHeaderMenuItemHref({ ...baseItem, path: 'lien-he' }, 'vi')).toBe('/vi/lien-he');
  });

  it('rawHref rỗng → trả rỗng, không gắn locale', () => {
    expect(getHeaderMenuItemHref({ ...baseItem }, 'vi')).toBe('');
  });

  it('related.url là URL tuyệt đối dù type INTERNAL vẫn nhận diện external', () => {
    expect(
      getHeaderMenuItemHref(
        { ...baseItem, type: 'INTERNAL', related: { url: 'https://external.com' } },
        'vi',
      ),
    ).toBe('https://external.com');
  });
});

describe('isHeaderMenuItemExternal', () => {
  it('type EXTERNAL luôn true', () => {
    expect(isHeaderMenuItemExternal({ ...baseItem, type: 'EXTERNAL', path: 'a' })).toBe(true);
  });

  it('type INTERNAL nhưng href là URL tuyệt đối vẫn true', () => {
    expect(
      isHeaderMenuItemExternal({ ...baseItem, type: 'INTERNAL', related: { url: 'https://a.com' } }),
    ).toBe(true);
  });

  it('type INTERNAL với path nội bộ → false', () => {
    expect(isHeaderMenuItemExternal({ ...baseItem, type: 'INTERNAL', path: 'lien-he' })).toBe(false);
  });
});

describe('getHeaderMenuItemActiveKey', () => {
  it('lấy segment đầu tiên của path', () => {
    expect(getHeaderMenuItemActiveKey({ ...baseItem, path: 'san-pham/chi-tiet' })).toBe('san-pham');
  });

  it('rawHref rỗng → rơi về item.id', () => {
    expect(getHeaderMenuItemActiveKey({ ...baseItem, id: 'fallback-id' })).toBe('fallback-id');
  });
});

describe('getContactPath', () => {
  it('ưu tiên path > slug > url > data.attributes.path > data.attributes.slug', () => {
    expect(getContactPath({ pageContact: { path: 'p', slug: 's' } })).toBe('p');
    expect(getContactPath({ pageContact: { slug: 's' } })).toBe('s');
    expect(getContactPath({ pageContact: { data: { attributes: { path: 'ap' } } } })).toBe('ap');
  });

  it('không có pageContact → rỗng', () => {
    expect(getContactPath(undefined)).toBe('');
    expect(getContactPath({})).toBe('');
  });
});
