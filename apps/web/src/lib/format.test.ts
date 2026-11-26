import { describe, expect, it } from 'vitest';
import {
  COUNTRY_OPTIONS,
  countryFlag,
  countryName,
  formatPrice,
  localDateTimeValue,
} from './format';

describe('format', () => {
  it('국가 이름·국기', () => {
    expect(countryName('JP')).toBe('일본');
    expect(countryName('KR')).toBe('대한민국');
    expect(countryFlag('JP')).toBe('🇯🇵');
  });

  it('국가 목록은 249개, 한국어 이름순', () => {
    expect(COUNTRY_OPTIONS).toHaveLength(249);
    const names = COUNTRY_OPTIONS.map((o) => o.name);
    expect([...names].sort((a, b) => a.localeCompare(b, 'ko'))).toEqual(names);
  });

  it('가격은 소수 없이 통화 형식', () => {
    expect(formatPrice(1280, 'KRW')).toBe('₩1,280');
    expect(formatPrice(238, 'JPY')).toBe('JP¥238');
    expect(formatPrice(3, 'USD')).toBe('US$3');
  });

  it('datetime-local 값', () => {
    expect(localDateTimeValue(new Date(2026, 10, 5, 9, 7))).toBe(
      '2026-11-05T09:07',
    );
  });
});
