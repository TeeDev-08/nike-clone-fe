import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildLine, logger } from './logger';

describe('buildLine', () => {
  it('renders [time] [LEVEL] [scope] → message', () => {
    const line = buildLine('error', 'strapiHttp', 'Request failed');
    expect(line).toMatch(/^\[\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\] \[ERROR\] \[strapiHttp\]/);
    expect(line).toContain('→ Request failed');
  });

  it('pulls method/path/status into dedicated columns', () => {
    const line = buildLine('error', 'strapiHttp', 'Request failed', {
      method: 'get',
      path: '/api/pages',
      status: 500,
    });
    expect(line).toContain('GET /api/pages 500 → Request failed');
  });

  it('omits method/path/status columns entirely when not provided (không phải log nào cũng là HTTP)', () => {
    const line = buildLine('debug', 'render', 'unknown block', { blockKey: 'block.hero' });
    expect(line).not.toMatch(/\bGET\b|\bPOST\b/);
    expect(line).toContain('→ unknown block');
    expect(line).toContain('(blockKey=block.hero)');
  });

  it('drops trailing parens entirely when no field còn lại sau khi trừ method/path/status', () => {
    const line = buildLine('info', 'strapiHttp', 'Success', {
      method: 'get',
      path: '/api/pages',
      status: 200,
    });
    expect(line).not.toContain('(');
  });

  it('redacts sensitive-looking meta keys, never prints raw value', () => {
    const line = buildLine('error', 'auth', 'failed', { token: 'abc123', password: 'xyz' });
    expect(line).toContain('token=[redacted]');
    expect(line).toContain('password=[redacted]');
    expect(line).not.toContain('abc123');
    expect(line).not.toContain('xyz');
  });

  it('omits meta field có giá trị undefined thay vì in chữ "undefined"', () => {
    const line = buildLine('error', 'x', 'y', { locale: 'vi', status: undefined });
    expect(line).not.toContain('undefined');
    expect(line).toContain('locale=vi');
  });

  it('pads [scope] tới cùng độ rộng — vị trí "→" giống nhau dù tên scope khác độ dài', () => {
    const short = buildLine('info', 'a', 'x');
    const long = buildLine('info', 'getLayoutsByLocale', 'x');
    expect(short.indexOf('→')).toBe(long.indexOf('→'));
  });

  it('không cắt chữ khi tên scope dài hơn độ rộng đệm', () => {
    const longName = 'a'.repeat(40);
    const line = buildLine('info', longName, 'x');
    expect(line).toContain(`[${longName}]`);
  });
});

describe('logger output (không lọc theo level)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('error đi qua console.error', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    logger.error('strapiHttp', 'failed');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('warn đi qua console.warn', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    logger.warn('x', 'y');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('info và debug đều hiện, đi qua console.log', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    logger.info('x', 'y');
    logger.debug('render', 'unknown block');
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
