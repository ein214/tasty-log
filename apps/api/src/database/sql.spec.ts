import { describe, expect, it } from 'vitest';
import { escapeLike, representativeOrderSql } from './sql.js';

describe('escapeLike', () => {
  it('와일드카드와 역슬래시를 이스케이프한다', () => {
    expect(escapeLike('100%_우유\\')).toBe('100\\%\\_우유\\\\');
  });

  it('일반 문자열은 그대로', () => {
    expect(escapeLike('메이지 우유')).toBe('메이지 우유');
  });
});

describe('representativeOrderSql', () => {
  it('별칭 유무', () => {
    expect(representativeOrderSql()).toBe(
      'tasted_at DESC, created_at DESC, id DESC',
    );
    expect(representativeOrderSql('tl')).toBe(
      'tl.tasted_at DESC, tl.created_at DESC, tl.id DESC',
    );
  });
});
