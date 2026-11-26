import { describe, expect, it } from 'vitest';
import { COUNTRY_CODES, isCountryCode } from './countries.js';

describe('COUNTRY_CODES', () => {
  it('ISO 3166-1 공식 할당 249개, 정렬·중복 없음', () => {
    expect(COUNTRY_CODES).toHaveLength(249);
    expect(new Set(COUNTRY_CODES).size).toBe(249);
    expect([...COUNTRY_CODES].sort()).toEqual([...COUNTRY_CODES]);
  });

  it('모든 코드가 ICU에 이름이 있는 실제 지역이다', () => {
    const names = new Intl.DisplayNames(['en'], {
      type: 'region',
      fallback: 'none',
    });
    const unknown = COUNTRY_CODES.filter((code) => !names.of(code));
    expect(unknown).toEqual([]);
  });
});

describe('isCountryCode', () => {
  it.each(['KR', 'JP', 'US'])('%s 허용', (code) => {
    expect(isCountryCode(code)).toBe(true);
  });

  it.each(['kr', 'XX', 'EU', 'KOR', '', null, 82])('%j 거부', (code) => {
    expect(isCountryCode(code)).toBe(false);
  });
});
