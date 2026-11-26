import { describe, expect, it } from 'vitest';
import {
  checkAttributes,
  checkPrice,
  checkTastedAt,
} from './tasting-log-rules.js';

const definitions = [
  { id: 'd1', code: 'nuttiness', minValue: 1, maxValue: 5 },
  { id: 'd2', code: 'sweetness', minValue: 1, maxValue: 5 },
];

describe('checkPrice', () => {
  it('둘 다 있거나 둘 다 없으면 통과', () => {
    expect(checkPrice({ priceAmount: 238, currencyCode: 'JPY' })).toEqual([]);
    expect(checkPrice({ priceAmount: 0, currencyCode: 'KRW' })).toEqual([]);
    expect(checkPrice({ priceAmount: null, currencyCode: null })).toEqual([]);
  });

  it('한쪽만 있으면 빠진 쪽을 알려준다', () => {
    expect(checkPrice({ priceAmount: 1000, currencyCode: null })).toEqual([
      {
        field: 'currencyCode',
        message: '가격을 입력하면 통화도 선택해주세요.',
      },
    ]);
    expect(checkPrice({ priceAmount: null, currencyCode: 'KRW' })).toEqual([
      { field: 'priceAmount', message: '통화를 선택하면 가격도 입력해주세요.' },
    ]);
  });

  it('없는 통화 코드는 거부', () => {
    expect(checkPrice({ priceAmount: 1, currencyCode: 'XYZ' })).toEqual([
      { field: 'currencyCode', message: '통화 코드가 올바르지 않아요.' },
    ]);
  });
});

describe('checkTastedAt', () => {
  const now = new Date('2026-11-26T00:00:00Z');

  it('과거와 10분 이내 미래는 허용', () => {
    expect(checkTastedAt(new Date('2026-01-01T00:00:00Z'), now)).toEqual([]);
    expect(checkTastedAt(new Date('2026-11-26T00:10:00Z'), now)).toEqual([]);
  });

  it('그보다 먼 미래는 거부', () => {
    expect(checkTastedAt(new Date('2026-11-26T00:10:01Z'), now)).toHaveLength(
      1,
    );
  });
});

describe('checkAttributes', () => {
  it('없으면 Quick Review로 빈 목록', () => {
    expect(checkAttributes([], definitions)).toEqual({ ok: true, values: [] });
  });

  it('유효한 값은 정의 ID로 바꾼다', () => {
    expect(
      checkAttributes(
        [
          { code: 'nuttiness', value: 5 },
          { code: 'sweetness', value: 1 },
        ],
        definitions,
      ),
    ).toEqual({
      ok: true,
      values: [
        { definitionId: 'd1', value: 5 },
        { definitionId: 'd2', value: 1 },
      ],
    });
  });

  it('모르는 항목·중복·범위 밖을 모두 모아 알려준다', () => {
    const result = checkAttributes(
      [
        { code: 'bitterness', value: 3 },
        { code: 'nuttiness', value: 3 },
        { code: 'nuttiness', value: 4 },
        { code: 'sweetness', value: 6 },
        { code: 'sweetness', value: 0 },
      ],
      definitions,
    );
    expect(result).toEqual({
      ok: false,
      details: [
        {
          field: 'attributes.0.code',
          message: '이 카테고리에서 평가할 수 없는 항목이에요.',
        },
        {
          field: 'attributes.2.code',
          message: '같은 항목을 두 번 평가했어요.',
        },
        {
          field: 'attributes.3.value',
          message: '1~5 사이 정수로 입력해주세요.',
        },
        {
          field: 'attributes.4.code',
          message: '같은 항목을 두 번 평가했어요.',
        },
      ],
    });
  });
});
