import { describe, expect, it } from 'vitest';
import { numericToNumber } from './transformers.js';

describe('numericToNumber', () => {
  it('DB 문자열을 숫자로 바꾼다', () => {
    expect(numericToNumber.from('4.5')).toBe(4.5);
    expect(numericToNumber.from('5.0')).toBe(5);
  });

  it('null은 그대로 둔다', () => {
    expect(numericToNumber.from(null)).toBeNull();
  });

  it('저장할 때는 값을 바꾸지 않는다', () => {
    expect(numericToNumber.to(0.5)).toBe(0.5);
  });
});
