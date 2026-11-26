/** 카카오 로그인으로 확인한 사용자. 회원번호와 선택 동의한 닉네임만 쓴다 (D-03) */
export interface KakaoProfile {
  /** 카카오 회원번호 (숫자를 문자열로) */
  id: string;
  nickname: string | null;
}

export interface KakaoAuthorizeOptions {
  state: string;
  /** true면 카카오 세션이 있어도 다시 로그인하게 한다 (탈퇴 전 재인증, D-04) */
  reauth: boolean;
}

/**
 * 카카오 API 경계. 테스트에서는 가짜 구현으로 바꾼다.
 * 카카오 토큰은 이 경계 밖으로 나가지 않고 저장하지도 않는다.
 */
export interface KakaoClient {
  /** 설정이 없으면 KAKAO_NOT_CONFIGURED 예외 */
  buildAuthorizeUrl(options: KakaoAuthorizeOptions): string;
  /** 인가 코드 → 토큰 → 사용자 정보. 실패 시 예외 */
  fetchProfile(code: string): Promise<KakaoProfile>;
  /** 앱 연결 끊기 (Admin 키 사용). 실패 시 예외 */
  unlink(kakaoUserId: string): Promise<void>;
}

export const KAKAO_CLIENT = Symbol('KAKAO_CLIENT');
