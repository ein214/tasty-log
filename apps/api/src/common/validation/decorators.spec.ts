import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CharLength, IsRating, IsZonedDateTime } from './decorators.js';

class Sample {
  @IsRating()
  rating: unknown;

  @IsZonedDateTime()
  at: unknown;
}

function errors(rating: unknown, at: unknown): string[] {
  const sample = Object.assign(new Sample(), { rating, at });
  return validateSync(sample).map((error) => error.property);
}

describe('IsRating', () => {
  it.each([0.5, 1, 3.5, 5])('%s 허용', (rating) => {
    expect(errors(rating, '2026-11-24T06:30:00Z')).toEqual([]);
  });

  it.each([0, 0.3, 5.5, '4.5', null, Number.NaN])('%j 거부', (rating) => {
    expect(errors(rating, '2026-11-24T06:30:00Z')).toEqual(['rating']);
  });
});

describe('IsZonedDateTime', () => {
  it.each([
    '2026-11-24T06:30:00.000Z',
    '2026-11-24T15:30+09:00',
    '2026-11-24T06:30:00Z',
  ])('%s 허용', (at) => {
    expect(errors(4, at)).toEqual([]);
  });

  it.each([
    '2026-11-24T06:30:00', // 시간대 없음
    '2026-11-24',
    '2026-13-01T00:00:00Z',
    '1999-12-31T23:59:59Z',
    1764000000000,
    null,
  ])('%j 거부', (at) => {
    expect(errors(4, at)).toEqual(['at']);
  });
});

class Text {
  @CharLength(1, 4)
  value: unknown;
}

describe('CharLength', () => {
  const ok = (value: unknown) =>
    validateSync(Object.assign(new Text(), { value })).length === 0;

  it('PostgreSQL처럼 코드 포인트로 센다 (❤️ = 2자, 🥛 = 1자)', () => {
    expect(ok('❤️❤️')).toBe(true); // 4
    expect(ok('❤️❤️❤️')).toBe(false); // 6
    expect(ok('🥛🥛🥛🥛')).toBe(true); // 4
    expect(ok('한글한글')).toBe(true);
  });

  it.each(['', 'abcde', 42, null])(
    '범위 밖이거나 문자열이 아니면(%j) 거부',
    (value) => {
      expect(ok(value)).toBe(false);
    },
  );
});
