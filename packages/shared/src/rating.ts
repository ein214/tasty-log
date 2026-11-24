import { RATING_MAX, RATING_MIN, RATING_STEP } from './constants.js';

/**
 * 총점이 0.5~5.0 범위의 0.5 단위 값인지 확인한다.
 * 0.5 단위 값은 2배 했을 때 정수가 되므로 부동소수점 오차 없이 판정할 수 있다.
 */
export function isValidRating(value: unknown): value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  if (value < RATING_MIN || value > RATING_MAX) return false;
  return Number.isInteger(value / RATING_STEP);
}
