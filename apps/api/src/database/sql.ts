/** LIKE 패턴 안에서 사용자 입력의 와일드카드(%, _)와 이스케이프 문자를 문자 그대로 다룬다 (ESCAPE '\') */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

/**
 * 제품별 대표 평가(가장 최근의 유효 평가) 선택 순서 — docs/02-database.md 랭킹 쿼리와 같아야 한다.
 * tasted_at이 같으면 나중에 작성한 것, 그래도 같으면 id로 결정적으로 고른다.
 */
export function representativeOrderSql(alias?: string): string {
  const p = alias ? `${alias}.` : '';
  return `${p}tasted_at DESC, ${p}created_at DESC, ${p}id DESC`;
}
