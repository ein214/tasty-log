import type { ValidationError } from 'class-validator';
import { describe, expect, it } from 'vitest';
import {
  flattenValidationErrors,
  validationExceptionFactory,
} from './validation-exception.js';

const error = (
  property: string,
  constraints?: Record<string, string>,
  children: ValidationError[] = [],
): ValidationError => ({ property, constraints, children });

describe('flattenValidationErrors', () => {
  it('필드별 첫 메시지, 중첩 경로, 기본 한국어 문구', () => {
    expect(
      flattenValidationErrors([
        error('name', { isLength: '제품명은 100자 이하', isString: 'x' }),
        error('extra', {
          whitelistValidation: 'property extra should not exist',
        }),
        error('product', undefined, [
          error('brand', { isString: 'brand must be a string' }),
        ]),
      ]),
    ).toEqual([
      { field: 'name', message: '문자열이어야 해요.' },
      { field: 'extra', message: '허용되지 않은 항목이에요.' },
      { field: 'product.brand', message: '문자열이어야 해요.' },
    ]);
  });

  it('같은 필드면 타입 오류를 길이 오류보다 먼저 보여준다', () => {
    expect(
      flattenValidationErrors([
        error('name', { isLength: '길이', isString: '문자열' }),
        error('size', { max: '최대', isInt: '정수' }),
      ]),
    ).toEqual([
      { field: 'name', message: '문자열' },
      { field: 'size', message: '정수' },
    ]);
  });

  it('영문 기본 문구는 한국어로 바꾸고, 한국어 지정 문구는 그대로 둔다', () => {
    expect(
      flattenValidationErrors([
        error('a', { isString: '제품명을 입력해주세요.' }),
        error('b', { matches: 'b must match /x/ regular expression' }),
      ]),
    ).toEqual([
      { field: 'a', message: '제품명을 입력해주세요.' },
      { field: 'b', message: '입력값이 올바르지 않아요.' },
    ]);
  });

  it('VALIDATION_FAILED 400 예외를 만든다', () => {
    const exception = validationExceptionFactory([
      error('q', { isLength: '길어요' }),
    ]);
    expect(exception.getStatus()).toBe(400);
    expect(exception.getResponse()).toEqual({
      code: 'VALIDATION_FAILED',
      message: '입력값을 확인해주세요.',
      details: [{ field: 'q', message: '길어요' }],
    });
  });
});
