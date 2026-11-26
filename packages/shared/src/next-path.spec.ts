import { describe, expect, it } from 'vitest';
import { sanitizeNextPath } from './next-path.js';

describe('sanitizeNextPath', () => {
  it.each([
    '/',
    '/reviews/new',
    '/my/settings/delete',
    '/rankings?country=JP#top',
  ])('내부 경로 %s 는 그대로 허용', (path) => {
    expect(sanitizeNextPath(path)).toBe(path);
  });

  it.each([
    undefined,
    null,
    42,
    ['/a'],
    '',
    'reviews',
    'https://evil.com',
    '//evil.com',
    '///evil.com',
    '/\\evil.com',
    '/a\\b',
    '/\t/evil.com',
    '/\n/evil.com',
    'javascript:alert(1)',
    `/${'a'.repeat(512)}`,
  ])('외부·비정상 값 %j 는 / 로 대체', (value) => {
    expect(sanitizeNextPath(value)).toBe('/');
  });
});
