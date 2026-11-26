import { HttpStatus } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { AppException } from '../errors/app.exception.js';
import type { ErrorDetail } from '../errors/error-response.js';

/**
 * DTO에 메시지를 지정하지 않아 class-validator 영문 기본 문구가 나온 경우의 대체 문구.
 * 사용자에게 영문 메시지가 노출되지 않게 한다.
 */
const DEFAULT_MESSAGES: Record<string, string> = {
  whitelistValidation: '허용되지 않은 항목이에요.',
  isDefined: '필수 항목이에요.',
  isString: '문자열이어야 해요.',
  isInt: '정수여야 해요.',
  isUuid: '올바른 ID 형식이 아니에요.',
  isBoolean: 'true 또는 false여야 해요.',
};

/** 한 필드에 여러 제약이 실패하면 존재·타입 오류를 먼저 보여준다 (예: 숫자 제품명 → "입력해주세요") */
const PRIORITY = [
  'whitelistValidation',
  'isDefined',
  'isString',
  'isInt',
  'isNumber',
  'isBoolean',
  'isUuid',
];

const HANGUL = /[\uAC00-\uD7A3]/;

function toKoreanMessage(key: string, message: string): string {
  if (HANGUL.test(message)) return message;
  return DEFAULT_MESSAGES[key] ?? '입력값이 올바르지 않아요.';
}

function rank(key: string): number {
  const index = PRIORITY.indexOf(key);
  return index === -1 ? PRIORITY.length : index;
}

/** 중첩 DTO 오류까지 `a.b.c` 경로로 펼쳐 필드별 첫 메시지만 남긴다 */
export function flattenValidationErrors(
  errors: ValidationError[],
  parentPath = '',
): ErrorDetail[] {
  const details: ErrorDetail[] = [];
  for (const error of errors) {
    const field = parentPath
      ? `${parentPath}.${error.property}`
      : error.property;
    const constraints = Object.entries(error.constraints ?? {}).sort(
      ([a], [b]) => rank(a) - rank(b),
    );
    const first = constraints[0];
    if (first) {
      const [key, message] = first;
      details.push({ field, message: toKoreanMessage(key, message) });
    }
    if (error.children?.length) {
      details.push(...flattenValidationErrors(error.children, field));
    }
  }
  return details;
}

export function validationExceptionFactory(
  errors: ValidationError[],
): AppException {
  return new AppException(
    HttpStatus.BAD_REQUEST,
    'VALIDATION_FAILED',
    '입력값을 확인해주세요.',
    flattenValidationErrors(errors),
  );
}
