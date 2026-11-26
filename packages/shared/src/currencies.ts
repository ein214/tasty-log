let currencySet: ReadonlySet<string> | undefined;

/**
 * ISO 4217 통화 코드 검증. 목록은 런타임 ICU(Intl.supportedValuesOf)에서 가져온다.
 * 서버·브라우저 ICU 버전에 따라 드물게 차이가 날 수 있지만 주요 통화는 모두 포함된다.
 */
export function isCurrencyCode(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[A-Z]{3}$/.test(value)) return false;
  currencySet ??= new Set(Intl.supportedValuesOf('currency'));
  return currencySet.has(value);
}
