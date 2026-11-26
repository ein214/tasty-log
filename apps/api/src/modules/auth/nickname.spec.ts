import { NICKNAME_MAX_LENGTH } from '@tasty-log/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_NICKNAME } from './auth.constants.js';
import { initialNickname } from './nickname.js';

describe('initialNickname', () => {
  it('앞뒤 공백을 제거한다', () => {
    expect(initialNickname('  우유평론가 ')).toBe('우유평론가');
  });

  it.each([null, '', '   '])('비어 있으면(%j) 기본 닉네임', (value) => {
    expect(initialNickname(value)).toBe(DEFAULT_NICKNAME);
  });

  it('최대 길이로 자르고 서로게이트 쌍을 깨지 않는다', () => {
    const result = initialNickname('🥛'.repeat(40));
    expect(Array.from(result)).toHaveLength(NICKNAME_MAX_LENGTH);
    expect(result).toBe('🥛'.repeat(NICKNAME_MAX_LENGTH));
  });
});
