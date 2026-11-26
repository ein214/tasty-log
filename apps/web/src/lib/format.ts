import { COUNTRY_CODES } from '@tasty-log/shared';

const regionNames = new Intl.DisplayNames(['ko'], {
  type: 'region',
  fallback: 'code',
});

export function countryName(code: string): string {
  return regionNames.of(code) ?? code;
}

/** 국기 이모지 (지역 표시 문자 두 개) */
export function countryFlag(code: string): string {
  return String.fromCodePoint(
    ...[...code].map((c) => 0x1f1a5 + c.charCodeAt(0)),
  );
}

/** 국가 선택 목록: 한국어 이름순 */
export const COUNTRY_OPTIONS = COUNTRY_CODES.map((code) => ({
  code,
  name: countryName(code),
})).sort((a, b) => a.name.localeCompare(b.name, 'ko'));

/** 가격은 소수 없는 정수 (D-17) */
export function formatPrice(amount: number, currency: string): string {
  return new Intl.NumberFormat('ko', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(amount);
}

/** 화면 시간대 기준 날짜·시각 (R-12: 표시만 로컬 변환) */
export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('ko', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

/** datetime-local 입력 기본값: 지금(로컬) "YYYY-MM-DDTHH:mm" */
export function localDateTimeValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
