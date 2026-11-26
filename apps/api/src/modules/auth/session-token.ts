import { createHash, randomBytes } from 'node:crypto';

/** 쿠키에 담을 세션 토큰 원문 (32바이트 랜덤, base64url) */
export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

/** DB에는 토큰의 SHA-256 해시(hex 64자)만 저장한다 (D-03) */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** 형식이 맞지 않는 쿠키 값은 DB 조회 전에 거른다 */
export function isWellFormedSessionToken(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
}
