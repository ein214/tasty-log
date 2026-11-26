import { describe, expect, it } from 'vitest';
import { isCurrencyCode } from './currencies.js';

describe('isCurrencyCode', () => {
  it.each(['KRW', 'JPY', 'USD', 'EUR', 'CNY', 'TWD', 'THB'])(
    '%s 허용',
    (code) => {
      expect(isCurrencyCode(code)).toBe(true);
    },
  );

  it.each(['krw', 'XYZ', 'WON', 'KR', '', null, 410])('%j 거부', (code) => {
    expect(isCurrencyCode(code)).toBe(false);
  });
});
