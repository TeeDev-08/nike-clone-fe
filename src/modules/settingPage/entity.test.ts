import { describe, expect, it } from 'vitest';

import { mapSettingPageDTO } from './entity';

describe('mapSettingPageDTO', () => {
  it('input không phải object → {}', () => {
    expect(mapSettingPageDTO(undefined)).toEqual({});
    expect(mapSettingPageDTO([1, 2])).toEqual({});
  });

  it('map đúng field, ép kiểu sai thành undefined', () => {
    const result = mapSettingPageDTO({ zalo: 'z123', phone: 456 });
    expect(result.zalo).toBe('z123');
    expect(result.phone).toBeUndefined(); // 456 không phải string
  });

  it('info không phải object → info rỗng (mọi field undefined)', () => {
    const result = mapSettingPageDTO({ info: 'not-an-object' });
    expect(result.info).toEqual({ address: undefined, email: undefined, phoneNumber: undefined });
  });

  it('info hợp lệ → map đúng field bên trong', () => {
    const result = mapSettingPageDTO({ info: { address: 'HCM', email: 'a@b.com' } });
    expect(result.info).toEqual({ address: 'HCM', email: 'a@b.com', phoneNumber: undefined });
  });
});
