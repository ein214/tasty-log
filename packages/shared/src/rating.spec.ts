import { describe, expect, it } from 'vitest';
import { isValidRating } from './rating.js';

describe('isValidRating', () => {
  it.each([0.5, 1, 2.5, 4.5, 5])('%s 는 유효하다', (value) => {
    expect(isValidRating(value)).toBe(true);
  });

  it.each([0, 0.25, 1.3, 5.5, -1, 4.49])(
    '%s 는 범위·단위를 벗어나 무효하다',
    (value) => {
      expect(isValidRating(value)).toBe(false);
    },
  );

  it.each([Number.NaN, Number.POSITIVE_INFINITY, '4.5', null, undefined])(
    '숫자가 아닌 값(%s)은 무효하다',
    (value) => {
      expect(isValidRating(value)).toBe(false);
    },
  );
});
