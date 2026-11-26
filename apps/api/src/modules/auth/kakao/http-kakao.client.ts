import { HttpStatus } from '@nestjs/common';
import { z } from 'zod';
import { AppException } from '../../../common/errors/app.exception.js';
import type { Env } from '../../../config/env.js';
import type {
  KakaoAuthorizeOptions,
  KakaoClient,
  KakaoProfile,
} from './kakao.client.js';

const AUTHORIZE_URL = 'https://kauth.kakao.com/oauth/authorize';
const TOKEN_URL = 'https://kauth.kakao.com/oauth/token';
const USER_ME_URL = 'https://kapi.kakao.com/v2/user/me';
const UNLINK_URL = 'https://kapi.kakao.com/v1/user/unlink';
const TIMEOUT_MS = 5_000;
const FORM_CONTENT_TYPE = 'application/x-www-form-urlencoded;charset=utf-8';

const tokenResponseSchema = z.object({ access_token: z.string().min(1) });

const userMeSchema = z.object({
  id: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]),
  kakao_account: z
    .object({
      profile: z.object({ nickname: z.string().optional() }).optional(),
    })
    .optional(),
  properties: z.object({ nickname: z.string().optional() }).optional(),
});

/** 실패 원인 식별용. 응답 본문·토큰은 메시지에 담지 않는다 */
export class KakaoApiError extends Error {
  constructor(step: 'token' | 'user_me' | 'unlink', status: number | string) {
    super(`카카오 API 실패: ${step} (${status})`);
    this.name = 'KakaoApiError';
  }
}

type KakaoEnv = Pick<
  Env,
  | 'KAKAO_REST_API_KEY'
  | 'KAKAO_CLIENT_SECRET'
  | 'KAKAO_ADMIN_KEY'
  | 'KAKAO_REDIRECT_URI'
>;

export class HttpKakaoClient implements KakaoClient {
  constructor(private readonly env: KakaoEnv) {}

  buildAuthorizeUrl({ state, reauth }: KakaoAuthorizeOptions): string {
    const url = new URL(AUTHORIZE_URL);
    url.searchParams.set('client_id', this.requireRestApiKey());
    url.searchParams.set('redirect_uri', this.env.KAKAO_REDIRECT_URI);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('state', state);
    if (reauth) url.searchParams.set('prompt', 'login');
    return url.toString();
  }

  async fetchProfile(code: string): Promise<KakaoProfile> {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: this.requireRestApiKey(),
      redirect_uri: this.env.KAKAO_REDIRECT_URI,
      code,
    });
    if (this.env.KAKAO_CLIENT_SECRET) {
      body.set('client_secret', this.env.KAKAO_CLIENT_SECRET);
    }

    const tokenResponse = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': FORM_CONTENT_TYPE },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!tokenResponse.ok)
      throw new KakaoApiError('token', tokenResponse.status);
    const token = tokenResponseSchema.safeParse(await tokenResponse.json());
    if (!token.success) throw new KakaoApiError('token', 'invalid_body');

    const meResponse = await fetch(USER_ME_URL, {
      headers: {
        Authorization: `Bearer ${token.data.access_token}`,
        'Content-Type': FORM_CONTENT_TYPE,
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!meResponse.ok) throw new KakaoApiError('user_me', meResponse.status);
    const me = userMeSchema.safeParse(await meResponse.json());
    if (!me.success) throw new KakaoApiError('user_me', 'invalid_body');

    const nickname =
      me.data.kakao_account?.profile?.nickname ??
      me.data.properties?.nickname ??
      null;
    return { id: String(me.data.id), nickname };
  }

  async unlink(kakaoUserId: string): Promise<void> {
    if (!this.env.KAKAO_ADMIN_KEY) {
      throw new KakaoApiError('unlink', 'admin_key_missing');
    }
    const response = await fetch(UNLINK_URL, {
      method: 'POST',
      headers: {
        Authorization: `KakaoAK ${this.env.KAKAO_ADMIN_KEY}`,
        'Content-Type': FORM_CONTENT_TYPE,
      },
      body: new URLSearchParams({
        target_id_type: 'user_id',
        target_id: kakaoUserId,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new KakaoApiError('unlink', response.status);
  }

  private requireRestApiKey(): string {
    if (!this.env.KAKAO_REST_API_KEY) {
      throw new AppException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'KAKAO_NOT_CONFIGURED',
        '카카오 로그인이 아직 설정되지 않았어요.',
      );
    }
    return this.env.KAKAO_REST_API_KEY;
  }
}
