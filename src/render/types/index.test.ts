import { describe, expect, it } from 'vitest';

import { buildManifestRegistry, createManifestKey, resolveManifestByBlockKey } from './index';

const Dummy = () => null;

describe('createManifestKey', () => {
  it('mặc định version 1', () => {
    expect(createManifestKey('block.hero')).toBe('block.hero@v1');
  });

  it('dùng đúng version được truyền', () => {
    expect(createManifestKey('block.hero', 2)).toBe('block.hero@v2');
  });
});

describe('buildManifestRegistry + resolveManifestByBlockKey', () => {
  const registry = buildManifestRegistry([
    { name: 'block.about-us', version: 1, loader: Dummy },
    { name: 'block.service', loader: Dummy },
  ]);

  it('resolve đúng key có version tường minh', () => {
    expect(resolveManifestByBlockKey(registry, 'block.about-us@v1')).toBeDefined();
  });

  it('resolve tên component trần (không có @v) -> tự thêm @v1', () => {
    expect(resolveManifestByBlockKey(registry, 'block.service')).toBeDefined();
  });

  it('block key không tồn tại -> undefined (render UnknownBlock)', () => {
    expect(resolveManifestByBlockKey(registry, 'block.does-not-exist')).toBeUndefined();
  });

  it('version không khớp -> fallback về @v1 nếu có', () => {
    expect(resolveManifestByBlockKey(registry, 'block.about-us@v9')).toBeDefined();
  });
});
