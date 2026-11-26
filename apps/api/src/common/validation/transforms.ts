import { Transform } from 'class-transformer';

/** 문자열이면 앞뒤 공백 제거. 다른 타입은 그대로 두어 타입 검증에서 걸리게 한다 */
export const Trim = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/** 앞뒤 공백 제거 후 비어 있으면 undefined (선택 입력의 "미입력") */
export const TrimToUndefined = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  });

/** 국가·통화 코드: 앞뒤 공백 제거 + 대문자. 비어 있으면 undefined */
export const UpperCode = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim().toUpperCase();
    return trimmed === '' ? undefined : trimmed;
  });

/** 쿼리 문자열 'true'/'false' → boolean */
export const QueryBoolean = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return value;
  });
