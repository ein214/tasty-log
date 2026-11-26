import { describe, expect, it } from 'vitest';
import { buildTastingLogPayload, type ReviewFormState } from './review-payload';

const base: ReviewFormState = {
  categoryCode: 'milk',
  name: '  메이지 우유 ',
  brand: ' ',
  rating: 4.5,
  reviewText: '',
  tastedAtLocal: '',
  purchaseCountryCode: '',
  purchasePlace: '',
  priceAmount: '',
  currencyCode: '',
  detailed: false,
  attributes: { nuttiness: 5 },
};

describe('buildTastingLogPayload', () => {
  it('Quick Review: 빈 선택 항목과 세부 평가는 보내지 않는다', () => {
    expect(buildTastingLogPayload(base, 'req-1')).toEqual({
      clientRequestId: 'req-1',
      categoryCode: 'milk',
      product: { name: '메이지 우유', brand: undefined },
      rating: 4.5,
      reviewText: undefined,
      tastedAt: undefined,
      purchaseCountryCode: undefined,
      purchasePlace: undefined,
    });
  });

  it('Detailed Review: 세부 평가·가격·시각을 담는다', () => {
    const payload = buildTastingLogPayload(
      {
        ...base,
        detailed: true,
        tastedAtLocal: '2026-11-24T15:30',
        priceAmount: '238',
        currencyCode: 'JPY',
        purchaseCountryCode: 'JP',
      },
      'req-2',
    );
    expect(payload).toMatchObject({
      attributes: [{ code: 'nuttiness', value: 5 }],
      priceAmount: 238,
      currencyCode: 'JPY',
      purchaseCountryCode: 'JP',
      tastedAt: new Date('2026-11-24T15:30').toISOString(),
    });
  });
});
