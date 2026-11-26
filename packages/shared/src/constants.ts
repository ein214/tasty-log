/** 총점(rating) 규칙 — PRD FR-003 */
export const RATING_MIN = 0.5;
export const RATING_MAX = 5;
export const RATING_STEP = 0.5;

/** 입력 길이 제한 */
export const PRODUCT_NAME_MAX_LENGTH = 100;
export const PRODUCT_BRAND_MAX_LENGTH = 50;
/** 검색어 최대 길이 */
export const SEARCH_QUERY_MAX_LENGTH = 100;
export const REVIEW_TEXT_MAX_LENGTH = 1000;
export const PURCHASE_PLACE_MAX_LENGTH = 100;
export const NICKNAME_MAX_LENGTH = 30;

/** 목록 페이지네이션 */
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

/** 세부 평가 항목 최대 개수 (요청 크기 제한용) */
export const MAX_ATTRIBUTES_PER_LOG = 20;
/** 가격 상한 (integer 컬럼 범위 안, 소수 없음: D-17) */
export const PRICE_AMOUNT_MAX = 1_000_000_000;
/** 기기 시계 오차를 감안해 미래 시각을 허용하는 범위 */
export const TASTED_AT_FUTURE_TOLERANCE_MS = 10 * 60 * 1000;
/** 이보다 이른 시각은 입력 오류로 본다 */
export const TASTED_AT_MIN = '2000-01-01T00:00:00.000Z';

/** 사진 (docs/03-api.md §2.7) */
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const MAX_PHOTOS_PER_LOG = 5;

/** 세션 쿠키 (D-03). 웹 proxy가 브라우저 쿠키 만료를 API와 같게 연장한다 */
export const SESSION_COOKIE_NAME = 'tl_session';
export const SESSION_TTL_DAYS = 30;
