import { describe, expect, it } from 'vitest';
import {
  generateSessionToken,
  hashSessionToken,
  isWellFormedSessionToken,
} from './session-token.js';

describe('session token', () => {
  it('매번 다른 43자 base64url 토큰을 만든다', () => {
    const tokens = new Set(
      Array.from({ length: 100 }, () => generateSessionToken()),
    );
    expect(tokens.size).toBe(100);
    for (const token of tokens)
      expect(isWellFormedSessionToken(token)).toBe(true);
  });

  it('해시는 결정적이고 64자 hex이며 원문을 포함하지 않는다', () => {
    const token = generateSessionToken();
    const hash = hashSessionToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashSessionToken(token)).toBe(hash);
    expect(hash).not.toContain(token);
  });

  it.each([undefined, '', 'short', `${'a'.repeat(42)}!`, 'a'.repeat(44)])(
    '형식이 틀린 값 %j 는 거부',
    (value) => {
      expect(isWellFormedSessionToken(value)).toBe(false);
    },
  );
});
