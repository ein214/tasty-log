/**
 * 같은 제품 판정용 정규화 (D-05, docs/02-database.md products).
 * NFKC(전각·반각·호환 문자 통일) → 앞뒤 공백 제거 → 연속 공백 1개로 → 소문자.
 * NFKC를 먼저 해 전각 공백(U+3000)처럼 정규화 후 생기는 공백까지 함께 정리한다.
 * 예) "  Ｍｅｉｊｉ(전각 공백) 오이시이  " → "meiji 오이시이"
 */
export function normalizeProductText(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

/** 브랜드가 없으면 '' — DB 유니크 비교에서 NULL은 서로 다르게 취급되기 때문 */
export function normalizeBrand(brand: string | null | undefined): string {
  return brand ? normalizeProductText(brand) : '';
}
