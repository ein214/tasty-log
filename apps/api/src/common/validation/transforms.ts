import { Transform } from 'class-transformer';

/** 문자열이면 앞뒤 공백 제거. 다른 타입은 그대로 두어 타입 검증에서 걸리게 한다 */
export const Trim = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/**
 * 선택 문자열: 앞뒤 공백 제거, 비면 null(= 미입력·지우기).
 * undefined는 그대로 둔다(PATCH의 "변경 없음"). 문자열이 아니면 그대로 두어 타입 검증에서 걸리게 한다.
 */
export const TrimToNull = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  });

/** 국가·통화 코드: TrimToNull + 대문자 */
export const UpperCodeOrNull = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim().toUpperCase();
    return trimmed === '' ? null : trimmed;
  });

/** 쿼리 문자열 'true'/'false' → boolean */
export const QueryBoolean = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return value;
  });
