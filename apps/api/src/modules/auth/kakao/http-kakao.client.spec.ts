import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppException } from '../../../common/errors/app.exception.js';
import { HttpKakaoClient, KakaoApiError } from './http-kakao.client.js';

const env = {
  KAKAO_REST_API_KEY: 'rest-key',
  KAKAO_CLIENT_SECRET: 'client-secret',
  KAKAO_ADMIN_KEY: 'admin-key',
  KAKAO_REDIRECT_URI: 'http://localhost:3000/api/v1/auth/kakao/callback',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('HttpKakaoClient', () => {
  const fetchMock = vi.fn<typeof fetch>();

  /** index번째 fetch 호출의 요청 내용 */
  function captured(index: number) {
    const call = fetchMock.mock.calls[index];
    if (!call) throw new Error(`fetch 호출 ${index} 없음`);
    const [url, init = {}] = call;
    return {
      url,
      method: init.method ?? 'GET',
      headers: new Headers(init.headers),
      body:
        init.body instanceof URLSearchParams
          ? Object.fromEntries(init.body)
          : null,
    };
  }

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('buildAuthorizeUrl', () => {
    it('인가 URL에 client_id·redirect_uri·state를 넣는다', () => {
      const url = new URL(
        new HttpKakaoClient(env).buildAuthorizeUrl({
          state: 'abc',
          reauth: false,
        }),
      );
      expect(url.origin + url.pathname).toBe(
        'https://kauth.kakao.com/oauth/authorize',
      );
      expect(Object.fromEntries(url.searchParams)).toEqual({
        client_id: 'rest-key',
        redirect_uri: env.KAKAO_REDIRECT_URI,
        response_type: 'code',
        state: 'abc',
      });
    });

    it('재인증이면 prompt=login', () => {
      const url = new URL(
        new HttpKakaoClient(env).buildAuthorizeUrl({
          state: 's',
          reauth: true,
        }),
      );
      expect(url.searchParams.get('prompt')).toBe('login');
    });

    it('REST API 키가 없으면 KAKAO_NOT_CONFIGURED', () => {
      const client = new HttpKakaoClient({
        ...env,
        KAKAO_REST_API_KEY: undefined,
      });
      expect(() =>
        client.buildAuthorizeUrl({ state: 's', reauth: false }),
      ).toThrow(AppException);
    });
  });

  describe('fetchProfile', () => {
    it('코드를 토큰으로 바꾸고 회원번호·닉네임을 돌려준다', async () => {
      fetchMock
        .mockResolvedValueOnce(json({ access_token: 'access' }))
        .mockResolvedValueOnce(
          json({
            id: 1234567890,
            kakao_account: { profile: { nickname: '우유평론가' } },
          }),
        );

      await expect(
        new HttpKakaoClient(env).fetchProfile('the-code'),
      ).resolves.toEqual({ id: '1234567890', nickname: '우유평론가' });

      const tokenRequest = captured(0);
      expect(tokenRequest.url).toBe('https://kauth.kakao.com/oauth/token');
      expect(tokenRequest.method).toBe('POST');
      expect(tokenRequest.body).toEqual({
        grant_type: 'authorization_code',
        client_id: 'rest-key',
        client_secret: 'client-secret',
        redirect_uri: env.KAKAO_REDIRECT_URI,
        code: 'the-code',
      });

      const meRequest = captured(1);
      expect(meRequest.url).toBe('https://kapi.kakao.com/v2/user/me');
      expect(meRequest.headers.get('Authorization')).toBe('Bearer access');
    });

    it('닉네임 동의가 없으면 null', async () => {
      fetchMock
        .mockResolvedValueOnce(json({ access_token: 'access' }))
        .mockResolvedValueOnce(json({ id: 1 }));
      await expect(new HttpKakaoClient(env).fetchProfile('c')).resolves.toEqual(
        { id: '1', nickname: null },
      );
    });

    it('토큰 요청 실패는 KakaoApiError', async () => {
      fetchMock.mockResolvedValueOnce(json({ error: 'invalid_grant' }, 400));
      await expect(
        new HttpKakaoClient(env).fetchProfile('c'),
      ).rejects.toBeInstanceOf(KakaoApiError);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('사용자 정보 형식이 틀리면 KakaoApiError', async () => {
      fetchMock
        .mockResolvedValueOnce(json({ access_token: 'access' }))
        .mockResolvedValueOnce(json({ id: 'not-a-number' }));
      await expect(
        new HttpKakaoClient(env).fetchProfile('c'),
      ).rejects.toBeInstanceOf(KakaoApiError);
    });
  });

  describe('unlink', () => {
    it('Admin 키로 회원번호 기준 연결을 끊는다', async () => {
      fetchMock.mockResolvedValueOnce(json({ id: 42 }));
      await new HttpKakaoClient(env).unlink('42');

      const unlinkRequest = captured(0);
      expect(unlinkRequest.url).toBe('https://kapi.kakao.com/v1/user/unlink');
      expect(unlinkRequest.method).toBe('POST');
      expect(unlinkRequest.headers.get('Authorization')).toBe(
        'KakaoAK admin-key',
      );
      expect(unlinkRequest.body).toEqual({
        target_id_type: 'user_id',
        target_id: '42',
      });
    });

    it('Admin 키가 없거나 응답이 실패면 KakaoApiError', async () => {
      await expect(
        new HttpKakaoClient({ ...env, KAKAO_ADMIN_KEY: undefined }).unlink('1'),
      ).rejects.toBeInstanceOf(KakaoApiError);
      fetchMock.mockResolvedValueOnce(json({}, 401));
      await expect(new HttpKakaoClient(env).unlink('1')).rejects.toBeInstanceOf(
        KakaoApiError,
      );
    });
  });
});
