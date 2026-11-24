import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { TastingLog } from '../src/modules/tasting-logs/tasting-log.entity.js';
import { createTestDataSource, resetUserData } from './helpers/database.js';

/**
 * 스키마 무결성 제약 검증 — docs/02-database.md
 * 애플리케이션 검증을 우회한 잘못된 데이터도 DB가 거부하는지 확인한다.
 */
describe('DB 스키마 제약 (e2e)', () => {
  let db: DataSource;
  let milkId: string;

  beforeAll(async () => {
    db = await createTestDataSource();
    const [milk] = await db.query<{ id: string }[]>(
      "SELECT id FROM categories WHERE code = 'milk'",
    );
    milkId = milk!.id;
  });

  beforeEach(async () => {
    await resetUserData(db);
  });

  afterAll(async () => {
    await db.destroy();
  });

  async function createUser(nickname = '평론가'): Promise<string> {
    const [row] = await db.query<{ id: string }[]>(
      'INSERT INTO users (nickname) VALUES ($1) RETURNING id',
      [nickname],
    );
    return row!.id;
  }

  async function createProduct(
    userId: string,
    name = '메이지 우유',
    brand = '',
  ): Promise<string> {
    const [row] = await db.query<{ id: string }[]>(
      `INSERT INTO products (user_id, category_id, name, normalized_name, normalized_brand)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [userId, milkId, name, name.toLowerCase(), brand],
    );
    return row!.id;
  }

  async function createLog(
    userId: string,
    productId: string,
    overrides: Record<string, unknown> = {},
  ): Promise<string> {
    const values = {
      client_request_id: randomUUID(),
      rating: 4.5,
      tasted_at: new Date(),
      price_amount: null,
      currency_code: null,
      ...overrides,
    };
    const [row] = await db.query<{ id: string }[]>(
      `INSERT INTO tasting_logs (user_id, product_id, client_request_id, rating, tasted_at, price_amount, currency_code)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [
        userId,
        productId,
        values.client_request_id,
        values.rating,
        values.tasted_at,
        values.price_amount,
        values.currency_code,
      ],
    );
    return row!.id;
  }

  async function count(table: string): Promise<number> {
    const [row] = await db.query<{ n: string }[]>(
      `SELECT count(*) AS n FROM ${table}`,
    );
    return Number(row!.n);
  }

  describe('참조 데이터', () => {
    it('카테고리 6종 중 우유만 활성이다', async () => {
      const rows = await db.query<{ code: string; is_active: boolean }[]>(
        'SELECT code, is_active FROM categories ORDER BY display_order',
      );
      expect(rows).toEqual([
        { code: 'milk', is_active: true },
        { code: 'coffee', is_active: false },
        { code: 'bread', is_active: false },
        { code: 'ice_cream', is_active: false },
        { code: 'snacks', is_active: false },
        { code: 'other', is_active: false },
      ]);
    });

    it('우유 세부 항목 4종이 1~5 범위로 있다', async () => {
      const rows = await db.query<
        { label: string; min_value: number; max_value: number }[]
      >(
        `SELECT label, min_value, max_value FROM attribute_definitions
         WHERE category_id = $1 ORDER BY display_order`,
        [milkId],
      );
      expect(rows.map((r) => r.label)).toEqual([
        '고소함',
        '진함',
        '단맛',
        '뒷맛 만족도',
      ]);
      expect(rows.every((r) => r.min_value === 1 && r.max_value === 5)).toBe(
        true,
      );
    });

    it('초기 업적 7종이 있다', async () => {
      expect(await count('achievements')).toBe(7);
    });
  });

  describe('users / auth_identities', () => {
    it('사용자 테이블에 이메일·비밀번호 컬럼이 없다', async () => {
      const rows = await db.query<{ column_name: string }[]>(
        `SELECT column_name FROM information_schema.columns WHERE table_name = 'users' ORDER BY ordinal_position`,
      );
      expect(rows.map((r) => r.column_name)).toEqual([
        'id',
        'nickname',
        'created_at',
        'updated_at',
      ]);
    });

    it('같은 카카오 계정은 한 사용자에게만 연결된다', async () => {
      const link = async (userId: string, kakaoId: string) =>
        db.query(
          `INSERT INTO auth_identities (user_id, provider, provider_user_id) VALUES ($1, 'kakao', $2)`,
          [userId, kakaoId],
        );
      const first = await createUser();
      await link(first, '1234567890');
      await expect(link(await createUser(), '1234567890')).rejects.toThrow(
        /uq_auth_identities_provider_user/,
      );
      await expect(link(first, '999')).rejects.toThrow(
        /uq_auth_identities_user_provider/,
      );
    });

    it('지원하지 않는 provider는 거부된다', async () => {
      await expect(
        db.query(
          `INSERT INTO auth_identities (user_id, provider, provider_user_id) VALUES ($1, 'google', 'g1')`,
          [await createUser()],
        ),
      ).rejects.toThrow(/ck_auth_identities_provider/);
    });
  });

  describe('products', () => {
    it('같은 사용자의 같은 정규화 키는 중복 생성되지 않는다', async () => {
      const userId = await createUser();
      await createProduct(userId, '메이지 우유');
      await expect(createProduct(userId, '메이지 우유')).rejects.toThrow(
        /uq_products_identity/,
      );
    });

    it('다른 사용자는 같은 이름의 제품을 각자 가질 수 있다', async () => {
      await createProduct(await createUser(), '메이지 우유');
      await expect(
        createProduct(await createUser(), '메이지 우유'),
      ).resolves.toEqual(expect.any(String));
    });

    it('평가가 남아 있는 제품은 단독으로 삭제할 수 없다', async () => {
      const userId = await createUser();
      const productId = await createProduct(userId);
      await createLog(userId, productId);
      await expect(
        db.query('DELETE FROM products WHERE id = $1', [productId]),
      ).rejects.toThrow(/fk_tasting_logs_product_owner/);
    });
  });

  describe('tasting_logs', () => {
    it.each([0.5, 3, 5])('평점 %s 는 저장된다', async (rating) => {
      const userId = await createUser();
      await expect(
        createLog(userId, await createProduct(userId), { rating }),
      ).resolves.toEqual(expect.any(String));
    });

    it.each([0, 4.3, 5.5])('평점 %s 는 거부된다', async (rating) => {
      const userId = await createUser();
      const productId = await createProduct(userId);
      await expect(createLog(userId, productId, { rating })).rejects.toThrow(
        /ck_tasting_logs_rating/,
      );
    });

    it('다른 사용자의 제품으로는 평가를 만들 수 없다 (복합 FK)', async () => {
      const owner = await createUser();
      const other = await createUser();
      const productId = await createProduct(owner);
      await expect(createLog(other, productId)).rejects.toThrow(
        /fk_tasting_logs_product_owner/,
      );
    });

    it('같은 client_request_id 재전송은 중복 저장되지 않는다', async () => {
      const userId = await createUser();
      const productId = await createProduct(userId);
      const clientRequestId = randomUUID();
      await createLog(userId, productId, {
        client_request_id: clientRequestId,
      });
      await expect(
        createLog(userId, productId, { client_request_id: clientRequestId }),
      ).rejects.toThrow(/uq_tasting_logs_client_request/);
    });

    it('가격과 통화는 함께 입력해야 한다', async () => {
      const userId = await createUser();
      const productId = await createProduct(userId);
      await expect(
        createLog(userId, productId, { price_amount: 238 }),
      ).rejects.toThrow(/ck_tasting_logs_price_currency/);
      await expect(
        createLog(userId, productId, {
          price_amount: 238,
          currency_code: 'JPY',
        }),
      ).resolves.toEqual(expect.any(String));
    });

    it('엔티티로 읽으면 평점이 number로 변환된다', async () => {
      const userId = await createUser();
      const id = await createLog(userId, await createProduct(userId), {
        rating: 4.5,
      });
      const log = await db.getRepository(TastingLog).findOneByOrFail({ id });
      expect(log.rating).toBe(4.5);
    });
  });

  describe('세부 평가 값', () => {
    it('범위 밖 값과 같은 항목 중복은 거부된다', async () => {
      const userId = await createUser();
      const logId = await createLog(userId, await createProduct(userId));
      const [attr] = await db.query<{ id: string }[]>(
        "SELECT id FROM attribute_definitions WHERE code = 'nuttiness'",
      );
      const insert = (value: number) =>
        db.query(
          'INSERT INTO tasting_attribute_values (tasting_log_id, attribute_definition_id, value) VALUES ($1, $2, $3)',
          [logId, attr!.id, value],
        );
      await expect(insert(6)).rejects.toThrow(
        /ck_tasting_attribute_values_value/,
      );
      await insert(5);
      await expect(insert(4)).rejects.toThrow(/uq_tasting_attribute_values/);
    });
  });

  describe('photos', () => {
    it('다른 사용자 소유로 사진을 붙일 수 없다 (복합 FK)', async () => {
      const owner = await createUser();
      const other = await createUser();
      const logId = await createLog(owner, await createProduct(owner));
      await expect(
        db.query(
          `INSERT INTO photos (tasting_log_id, user_id, storage_key, thumbnail_storage_key, mime_type, width, height, byte_size)
           VALUES ($1, $2, 'k', 'kt', 'image/webp', 10, 10, 100)`,
          [logId, other],
        ),
      ).rejects.toThrow(/fk_photos_tasting_log_owner/);
    });
  });

  describe('삭제 정책', () => {
    it('평가 삭제 시 세부 값·사진·초안 출처는 함께 지워지고 초안 본문은 남는다', async () => {
      const userId = await createUser();
      const logId = await createLog(userId, await createProduct(userId));
      const [attr] = await db.query<{ id: string }[]>(
        "SELECT id FROM attribute_definitions WHERE code = 'richness'",
      );
      await db.query(
        'INSERT INTO tasting_attribute_values (tasting_log_id, attribute_definition_id, value) VALUES ($1, $2, 3)',
        [logId, attr!.id],
      );
      await db.query(
        `INSERT INTO photos (tasting_log_id, user_id, storage_key, thumbnail_storage_key, mime_type, width, height, byte_size)
         VALUES ($1, $2, 'k1', 'k1t', 'image/webp', 10, 10, 100)`,
        [logId, userId],
      );
      const [draft] = await db.query<{ id: string }[]>(
        `INSERT INTO article_drafts (user_id, title, article_type, content_markdown)
         VALUES ($1, '일본 우유 후기', 'travel', '본문') RETURNING id`,
        [userId],
      );
      await db.query(
        'INSERT INTO article_draft_sources (article_draft_id, tasting_log_id) VALUES ($1, $2)',
        [draft!.id, logId],
      );

      await db.query('DELETE FROM tasting_logs WHERE id = $1', [logId]);

      expect(await count('tasting_attribute_values')).toBe(0);
      expect(await count('photos')).toBe(0);
      expect(await count('article_draft_sources')).toBe(0);
      const [kept] = await db.query<{ content_markdown: string }[]>(
        'SELECT content_markdown FROM article_drafts WHERE id = $1',
        [draft!.id],
      );
      expect(kept!.content_markdown).toBe('본문');
    });

    it('회원 삭제 시 해당 사용자의 모든 데이터가 지워지고 다른 사용자는 영향이 없다', async () => {
      const userId = await createUser();
      const productId = await createProduct(userId);
      await createLog(userId, productId);
      await db.query(
        `INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, repeat('a', 64), now() + interval '1 day')`,
        [userId],
      );
      await db.query(
        `INSERT INTO auth_identities (user_id, provider, provider_user_id) VALUES ($1, 'kakao', '42')`,
        [userId],
      );
      await db.query(
        `INSERT INTO user_achievements (user_id, achievement_id)
         SELECT $1, id FROM achievements WHERE code = 'first_sip'`,
        [userId],
      );

      const otherId = await createUser();
      await createLog(otherId, await createProduct(otherId));

      await db.query('DELETE FROM users WHERE id = $1', [userId]);

      for (const table of ['products', 'tasting_logs']) {
        const [row] = await db.query<{ n: string }[]>(
          `SELECT count(*) AS n FROM ${table} WHERE user_id = $1`,
          [userId],
        );
        expect(Number(row!.n)).toBe(0);
      }
      expect(await count('sessions')).toBe(0);
      expect(await count('auth_identities')).toBe(0);
      expect(await count('user_achievements')).toBe(0);
      expect(await count('tasting_logs')).toBe(1);
      expect(await count('achievements')).toBe(7);
    });
  });

  describe('user_achievements', () => {
    it('같은 업적은 한 번만 지급된다', async () => {
      const userId = await createUser();
      const grant = () =>
        db.query(
          `INSERT INTO user_achievements (user_id, achievement_id)
           SELECT $1, id FROM achievements WHERE code = 'first_sip'
           ON CONFLICT (user_id, achievement_id) DO NOTHING`,
          [userId],
        );
      await grant();
      await grant();
      expect(await count('user_achievements')).toBe(1);
    });
  });
});
