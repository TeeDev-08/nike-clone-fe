import { describe, expect, it } from 'vitest';

import { getBlockKey } from './render-blocks';
import type { BlockDTO } from '@shared/types/be-driven';

describe('getBlockKey', () => {
  it('dùng nguyên blockKey nếu đã có @v', () => {
    const block = { __component: 'block.hero', blockKey: 'block.hero@v2' } as BlockDTO;
    expect(getBlockKey(block)).toBe('block.hero@v2');
  });

  it('không có blockKey, có version -> __component@v{version}', () => {
    const block = { __component: 'block.hero', version: 3 } as BlockDTO;
    expect(getBlockKey(block)).toBe('block.hero@v3');
  });

  it('không có blockKey lẫn version -> mặc định @v1', () => {
    const block = { __component: 'block.hero' } as BlockDTO;
    expect(getBlockKey(block)).toBe('block.hero@v1');
  });

  it('blockKey không có @v thì bị bỏ qua, vẫn tính lại theo __component@v1', () => {
    const block = { __component: 'block.hero', blockKey: 'some-random-key' } as BlockDTO;
    expect(getBlockKey(block)).toBe('block.hero@v1');
  });

  it('__component rỗng/thiếu -> "unknown-block"', () => {
    expect(getBlockKey({} as BlockDTO)).toBe('unknown-block');
    expect(getBlockKey({ __component: '' } as BlockDTO)).toBe('unknown-block');
  });
});
