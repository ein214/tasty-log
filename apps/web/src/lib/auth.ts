import { sanitizeNextPath } from '@tasty-log/shared';

/** API가 로그인 실패 시 `/login?error=` 로 넘기는 코드 (docs/03-api.md §2.2) */
const LOGIN_ERROR_MESSAGES = {
  kakao_failed: '카카오 로그인에 실패했어요. 다시 시도해주세요.',
  kakao_unavailable:
    '지금은 카카오 로그인을 사용할 수 없어요. 잠시 후 다시 시도해주세요.',
} as const;

export function loginErrorMessage(code: unknown): string | null {
  if (typeof code !== 'string' || !Object.hasOwn(LOGIN_ERROR_MESSAGES, code)) {
    return null;
  }
  return LOGIN_ERROR_MESSAGES[code as keyof typeof LOGIN_ERROR_MESSAGES];
}

/**
 * 카카오 로그인 시작 주소. 서버 리다이렉트가 이어지므로 fetch가 아닌 일반 링크로 이동해야 한다.
 * next는 API와 같은 규칙으로 걸러 내부 경로만 넘긴다.
 */
export function kakaoLoginHref(
  next: unknown,
  options: { reauth?: boolean } = {},
): string {
  const params = new URLSearchParams();
  const safeNext = sanitizeNextPath(next);
  if (safeNext !== '/') params.set('next', safeNext);
  if (options.reauth) params.set('reauth', 'true');
  const query = params.toString();
  return `/api/v1/auth/kakao${query ? `?${query}` : ''}`;
}
