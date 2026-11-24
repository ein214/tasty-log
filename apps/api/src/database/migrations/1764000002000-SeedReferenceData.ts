import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 참조 데이터 — docs/02-database.md §2
 * - 카테고리 6종 (Milk만 활성, 나머지는 is_active로 켠다: FR-002)
 * - Milk 세부 평가 항목 4종 (1~5 정수: FR-003)
 * - 초기 업적 7종 (FR-008)
 * 애플리케이션은 id가 아닌 code로 참조한다.
 */
const CATEGORIES = [
  { code: 'milk', name: '우유', icon: '🥛', isActive: true, order: 1 },
  { code: 'coffee', name: '커피', icon: '☕', isActive: false, order: 2 },
  { code: 'bread', name: '빵', icon: '🍞', isActive: false, order: 3 },
  {
    code: 'ice_cream',
    name: '아이스크림',
    icon: '🍨',
    isActive: false,
    order: 4,
  },
  { code: 'snacks', name: '과자', icon: '🍪', isActive: false, order: 5 },
  { code: 'other', name: '기타', icon: '🍽️', isActive: false, order: 6 },
] as const;

const MILK_ATTRIBUTES = [
  { code: 'nuttiness', label: '고소함', order: 1 },
  { code: 'richness', label: '진함', order: 2 },
  { code: 'sweetness', label: '단맛', order: 3 },
  { code: 'aftertaste', label: '뒷맛 만족도', order: 4 },
] as const;

const ACHIEVEMENTS = [
  {
    code: 'first_sip',
    name: '첫 모금',
    description: '첫 평가를 등록했어요.',
    icon: '🥄',
    conditionType: 'TASTING_LOG_COUNT',
    params: {},
    target: 1,
  },
  {
    code: 'milk_rookie',
    name: '밀크 루키',
    description: '우유 제품 3종을 평가했어요.',
    icon: '🥛',
    conditionType: 'DISTINCT_PRODUCTS_IN_CATEGORY',
    params: { categoryCode: 'milk' },
    target: 3,
  },
  {
    code: 'milk_hunter',
    name: '밀크 헌터',
    description: '우유 제품 10종을 평가했어요.',
    icon: '🏹',
    conditionType: 'DISTINCT_PRODUCTS_IN_CATEGORY',
    params: { categoryCode: 'milk' },
    target: 10,
  },
  {
    code: 'world_taster',
    name: '월드 테이스터',
    description: '3개 이상의 나라에서 구매한 제품을 평가했어요.',
    icon: '🌏',
    conditionType: 'DISTINCT_PURCHASE_COUNTRIES',
    params: {},
    target: 3,
  },
  {
    code: 'tasting_researcher',
    name: '테이스팅 연구원',
    description: '정밀 평가를 10개 남겼어요.',
    icon: '🔬',
    conditionType: 'DETAILED_TASTING_LOG_COUNT',
    params: {},
    target: 10,
  },
  {
    code: 'food_columnist',
    name: '미식 칼럼니스트',
    description: '블로그 초안을 3개 만들었어요.',
    icon: '✍️',
    conditionType: 'ARTICLE_DRAFT_COUNT',
    params: {},
    target: 3,
  },
  {
    code: 'food_judge',
    name: '미식 심사위원',
    description: '서로 다른 제품 30종을 평가했어요.',
    icon: '⚖️',
    conditionType: 'DISTINCT_PRODUCTS',
    params: {},
    target: 30,
  },
] as const;

export class SeedReferenceData1764000002000 implements MigrationInterface {
  name = 'SeedReferenceData1764000002000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const c of CATEGORIES) {
      await queryRunner.query(
        'INSERT INTO categories (code, name, icon, is_active, display_order) VALUES ($1, $2, $3, $4, $5)',
        [c.code, c.name, c.icon, c.isActive, c.order],
      );
    }

    for (const a of MILK_ATTRIBUTES) {
      await queryRunner.query(
        `INSERT INTO attribute_definitions (category_id, code, label, min_value, max_value, display_order)
         SELECT id, $1, $2, 1, 5, $3 FROM categories WHERE code = 'milk'`,
        [a.code, a.label, a.order],
      );
    }

    for (const [index, a] of ACHIEVEMENTS.entries()) {
      await queryRunner.query(
        `INSERT INTO achievements
           (code, name, description, icon, condition_type, condition_params, target_value, display_order)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)`,
        [
          a.code,
          a.name,
          a.description,
          a.icon,
          a.conditionType,
          JSON.stringify(a.params),
          a.target,
          index + 1,
        ],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DELETE FROM achievements WHERE code = ANY($1)', [
      ACHIEVEMENTS.map((a) => a.code),
    ]);
    await queryRunner.query(
      `DELETE FROM attribute_definitions
       WHERE category_id = (SELECT id FROM categories WHERE code = 'milk') AND code = ANY($1)`,
      [MILK_ATTRIBUTES.map((a) => a.code)],
    );
    await queryRunner.query('DELETE FROM categories WHERE code = ANY($1)', [
      CATEGORIES.map((c) => c.code),
    ]);
  }
}
