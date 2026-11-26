import { describe, expect, it } from 'vitest';
import { normalizeBrand, normalizeProductText } from './normalize.js';

describe('normalizeProductText', () => {
  it.each([
    ['메이지 오이시이 우유', '메이지 오이시이 우유'],
    ['  메이지   오이시이\t우유  ', '메이지 오이시이 우유'],
    ['MEIJI Milk', 'meiji milk'],
    ['Ｍｅｉｊｉ', 'meiji'], // 전각 영문
    ['메이지　우유', '메이지 우유'], // 전각 공백
    ['ﾒｲｼﾞ', 'メイジ'], // 반각 가나 → 전각
    ['１０００ml', '1000ml'],
  ])('%j → %j', (input, expected) => {
    expect(normalizeProductText(input)).toBe(expected);
  });

  it('조합형 한글(NFD)과 완성형(NFC)을 같게 본다', () => {
    const nfd = '우유'.normalize('NFD');
    expect(nfd).not.toBe('우유');
    expect(normalizeProductText(nfd)).toBe('우유');
  });

  it('공백만 있으면 빈 문자열', () => {
    expect(normalizeProductText(' 　 ')).toBe('');
  });
});

describe('normalizeBrand', () => {
  it.each([null, undefined, ''])('없으면(%j) 빈 문자열', (value) => {
    expect(normalizeBrand(value)).toBe('');
  });

  it('있으면 제품명과 같은 규칙', () => {
    expect(normalizeBrand(' Ｍｅｉｊｉ ')).toBe('meiji');
  });
});
