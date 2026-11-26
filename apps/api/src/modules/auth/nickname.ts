import { NICKNAME_MAX_LENGTH } from '@tasty-log/shared';
import { DEFAULT_NICKNAME } from './auth.constants.js';

/** 카카오 닉네임을 초기 닉네임으로 정리한다. 비어 있으면 기본값 */
export function initialNickname(kakaoNickname: string | null): string {
  const trimmed = (kakaoNickname ?? '').trim();
  if (!trimmed) return DEFAULT_NICKNAME;
  // 코드 포인트 기준으로 잘라 이모지·한글이 깨지지 않게 한다
  return Array.from(trimmed).slice(0, NICKNAME_MAX_LENGTH).join('').trim();
}
