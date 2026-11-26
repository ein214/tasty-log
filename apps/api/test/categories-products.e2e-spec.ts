import request from 'supertest';
import type { DataSource } from 'typeorm';
import { createTestApp, TEST_WEB_ORIGIN, type TestApp } from './helpers/app.js';
import { createTestDataSource, resetUserData } from './helpers/database.js';
import { createUserWithSession } from './helpers/session.js';

describe('Categories & Products (e2e)', () => {
  let ctx: TestApp;
  let db: DataSource;
  let me: { userId: string; cookie: string };
  let other: { userId: string; cookie: string };

  const get = (path: string, cookie = me.cookie) =>
    request(ctx.app.getHttpServer())
      .get(`/api/v1${path}`)
      .set('Cookie', cookie);
  const post = (path: string, body: object, cookie = me.cookie) =>
    request(ctx.app.getHttpServer())
      .post(`/api/v1${path}`)
      .set('Cookie', cookie)
      .set('Origin', TEST_WEB_ORIGIN)
      .send(body);

  async function createProduct(body: object, cookie = me.cookie) {
    const res = await post('/products', body, cookie);
    expect([200, 201]).toContain(res.status);
    return res.body.product as { id: string };
  }

  /** 평가 API(1.10) 전이므로 SQL로 평가를 넣는다 */
  async function insertLog(
    productId: string,
    userId: string,
    rating: number,
    tastedAt: string,
    createdAt = tastedAt,
  ): Promise<string> {
    const [row] = await db.query<{ id: string }[]>(
      `INSERT INTO tasting_logs (user_id, product_id, client_request_id, rating, tasted_at, created_at)
       VALUES ($1, $2, gen_random_uuid(), $3, $4, $5) RETURNING id`,
      [userId, productId, rating, tastedAt, createdAt],
    );
    return row!.id;
  }

  async function productCount(): Promise<number> {
    const [row] = await db.query<{ n: number }[]>(
      'SELECT count(*)::int AS n FROM products',
    );
    return row!.n;
  }

  beforeAll(async () => {
    db = await createTestDataSource();
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
    await db.destroy();
  });

  beforeEach(async () => {
    await resetUserData(db);
    me = await createUserWithSession(db, '나');
    other = await createUserWithSession(db, '다른 사람');
  });

  describe('GET /categories', () => {
    it('로그인이 필요하다', async () => {
      await request(ctx.app.getHttpServer())
        .get('/api/v1/categories')
        .expect(401);
    });

    it('기본은 활성 카테고리와 활성 항목만, 표시 순서대로', async () => {
      const res = await get('/categories').expect(200);
      expect(res.body.items).toHaveLength(1);
      const [milk] = res.body.items;
      expect(milk).toMatchObject({
        code: 'milk',
        name: '우유',
        isActive: true,
      });
      expect(
        milk.attributes.map(
          (a: { code: string; minValue: number; maxValue: number }) => [
            a.code,
            a.minValue,
            a.maxValue,
          ],
        ),
      ).toEqual([
        ['nuttiness', 1, 5],
        ['richness', 1, 5],
        ['sweetness', 1, 5],
        ['aftertaste', 1, 5],
      ]);
    });

    it('includeInactive=true면 비활성 카테고리도 포함', async () => {
      const res = await get('/categories?includeInactive=true').expect(200);
      expect(res.body.items.map((c: { code: string }) => c.code)).toEqual([
        'milk',
        'coffee',
        'bread',
        'ice_cream',
        'snacks',
        'other',
      ]);
    });

    it('잘못된 쿼리는 VALIDATION_FAILED와 필드별 한국어 메시지', async () => {
      const res = await get('/categories?includeInactive=yes&foo=1').expect(
        400,
      );
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([
          { field: 'includeInactive', message: 'true 또는 false여야 해요.' },
          { field: 'foo', message: '허용되지 않은 항목이에요.' },
        ]),
      );
    });
  });

  describe('POST /products', () => {
    it('새 제품은 201, 공백 정리·국가 코드 대문자화', async () => {
      const res = await post('/products', {
        categoryCode: 'milk',
        name: '  메이지 오이시이 우유 ',
        brand: ' 메이지 ',
        originCountryCode: 'jp',
      }).expect(201);
      expect(res.body.product).toEqual({
        id: expect.any(String),
        name: '메이지 오이시이 우유',
        brand: '메이지',
        originCountryCode: 'JP',
        category: { code: 'milk', name: '우유' },
        tastingLogCount: 0,
        latestTastingLog: null,
        createdAt: expect.any(String),
      });
    });

    it('정규화 키가 같으면 기존 제품을 200으로 돌려주고 표시명은 그대로 둔다', async () => {
      const first = await post('/products', {
        categoryCode: 'milk',
        name: 'Meiji Oishii Milk',
        brand: 'Meiji',
      }).expect(201);
      const again = await post('/products', {
        categoryCode: 'milk',
        name: '  ＭＥＩＪＩ　 oishii   MILK ',
        brand: 'ｍｅｉｊｉ',
        originCountryCode: 'KR',
      }).expect(200);

      expect(again.body.product.id).toBe(first.body.product.id);
      expect(again.body.product.name).toBe('Meiji Oishii Milk');
      expect(again.body.product.originCountryCode).toBeNull();
      expect(await productCount()).toBe(1);
    });

    it('브랜드가 다르거나 없으면 다른 제품이다', async () => {
      const base = { categoryCode: 'milk', name: '흰우유' };
      const a = await createProduct({ ...base, brand: '서울우유' });
      const b = await createProduct({ ...base, brand: '매일' });
      const c = await createProduct(base);
      const d = await createProduct({ ...base, brand: '   ' }); // 빈 브랜드 = 없음
      expect(new Set([a.id, b.id, c.id]).size).toBe(3);
      expect(d.id).toBe(c.id);
    });

    it('사용자마다 제품은 따로다', async () => {
      const body = { categoryCode: 'milk', name: '흰우유' };
      const mine = await createProduct(body);
      const theirs = await createProduct(body, other.cookie);
      expect(theirs.id).not.toBe(mine.id);
    });

    it('동시에 같은 제품을 등록해도 하나만 만들어진다', async () => {
      const body = {
        categoryCode: 'milk',
        name: '동시성 우유',
        brand: '테스트',
      };
      const responses = await Promise.all(
        Array.from({ length: 8 }, () => post('/products', body)),
      );
      const statuses = responses.map((res) => res.status).sort((a, b) => a - b);
      expect(statuses).toEqual([200, 200, 200, 200, 200, 200, 200, 201]);
      expect(new Set(responses.map((res) => res.body.product.id)).size).toBe(1);
      expect(await productCount()).toBe(1);
    });

    it('비활성 카테고리는 CATEGORY_INACTIVE, 없는 카테고리는 VALIDATION_FAILED', async () => {
      const inactive = await post('/products', {
        categoryCode: 'coffee',
        name: '라떼',
      }).expect(400);
      expect(inactive.body.error.code).toBe('CATEGORY_INACTIVE');

      const unknown = await post('/products', {
        categoryCode: 'wine',
        name: '와인',
      }).expect(400);
      expect(unknown.body.error).toMatchObject({
        code: 'VALIDATION_FAILED',
        details: [{ field: 'categoryCode', message: '없는 카테고리예요.' }],
      });
      expect(await productCount()).toBe(0);
    });

    it.each([
      [{ name: '   ' }, 'name', '제품명은 1~100자로 입력해주세요.'],
      [{ name: 'a'.repeat(101) }, 'name', '제품명은 1~100자로 입력해주세요.'],
      [{ name: 123 }, 'name', '제품명을 입력해주세요.'],
      [
        { name: '우유', brand: 'b'.repeat(51) },
        'brand',
        '브랜드는 50자 이하로 입력해주세요.',
      ],
      [
        { name: '우유', originCountryCode: 'XX' },
        'originCountryCode',
        '국가 코드가 올바르지 않아요.',
      ],
      [
        { name: '우유', userId: 'someone' },
        'userId',
        '허용되지 않은 항목이에요.',
      ],
    ])('검증 실패 %j', async (body, field, message) => {
      const res = await post('/products', {
        categoryCode: 'milk',
        ...body,
      }).expect(400);
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
      expect(res.body.error.details).toContainEqual({ field, message });
    });

    it('다른 출처의 요청은 403', async () => {
      await request(ctx.app.getHttpServer())
        .post('/api/v1/products')
        .set('Cookie', me.cookie)
        .set('Origin', 'https://evil.com')
        .send({ categoryCode: 'milk', name: '우유' })
        .expect(403);
    });
  });

  describe('GET /products', () => {
    beforeEach(async () => {
      await createProduct({
        categoryCode: 'milk',
        name: '메이지 오이시이 우유',
        brand: '메이지',
      });
      await createProduct({
        categoryCode: 'milk',
        name: '서울우유 흰우유',
        brand: '서울우유',
      });
      await createProduct({
        categoryCode: 'milk',
        name: '홋카이도 우유',
        brand: '메이지',
      });
      await createProduct({ categoryCode: 'milk', name: '100%_원유' });
      await createProduct(
        { categoryCode: 'milk', name: '남의 메이지 우유' },
        other.cookie,
      );
    });

    it('내 제품만, 페이지네이션 형식', async () => {
      const res = await get('/products?pageSize=2').expect(200);
      expect(res.body).toMatchObject({ page: 1, pageSize: 2, total: 4 });
      expect(res.body.items).toHaveLength(2);
      const page3 = await get('/products?page=3&pageSize=2').expect(200);
      expect(page3.body).toMatchObject({ items: [], total: 4 });
    });

    it('제품명·브랜드 부분 일치, 정규화된 검색어, 앞부분 일치 우선', async () => {
      const res = await get(
        `/products?q=${encodeURIComponent('  메이지 ')}`,
      ).expect(200);
      // 제품명이 "메이지"로 시작하는 것 먼저, 다음은 브랜드만 일치
      expect(res.body.items.map((p: { name: string }) => p.name)).toEqual([
        '메이지 오이시이 우유',
        '홋카이도 우유',
      ]);
      expect(res.body.total).toBe(2);
    });

    it('검색어의 %·_ 는 문자 그대로 찾는다', async () => {
      const percent = await get(
        `/products?q=${encodeURIComponent('%')}`,
      ).expect(200);
      expect(percent.body.items.map((p: { name: string }) => p.name)).toEqual([
        '100%_원유',
      ]);
      const underscore = await get(
        `/products?q=${encodeURIComponent('0_')}`,
      ).expect(200);
      expect(underscore.body.total).toBe(0);
    });

    it('카테고리로 거른다', async () => {
      expect(
        (await get('/products?categoryCode=milk').expect(200)).body.total,
      ).toBe(4);
      expect(
        (await get('/products?categoryCode=coffee').expect(200)).body.total,
      ).toBe(0);
    });

    it.each([
      'pageSize=51',
      'page=0',
      'page=abc',
      'categoryCode=MILK',
      `q=${'a'.repeat(101)}`,
    ])('잘못된 쿼리 %s 는 400', async (query) => {
      const res = await get(`/products?${query}`).expect(400);
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
    });

    it('최근 평가한 제품이 먼저 오고 대표 평가 요약을 담는다', async () => {
      const { items } = (await get('/products').expect(200)).body as {
        items: { id: string; name: string }[];
      };
      const seoul = items.find((p) => p.name === '서울우유 흰우유')!;
      await insertLog(seoul.id, me.userId, 3, '2026-11-01T00:00:00Z');
      await insertLog(seoul.id, me.userId, 4.5, '2026-11-20T00:00:00Z');

      const res = await get('/products').expect(200);
      expect(res.body.items[0]).toMatchObject({
        id: seoul.id,
        tastingLogCount: 2,
        latestTastingLog: { rating: 4.5, tastedAt: '2026-11-20T00:00:00.000Z' },
      });
    });
  });

  describe('GET /products/:id', () => {
    it('평가 이력을 대표 평가 순서로, 첫 번째가 대표 평가', async () => {
      const product = await createProduct({
        categoryCode: 'milk',
        name: '이력 우유',
      });
      const old = await insertLog(
        product.id,
        me.userId,
        5,
        '2026-10-01T00:00:00Z',
      );
      // 같은 시각에 맛본 평가 두 개 → 나중에 작성한 것이 대표
      const sameEarlier = await insertLog(
        product.id,
        me.userId,
        3,
        '2026-11-01T00:00:00Z',
        '2026-11-01T00:00:00Z',
      );
      const sameLater = await insertLog(
        product.id,
        me.userId,
        2.5,
        '2026-11-01T00:00:00Z',
        '2026-11-02T00:00:00Z',
      );

      const res = await get(`/products/${product.id}`).expect(200);
      expect(res.body.tastingLogs.map((l: { id: string }) => l.id)).toEqual([
        sameLater,
        sameEarlier,
        old,
      ]);
      expect(res.body.representativeTastingLogId).toBe(sameLater);
      expect(res.body.product).toMatchObject({
        id: product.id,
        tastingLogCount: 3,
        latestTastingLog: { id: sameLater, rating: 2.5 },
      });
      expect(res.body.tastingLogs[0]).toEqual({
        id: sameLater,
        rating: 2.5,
        reviewText: null,
        tastedAt: '2026-11-01T00:00:00.000Z',
        purchaseCountryCode: null,
        createdAt: '2026-11-02T00:00:00.000Z',
      });
    });

    it('평가가 없으면 빈 이력과 null 대표', async () => {
      const product = await createProduct({
        categoryCode: 'milk',
        name: '새 우유',
      });
      const res = await get(`/products/${product.id}`).expect(200);
      expect(res.body).toMatchObject({
        tastingLogs: [],
        representativeTastingLogId: null,
      });
    });

    it('다른 사용자 제품·없는 ID·형식이 틀린 ID는 모두 404', async () => {
      const theirs = await createProduct(
        { categoryCode: 'milk', name: '남의 우유' },
        other.cookie,
      );
      for (const id of [
        theirs.id,
        '00000000-0000-4000-8000-000000000000',
        'not-a-uuid',
      ]) {
        const res = await get(`/products/${id}`).expect(404);
        expect(res.body.error.code).toBe('NOT_FOUND');
      }
    });
  });
});
