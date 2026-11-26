import { randomBytes, timingSafeEqual } from 'node:crypto';
import { sanitizeNextPath } from '@tasty-log/shared';

/**
 * OAuth state 쿠키 값: `<state>.<base64url(next)>`.
 * state는 CSRF 방지용 랜덤 값, next는 로그인 후 이동할 내부 경로다.
 * 쿠키는 httpOnly이고 next는 꺼낼 때 다시 검증하므로 서명하지 않는다.
 */
export interface OAuthState {
  state: string;
  next: string;
}

export function createOAuthState(next: unknown): OAuthState {
  return {
    state: randomBytes(24).toString('base64url'),
    next: sanitizeNextPath(next),
  };
}

export function serializeOAuthState({ state, next }: OAuthState): string {
  return `${state}.${Buffer.from(next, 'utf8').toString('base64url')}`;
}

export function parseOAuthState(value: unknown): OAuthState | null {
  if (typeof value !== 'string') return null;
  const match = /^([A-Za-z0-9_-]{32})\.([A-Za-z0-9_-]*)$/.exec(value);
  if (!match) return null;
  const [, state, encodedNext] = match;
  return {
    state: state!,
    next: sanitizeNextPath(
      Buffer.from(encodedNext!, 'base64url').toString('utf8'),
    ),
  };
}

/** 쿠키의 state와 카카오가 돌려준 state를 상수 시간으로 비교한다 */
export function stateMatches(expected: string, received: unknown): boolean {
  if (typeof received !== 'string') return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}
