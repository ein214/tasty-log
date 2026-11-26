import request from 'supertest';
import type TestAgent from 'supertest/lib/agent.js';
import type { DataSource } from 'typeorm';
import type { KakaoProfile } from '../src/modules/auth/kakao/kakao.client.js';
import { createTestApp, TEST_WEB_ORIGIN, type TestApp } from './helpers/app.js';
import { createTestDataSource, resetUserData } from './helpers/database.js';

const KAKAO_USER: KakaoProfile = { id: '1234567890', nickname: '우유평론가' };

function setCookies(res: request.Response): string[] {
  const header = res.headers['set-cookie'] as unknown;
  if (Array.isArray(header)) return header as string[];
  return typeof header === 'string' ? [header] : [];
}

function findCookie(res: request.Response, name: string): string | undefined {
  return setCookies(res).find((cookie) => cookie.startsWith(`${name}=`));
}

function cookieValue(cookie: string | undefined): string {
  return cookie?.split(';')[0]?.split('=')[1] ?? '';
}

describe('Auth (e2e)', () => {
  let ctx: TestApp;
  let db: DataSource;

  const server = () => ctx.app.getHttpServer();

  /** 로그인 시작 → (가짜) 카카오 → 콜백까지 진행한다 */
  async function login(
    profile = KAKAO_USER,
    options: { next?: string; reauth?: boolean; agent?: TestAgent } = {},
  ) {
    const agent = options.agent ?? request.agent(server());
    const start = await agent
      .get('/api/v1/auth/kakao')
      .query({
        ...(options.next !== undefined ? { next: options.next } : {}),
        ...(options.reauth ? { reauth: 'true' } : {}),
      })
      .expect(302);
    const state = new URL(start.headers.location as string).searchParams.get(
      'state',
    );
    const callback = await agent
      .get('/api/v1/auth/kakao/callback')
      .query({ code: ctx.kakao.issueCode(profile), state })
      .expect(302);
    return { agent, start, callback, state };
  }

  async function count(table: string): Promise<number> {
    const rows = await db.query<{ n: string }[]>(
      `SELECT count(*)::text AS n FROM ${table}`,
    );
    return Number(rows[0]?.n);
  }

  beforeAll(async () => {
    db = await createTestDataSource();
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
    await db.destroy();
  });

  beforeEach(async () => {
    await resetUserData(db);
  });

  describe('GET /auth/kakao', () => {
    it('state 쿠키를 심고 카카오 인가 페이지로 보낸다', async () => {
      const res = await request(server()).get('/api/v1/auth/kakao').expect(302);
      const location = new URL(res.headers.location as string);
      const state = location.searchParams.get('state');
      expect(state).toMatch(/^[A-Za-z0-9_-]{32}$/);
      expect(location.searchParams.get('prompt')).toBeNull();

      const cookie = findCookie(res, 'tl_oauth_state');
      expect(cookie).toContain(`tl_oauth_state=${state}.`);
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Lax/i);
      expect(cookie).toMatch(/Path=\/api\/v1\/auth\/kakao/);
      expect(cookie).toMatch(/Max-Age=600/);
    });

    it('reauth=true면 카카오 재로그인을 요청한다', async () => {
      const res = await request(server())
        .get('/api/v1/auth/kakao?reauth=true')
        .expect(302);
      expect(
        new URL(res.headers.location as string).searchParams.get('prompt'),
      ).toBe('login');
    });
  });

  describe('GET /auth/kakao/callback', () => {
    it('첫 로그인은 가입시키고 세션을 발급해 next로 보낸다', async () => {
      const { callback, agent } = await login(KAKAO_USER, {
        next: '/reviews/new',
      });

      expect(callback.headers.location).toBe(`${TEST_WEB_ORIGIN}/reviews/new`);
      const sessionCookie = findCookie(callback, 'tl_session');
      expect(sessionCookie).toMatch(/HttpOnly/i);
      expect(sessionCookie).toMatch(/SameSite=Lax/i);
      expect(sessionCookie).toMatch(/Path=\//);
      expect(sessionCookie).not.toMatch(/Secure/i); // 운영에서만 Secure
      // state 쿠키는 1회용으로 지운다
      expect(findCookie(callback, 'tl_oauth_state')).toMatch(
        /tl_oauth_state=;/,
      );

      const [identity] = await db.query<
        { user_id: string; provider_user_id: string; nickname: string }[]
      >(
        `SELECT ai.user_id, ai.provider_user_id, u.nickname
         FROM auth_identities ai JOIN users u ON u.id = ai.user_id`,
      );
      expect(identity).toMatchObject({
        provider_user_id: KAKAO_USER.id,
        nickname: KAKAO_USER.nickname,
      });

      // DB에는 토큰 원문이 아닌 해시만 있다
      const token = cookieValue(sessionCookie);
      const sessions = await db.query<{ token_hash: string }[]>(
        'SELECT token_hash FROM sessions',
      );
      expect(sessions).toHaveLength(1);
      expect(sessions[0]?.token_hash).toMatch(/^[0-9a-f]{64}$/);
      expect(sessions[0]?.token_hash).not.toBe(token);

      const me = await agent.get('/api/v1/auth/me').expect(200);
      expect(me.body).toEqual({
        user: {
          id: identity?.user_id,
          nickname: KAKAO_USER.nickname,
          createdAt: expect.any(String),
        },
      });
    });

    it('닉네임 동의가 없으면 기본 닉네임으로 가입한다', async () => {
      const { agent } = await login({ id: '777', nickname: null });
      const me = await agent.get('/api/v1/auth/me').expect(200);
      expect(me.body.user.nickname).toBe('미식가');
    });

    it('다시 로그인하면 같은 사용자이고 이전 세션은 폐기된다', async () => {
      const first = await login();
      const firstMe = await first.agent.get('/api/v1/auth/me').expect(200);
      const oldCookie = findCookie(first.callback, 'tl_session')!;

      await login(KAKAO_USER, { agent: first.agent });
      const secondMe = await first.agent.get('/api/v1/auth/me').expect(200);

      expect(secondMe.body.user.id).toBe(firstMe.body.user.id);
      expect(await count('users')).toBe(1);
      expect(await count('sessions')).toBe(1);
      await request(server())
        .get('/api/v1/auth/me')
        .set('Cookie', oldCookie.split(';')[0]!)
        .expect(401);
    });

    it('다른 기기 로그인은 세션을 따로 갖는다', async () => {
      await login();
      await login();
      expect(await count('users')).toBe(1);
      expect(await count('sessions')).toBe(2);
    });

    it.each(['https://evil.com', '//evil.com', '/\\evil.com'])(
      '외부 next(%s)는 웹 홈으로 바꾼다',
      async (next) => {
        const { callback } = await login(KAKAO_USER, { next });
        expect(callback.headers.location).toBe(`${TEST_WEB_ORIGIN}/`);
      },
    );

    it('state가 다르면 거부하고 아무것도 만들지 않는다', async () => {
      const agent = request.agent(server());
      await agent.get('/api/v1/auth/kakao?next=/rankings').expect(302);
      const res = await agent
        .get('/api/v1/auth/kakao/callback')
        .query({ code: ctx.kakao.issueCode(KAKAO_USER), state: 'x'.repeat(32) })
        .expect(302);

      expect(res.headers.location).toBe(
        `${TEST_WEB_ORIGIN}/login?error=kakao_failed&next=%2Frankings`,
      );
      expect(findCookie(res, 'tl_session')).toBeUndefined();
      expect(await count('users')).toBe(0);
    });

    it('state 쿠키 없이 들어온 콜백은 거부한다 (로그인 CSRF)', async () => {
      const res = await request(server())
        .get('/api/v1/auth/kakao/callback')
        .query({ code: ctx.kakao.issueCode(KAKAO_USER), state: 'a'.repeat(32) })
        .expect(302);
      expect(res.headers.location).toBe(
        `${TEST_WEB_ORIGIN}/login?error=kakao_failed`,
      );
      expect(await count('users')).toBe(0);
    });

    it('같은 state로 콜백을 두 번 쓸 수 없다', async () => {
      const { agent, state } = await login();
      const replay = await agent
        .get('/api/v1/auth/kakao/callback')
        .query({ code: ctx.kakao.issueCode(KAKAO_USER), state })
        .expect(302);
      expect(replay.headers.location).toContain('error=kakao_failed');
    });

    it('사용자가 카카오 동의를 취소하면 로그인 화면으로 보낸다', async () => {
      const agent = request.agent(server());
      const start = await agent.get('/api/v1/auth/kakao').expect(302);
      const state = new URL(start.headers.location as string).searchParams.get(
        'state',
      );
      const res = await agent
        .get('/api/v1/auth/kakao/callback')
        .query({ error: 'access_denied', state })
        .expect(302);
      expect(res.headers.location).toBe(
        `${TEST_WEB_ORIGIN}/login?error=kakao_failed`,
      );
    });

    it('카카오 토큰 교환이 실패하면 로그인 화면으로 보낸다', async () => {
      const agent = request.agent(server());
      const start = await agent.get('/api/v1/auth/kakao').expect(302);
      const state = new URL(start.headers.location as string).searchParams.get(
        'state',
      );
      const res = await agent
        .get('/api/v1/auth/kakao/callback')
        .query({ code: 'unknown-code', state })
        .expect(302);
      expect(res.headers.location).toContain('error=kakao_failed');
      expect(await count('users')).toBe(0);
    });
  });

  describe('세션', () => {
    it('쿠키가 없거나 위조·만료되면 401', async () => {
      const unauthenticated = await request(server())
        .get('/api/v1/auth/me')
        .expect(401);
      expect(unauthenticated.body.error.code).toBe('UNAUTHENTICATED');

      await request(server())
        .get('/api/v1/auth/me')
        .set('Cookie', `tl_session=${'a'.repeat(43)}`)
        .expect(401);

      const { agent } = await login();
      await db.query(
        "UPDATE sessions SET expires_at = now() - interval '1 second'",
      );
      await agent.get('/api/v1/auth/me').expect(401);
    });

    it('오래 쓰지 않은 세션은 사용 시 30일로 연장된다', async () => {
      const { agent } = await login();
      await db.query(
        "UPDATE sessions SET last_used_at = now() - interval '2 hours', expires_at = now() + interval '1 day'",
      );
      const res = await agent.get('/api/v1/auth/me').expect(200);
      expect(findCookie(res, 'tl_session')).toMatch(/Max-Age=259\d{4}/);

      const [row] = await db.query<{ days: string }[]>(
        'SELECT extract(day FROM expires_at - now())::text AS days FROM sessions',
      );
      expect(Number(row?.days)).toBeGreaterThanOrEqual(29);
    });

    it('최근에 쓴 세션은 매 요청마다 갱신하지 않는다', async () => {
      const { agent } = await login();
      const res = await agent.get('/api/v1/auth/me').expect(200);
      expect(findCookie(res, 'tl_session')).toBeUndefined();
    });
  });

  describe('POST /auth/logout', () => {
    it('세션을 폐기하고 쿠키를 지운다', async () => {
      const { agent } = await login();
      const res = await agent
        .post('/api/v1/auth/logout')
        .set('Origin', TEST_WEB_ORIGIN)
        .expect(204);
      expect(findCookie(res, 'tl_session')).toMatch(/tl_session=;/);
      expect(await count('sessions')).toBe(0);
      await agent.get('/api/v1/auth/me').expect(401);
    });

    it('다른 출처의 요청은 403이고 세션은 그대로다 (CSRF)', async () => {
      const { agent } = await login();
      const res = await agent
        .post('/api/v1/auth/logout')
        .set('Origin', 'https://evil.com')
        .expect(403);
      expect(res.body.error.code).toBe('FORBIDDEN_ORIGIN');
      await agent.get('/api/v1/auth/me').expect(200);
    });

    it('로그인하지 않았으면 401', async () => {
      await request(server()).post('/api/v1/auth/logout').expect(401);
    });
  });

  describe('DELETE /auth/me', () => {
    it('최근 로그인했으면 모든 데이터를 지우고 카카오 연결을 끊는다', async () => {
      const { agent } = await login();
      const other = await login({ id: '999', nickname: '다른 사용자' });

      const res = await agent.delete('/api/v1/auth/me').expect(204);
      expect(findCookie(res, 'tl_session')).toMatch(/tl_session=;/);
      expect(ctx.kakao.unlinked).toEqual([KAKAO_USER.id]);

      expect(await count('users')).toBe(1);
      expect(await count('auth_identities')).toBe(1);
      expect(await count('sessions')).toBe(1);
      await agent.get('/api/v1/auth/me').expect(401);
      await other.agent.get('/api/v1/auth/me').expect(200);

      // 같은 카카오 계정으로 다시 오면 새 사용자로 가입된다
      const again = await login();
      await again.agent.get('/api/v1/auth/me').expect(200);
      expect(await count('users')).toBe(2);
    });

    it('카카오 로그인 후 10분이 지났으면 REAUTH_REQUIRED, 재인증 후 탈퇴된다', async () => {
      const { agent } = await login();
      await db.query(
        "UPDATE sessions SET authenticated_at = now() - interval '11 minutes'",
      );

      const res = await agent.delete('/api/v1/auth/me').expect(401);
      expect(res.body.error.code).toBe('REAUTH_REQUIRED');
      expect(await count('users')).toBe(1);

      const reauth = await login(KAKAO_USER, {
        agent,
        reauth: true,
        next: '/my/settings/delete',
      });
      expect(ctx.kakao.authorizeCalls.at(-1)?.reauth).toBe(true);
      expect(reauth.callback.headers.location).toBe(
        `${TEST_WEB_ORIGIN}/my/settings/delete`,
      );
      await agent.delete('/api/v1/auth/me').expect(204);
      expect(await count('users')).toBe(0);
    });

    it('카카오 연결 끊기가 실패해도 탈퇴는 완료된다', async () => {
      const { agent } = await login();
      ctx.kakao.unlinkError = new Error('kakao down');
      try {
        await agent.delete('/api/v1/auth/me').expect(204);
      } finally {
        ctx.kakao.unlinkError = null;
      }
      expect(await count('users')).toBe(0);
    });
  });
});

describe('Auth 설정·제한 (e2e)', () => {
  it('카카오 키가 없으면 로그인 화면에 안내 오류를 띄운다', async () => {
    const { app } = await createTestApp({
      realKakao: true,
      env: { KAKAO_REST_API_KEY: undefined },
    });
    try {
      const res = await request(app.getHttpServer())
        .get('/api/v1/auth/kakao?next=/rankings')
        .expect(302);
      expect(res.headers.location).toBe(
        `${TEST_WEB_ORIGIN}/login?error=kakao_unavailable&next=%2Frankings`,
      );
      expect(findCookie(res, 'tl_oauth_state')).toBeUndefined();
    } finally {
      await app.close();
    }
  });

  it('로그인 시작은 IP당 분당 한도를 넘으면 429', async () => {
    const { app } = await createTestApp({
      env: { AUTH_RATE_LIMIT_PER_MINUTE: 3 },
    });
    try {
      for (let i = 0; i < 3; i += 1) {
        await request(app.getHttpServer())
          .get('/api/v1/auth/kakao')
          .expect(302);
      }
      const res = await request(app.getHttpServer())
        .get('/api/v1/auth/kakao')
        .expect(429);
      expect(res.body.error.code).toBe('RATE_LIMITED');
      // 일반 API는 영향받지 않는다
      await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    } finally {
      await app.close();
    }
  });
});
