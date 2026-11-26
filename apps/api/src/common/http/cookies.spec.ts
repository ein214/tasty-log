import { describe, expect, it } from 'vitest';
import { parseCookies } from './cookies.js';

describe('parseCookies', () => {
  it('헤더가 없으면 빈 객체', () => {
    expect(parseCookies(undefined)).toEqual({});
    expect(parseCookies('')).toEqual({});
  });

  it('여러 쿠키를 파싱하고 공백·따옴표·인코딩을 처리한다', () => {
    expect(parseCookies('a=1; b="two"; c=%ED%95%9C')).toEqual({
      a: '1',
      b: 'two',
      c: '한',
    });
  });

  it('같은 이름은 첫 값을 쓴다', () => {
    expect(parseCookies('a=1; a=2')).toEqual({ a: '1' });
  });

  it('이름 없는 조각과 잘못된 인코딩을 견딘다', () => {
    expect(parseCookies('=x; novalue; d=%E0%A4%A')).toEqual({ d: '%E0%A4%A' });
  });
});
