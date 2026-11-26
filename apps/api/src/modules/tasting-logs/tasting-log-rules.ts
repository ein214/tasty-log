import {
  isCurrencyCode,
  TASTED_AT_FUTURE_TOLERANCE_MS,
} from '@tasty-log/shared';
import type { ErrorDetail } from '../../common/errors/error-response.js';

/** 입력 시점에만 판단할 수 있는 규칙 (DTO 형식 검증 이후). 위반 항목을 모두 돌려준다. */

export interface PriceFields {
  priceAmount: number | null;
  currencyCode: string | null;
}

/** 가격과 통화는 함께 있거나 함께 없어야 한다 (DB CHECK와 같은 규칙) */
export function checkPrice(fields: PriceFields): ErrorDetail[] {
  const details: ErrorDetail[] = [];
  if (fields.currencyCode !== null && !isCurrencyCode(fields.currencyCode)) {
    details.push({
      field: 'currencyCode',
      message: '통화 코드가 올바르지 않아요.',
    });
  }
  if (fields.priceAmount !== null && fields.currencyCode === null) {
    details.push({
      field: 'currencyCode',
      message: '가격을 입력하면 통화도 선택해주세요.',
    });
  }
  if (fields.priceAmount === null && fields.currencyCode !== null) {
    details.push({
      field: 'priceAmount',
      message: '통화를 선택하면 가격도 입력해주세요.',
    });
  }
  return details;
}

/** 기기 시계 오차 범위를 넘는 미래 시각은 거부한다 */
export function checkTastedAt(tastedAt: Date, now: Date): ErrorDetail[] {
  return tastedAt.getTime() > now.getTime() + TASTED_AT_FUTURE_TOLERANCE_MS
    ? [{ field: 'tastedAt', message: '미래 시각은 입력할 수 없어요.' }]
    : [];
}

export interface AttributeDefinitionLike {
  id: string;
  code: string;
  minValue: number;
  maxValue: number;
}

/**
 * 세부 평가 검증 (FR-003): 해당 카테고리의 활성 항목만, 범위 내 정수, 항목 중복 불가.
 * 통과하면 저장할 (정의 ID, 값) 목록을, 실패하면 필드별 오류를 돌려준다.
 */
export function checkAttributes(
  inputs: { code: string; value: number }[],
  definitions: AttributeDefinitionLike[],
):
  | { ok: true; values: { definitionId: string; value: number }[] }
  | { ok: false; details: ErrorDetail[] } {
  const byCode = new Map(
    definitions.map((definition) => [definition.code, definition]),
  );
  const seen = new Set<string>();
  const details: ErrorDetail[] = [];
  const values: { definitionId: string; value: number }[] = [];

  inputs.forEach((input, index) => {
    const definition = byCode.get(input.code);
    if (!definition) {
      details.push({
        field: `attributes.${index}.code`,
        message: '이 카테고리에서 평가할 수 없는 항목이에요.',
      });
      return;
    }
    if (seen.has(input.code)) {
      details.push({
        field: `attributes.${index}.code`,
        message: '같은 항목을 두 번 평가했어요.',
      });
      return;
    }
    seen.add(input.code);
    if (
      !Number.isInteger(input.value) ||
      input.value < definition.minValue ||
      input.value > definition.maxValue
    ) {
      details.push({
        field: `attributes.${index}.value`,
        message: `${definition.minValue}~${definition.maxValue} 사이 정수로 입력해주세요.`,
      });
      return;
    }
    values.push({ definitionId: definition.id, value: input.value });
  });

  return details.length ? { ok: false, details } : { ok: true, values };
}
