import { describe, expect, it } from 'vitest';
import {
  createOAuthState,
  parseOAuthState,
  serializeOAuthState,
  stateMatches,
} from './oauth-state.js';

describe('OAuth state', () => {
  it('직렬화 후 복원된다', () => {
    const original = createOAuthState('/reviews/new?x=1');
    expect(parseOAuthState(serializeOAuthState(original))).toEqual(original);
  });

  it('매번 다른 state를 만든다', () => {
    expect(createOAuthState('/').state).not.toBe(createOAuthState('/').state);
  });

  it('생성 시 외부 next는 / 로 바꾼다', () => {
    expect(createOAuthState('//evil.com').next).toBe('/');
    expect(createOAuthState(undefined).next).toBe('/');
  });

  it('복원 시에도 next를 다시 검증한다', () => {
    const forged = `${'a'.repeat(32)}.${Buffer.from('//evil.com').toString('base64url')}`;
    expect(parseOAuthState(forged)).toEqual({
      state: 'a'.repeat(32),
      next: '/',
    });
  });

  it.each([
    undefined,
    '',
    'nodot',
    `${'a'.repeat(31)}.x`,
    `${'a'.repeat(32)}.@@`,
  ])('형식이 틀린 쿠키 %j 는 null', (value) => {
    expect(parseOAuthState(value)).toBeNull();
  });

  it('state 비교', () => {
    expect(stateMatches('abc', 'abc')).toBe(true);
    expect(stateMatches('abc', 'abd')).toBe(false);
    expect(stateMatches('abc', 'ab')).toBe(false);
    expect(stateMatches('abc', undefined)).toBe(false);
    expect(stateMatches('abc', ['abc'])).toBe(false);
  });
});
