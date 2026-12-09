import { describe, expect, it, vi } from 'vitest';

vi.mock('@modules/views/viewsPresenter', () => ({
  default: {
    getAllPageSlugs: vi.fn(async () => [
      { slug: 'trang-chu', locale: 'vi' },
      { slug: 'san-pham', locale: 'vi' },
      { slug: 'trang-chu', locale: 'en' },
      { slug: 'products', locale: 'en' },
    ]),
  },
}));

import { resolveRevalidationPaths } from './revalidatePresenter';

describe('resolveRevalidationPaths', () => {
  it('model không nằm trong map trả về mảng rỗng', async () => {
    const paths = await resolveRevalidationPaths({ event: 'entry.update', model: 'api::unknown.unknown' });
    expect(paths).toEqual([]);
  });

  it('page thường trả đúng 1 path', async () => {
    const paths = await resolveRevalidationPaths({
      event: 'entry.update',
      model: 'api::page.page',
      entry: { slug: 'san-pham', locale: 'vi' },
    });
    expect(paths).toEqual(['/vi/san-pham']);
  });

  it('page trùng HOME_PAGE trả về cả 2 route tĩnh (slug rỗng + slug thật)', async () => {
    const paths = await resolveRevalidationPaths({
      event: 'entry.publish',
      model: 'api::page.page',
      entry: { slug: 'trang-chu', locale: 'vi' },
    });
    expect(paths.sort()).toEqual(['/vi', '/vi/trang-chu']);
  });

  it('shared content-type (header) có locale → chỉ revalidate đúng locale đó', async () => {
    const paths = await resolveRevalidationPaths({
      event: 'entry.update',
      model: 'api::header.header',
      entry: { locale: 'vi' },
    });
    expect(paths.sort()).toEqual(['/vi', '/vi/san-pham', '/vi/trang-chu'].sort());
  });

  it('shared content-type không có locale trong payload → revalidate tất cả locale', async () => {
    const paths = await resolveRevalidationPaths({
      event: 'entry.update',
      model: 'api::footer.footer',
    });
    expect(paths.sort()).toEqual(
      ['/vi', '/vi/san-pham', '/vi/trang-chu', '/en', '/en/products', '/en/trang-chu'].sort(),
    );
  });

  it('media (không có locale, không biết dùng ở trang nào) → revalidate tất cả locale', async () => {
    const paths = await resolveRevalidationPaths({
      event: 'media.update',
      uid: 'plugin::upload.file',
    });
    expect(paths.sort()).toEqual(
      ['/vi', '/vi/san-pham', '/vi/trang-chu', '/en', '/en/products', '/en/trang-chu'].sort(),
    );
  });
});
