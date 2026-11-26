import { SESSION_COOKIE_NAME, SESSION_TTL_DAYS } from '@tasty-log/shared';

export const SESSION_COOKIE = SESSION_COOKIE_NAME;
export const OAUTH_STATE_COOKIE = 'tl_oauth_state';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** 세션 만료: 30일 슬라이딩 (docs/02-database.md sessions) */
export const SESSION_TTL_MS = SESSION_TTL_DAYS * DAY_MS;
/** 슬라이딩 연장은 이 간격마다 한 번만 기록해 요청마다 UPDATE하지 않는다 */
export const SESSION_TOUCH_INTERVAL_MS = 60 * MINUTE_MS;
/** 탈퇴 등 민감 작업은 이 시간 안에 카카오 로그인을 거쳐야 한다 (D-04) */
export const REAUTH_WINDOW_MS = 10 * MINUTE_MS;
/** OAuth state 쿠키 수명 */
export const OAUTH_STATE_TTL_MS = 10 * MINUTE_MS;

/** 닉네임 동의가 없을 때의 기본 닉네임 */
export const DEFAULT_NICKNAME = '미식가';
