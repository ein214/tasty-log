/** 평가 작성 폼 상태 → POST /tasting-logs 요청 본문 (docs/03-api.md §2.6) */
export interface ReviewFormState {
  categoryCode: string;
  name: string;
  brand: string;
  rating: number | null;
  reviewText: string;
  /** datetime-local 값 (로컬 시각) */
  tastedAtLocal: string;
  purchaseCountryCode: string;
  purchasePlace: string;
  priceAmount: string;
  currencyCode: string;
  detailed: boolean;
  attributes: Record<string, number>;
}

const optional = (value: string) => value.trim() || undefined;

export function buildTastingLogPayload(
  state: ReviewFormState,
  clientRequestId: string,
) {
  return {
    clientRequestId,
    categoryCode: state.categoryCode,
    product: { name: state.name.trim(), brand: optional(state.brand) },
    rating: state.rating,
    reviewText: optional(state.reviewText),
    // 로컬 시각을 시간대가 있는 UTC ISO로 (D-22)
    tastedAt: state.tastedAtLocal
      ? new Date(state.tastedAtLocal).toISOString()
      : undefined,
    purchaseCountryCode: optional(state.purchaseCountryCode),
    purchasePlace: optional(state.purchasePlace),
    ...(state.priceAmount.trim() === ''
      ? {}
      : {
          priceAmount: Number(state.priceAmount),
          currencyCode: optional(state.currencyCode),
        }),
    // Quick Review면 세부 평가를 보내지 않는다
    ...(state.detailed
      ? {
          attributes: Object.entries(state.attributes).map(([code, value]) => ({
            code,
            value,
          })),
        }
      : {}),
  };
}
