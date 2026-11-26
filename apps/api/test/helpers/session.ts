import type { DataSource } from 'typeorm';
import {
  generateSessionToken,
  hashSessionToken,
} from '../../src/modules/auth/session-token.js';

/**
 * 카카오 흐름 없이 로그인된 사용자를 만든다 (인증 자체는 auth.e2e-spec.ts에서 검증).
 * 반환한 cookie를 요청에 그대로 붙인다.
 */
export async function createUserWithSession(
  db: DataSource,
  nickname = '테스터',
): Promise<{ userId: string; cookie: string }> {
  const [user] = await db.query<{ id: string }[]>(
    'INSERT INTO users (nickname) VALUES ($1) RETURNING id',
    [nickname],
  );
  const token = generateSessionToken();
  await db.query(
    `INSERT INTO sessions (user_id, token_hash, authenticated_at, expires_at, last_used_at)
     VALUES ($1, $2, now(), now() + interval '30 days', now())`,
    [user!.id, hashSessionToken(token)],
  );
  return { userId: user!.id, cookie: `tl_session=${token}` };
}
