import { isValidRating, TASTED_AT_MIN } from '@tasty-log/shared';
import { ValidateBy, type ValidationOptions } from 'class-validator';

/** 총점: 0.5~5.0, 0.5 단위 (FR-003) */
export function IsRating(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isRating',
      validator: { validate: (value) => isValidRating(value) },
    },
    options,
  );
}

/**
 * 문자 수 검사. PostgreSQL char_length·varchar(n)처럼 코드 포인트로 센다.
 * class-validator의 Length는 이모지 변형 문자(U+FE0F)를 빼고 세서 DB보다 짧게 판단한다.
 */
export function CharLength(
  min: number,
  max: number,
  options?: ValidationOptions,
): PropertyDecorator {
  return ValidateBy(
    {
      name: 'charLength',
      validator: {
        validate: (value) => {
          if (typeof value !== 'string') return false;
          const length = Array.from(value).length;
          return length >= min && length <= max;
        },
      },
    },
    options,
  );
}

const ISO_WITH_ZONE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/**
 * 시간대가 명시된 ISO 8601 시각 (서버 시간대로 해석되는 모호한 값 거부, R-12).
 * TASTED_AT_MIN 이후만 허용한다. 미래 허용 범위는 요청 시각 기준이라 서비스에서 검사한다.
 */
export function IsZonedDateTime(
  options?: ValidationOptions,
): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isZonedDateTime',
      validator: {
        validate: (value) => {
          if (typeof value !== 'string' || !ISO_WITH_ZONE.test(value))
            return false;
          const time = Date.parse(value);
          return Number.isFinite(time) && time >= Date.parse(TASTED_AT_MIN);
        },
      },
    },
    options,
  );
}
