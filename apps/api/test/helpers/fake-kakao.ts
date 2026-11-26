import { randomUUID } from 'node:crypto';
import type {
  KakaoAuthorizeOptions,
  KakaoClient,
  KakaoProfile,
} from '../../src/modules/auth/kakao/kakao.client.js';

/** 카카오 API 대신 쓰는 가짜. 인가 코드별로 돌려줄 프로필을 등록해 둔다. */
export class FakeKakaoClient implements KakaoClient {
  readonly authorizeCalls: KakaoAuthorizeOptions[] = [];
  readonly unlinked: string[] = [];
  unlinkError: Error | null = null;
  private readonly profilesByCode = new Map<string, KakaoProfile>();

  /** 이 프로필로 로그인되는 1회용 인가 코드를 발급한다 */
  issueCode(profile: KakaoProfile): string {
    const code = `code-${randomUUID()}`;
    this.profilesByCode.set(code, profile);
    return code;
  }

  buildAuthorizeUrl(options: KakaoAuthorizeOptions): string {
    this.authorizeCalls.push(options);
    const url = new URL('https://kauth.kakao.test/oauth/authorize');
    url.searchParams.set('state', options.state);
    if (options.reauth) url.searchParams.set('prompt', 'login');
    return url.toString();
  }

  fetchProfile(code: string): Promise<KakaoProfile> {
    const profile = this.profilesByCode.get(code);
    this.profilesByCode.delete(code);
    return profile
      ? Promise.resolve(profile)
      : Promise.reject(new Error('KOE320 invalid code'));
  }

  unlink(kakaoUserId: string): Promise<void> {
    if (this.unlinkError) return Promise.reject(this.unlinkError);
    this.unlinked.push(kakaoUserId);
    return Promise.resolve();
  }
}
