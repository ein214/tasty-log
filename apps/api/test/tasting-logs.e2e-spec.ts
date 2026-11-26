import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { createTestApp, TEST_WEB_ORIGIN, type TestApp } from './helpers/app.js';
import { createTestDataSource, resetUserData } from './helpers/database.js';
import { createUserWithSession } from './helpers/session.js';

type User = { userId: string; cookie: string };

describe('Tasting Logs (e2e)', () => {
  let ctx: TestApp;
  let db: DataSource;
  let me: User;
  let other: User;

  const server = () => ctx.app.getHttpServer();
  const send = (
    method: 'post' | 'patch' | 'delete',
    path: string,
    body?: object,
    user = me,
  ) => {
    const req = request(server())
      [method](`/api/v1${path}`)
      .set('Cookie', user.cookie)
      .set('Origin', TEST_WEB_ORIGIN);
    return body ? req.send(body) : req;
  };
  const get = (path: string, user = me) =>
    request(server()).get(`/api/v1${path}`).set('Cookie', user.cookie);

  const quick = (overrides: object = {}) => ({
    clientRequestId: randomUUID(),
    categoryCode: 'milk',
    product: { name: '메이지 오이시이 우유', brand: '메이지' },
    rating: 4.5,
    ...overrides,
  });

  async function createLog(overrides: object = {}, user = me) {
    const res = await send('post', '/tasting-logs', quick(overrides), user);
    expect(res.status).toBe(201);
    return res.body.tastingLog as {
      id: string;
      product: { id: string };
      isRepresentative: boolean;
      updatedAt: string;
    };
  }

  async function count(table: string): Promise<number> {
    const [row] = await db.query<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM ${table}`,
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

  describe('POST /tasting-logs', () => {
    it('Quick Review: 필수 항목만으로 저장하고 제품을 만든다', async () => {
      const before = Date.now();
      const res = await send('post', '/tasting-logs', quick()).expect(201);

      expect(res.body.feedback).toEqual({
        events: [],
        primary: null,
        level: null,
      });
      const log = res.body.tastingLog;
      expect(log).toEqual({
        id: expect.any(String),
        product: {
          id: expect.any(String),
          name: '메이지 오이시이 우유',
          brand: '메이지',
          category: { code: 'milk', name: '우유' },
        },
        rating: 4.5,
        reviewText: null,
        tastedAt: expect.any(String),
        purchaseCountryCode: null,
        purchasePlace: null,
        priceAmount: null,
        currencyCode: null,
        attributes: [],
        photos: [],
        isRepresentative: true,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
      // tastedAt 생략 → 서버 현재 시각
      expect(Date.parse(log.tastedAt)).toBeGreaterThanOrEqual(before - 1000);
      expect(await count('products')).toBe(1);
    });

    it('Detailed Review: 선택 항목·세부 평가를 저장하고 정리한다', async () => {
      const res = await send(
        'post',
        '/tasting-logs',
        quick({
          rating: 5,
          reviewText: '  고소하고 진함  ',
          tastedAt: '2026-11-24T15:30:00+09:00',
          purchaseCountryCode: 'jp',
          purchasePlace: ' 세븐일레븐 신주쿠점 ',
          priceAmount: 238,
          currencyCode: 'jpy',
          attributes: [
            { code: 'sweetness', value: 3 },
            { code: 'nuttiness', value: 5 },
          ],
        }),
      ).expect(201);

      expect(res.body.tastingLog).toMatchObject({
        rating: 5,
        reviewText: '고소하고 진함',
        tastedAt: '2026-11-24T06:30:00.000Z',
        purchaseCountryCode: 'JP',
        purchasePlace: '세븐일레븐 신주쿠점',
        priceAmount: 238,
        currencyCode: 'JPY',
        // 표시 순서(고소함 → 단맛)로 정렬
        attributes: [
          {
            code: 'nuttiness',
            label: '고소함',
            value: 5,
            minValue: 1,
            maxValue: 5,
          },
          {
            code: 'sweetness',
            label: '단맛',
            value: 3,
            minValue: 1,
            maxValue: 5,
          },
        ],
      });
    });

    it('빈 문자열 선택 항목은 미입력(null)으로 저장한다', async () => {
      const res = await send(
        'post',
        '/tasting-logs',
        quick({
          reviewText: '   ',
          purchasePlace: '',
          purchaseCountryCode: '',
        }),
      ).expect(201);
      expect(res.body.tastingLog).toMatchObject({
        reviewText: null,
        purchasePlace: null,
        purchaseCountryCode: null,
      });
    });

    it('같은 clientRequestId 재요청은 200으로 기존 평가를 돌려준다', async () => {
      const body = quick();
      const first = await send('post', '/tasting-logs', body).expect(201);
      const again = await send('post', '/tasting-logs', {
        ...body,
        rating: 1,
      }).expect(200);

      expect(again.body.tastingLog.id).toBe(first.body.tastingLog.id);
      expect(again.body.tastingLog.rating).toBe(4.5);
      expect(again.body.feedback.events).toEqual([]);
      expect(await count('tasting_logs')).toBe(1);
    });

    it('같은 clientRequestId 동시 요청도 하나만 저장한다 (더블탭)', async () => {
      const body = quick({ product: { name: '동시 저장 우유' } });
      const responses = await Promise.all(
        Array.from({ length: 6 }, () => send('post', '/tasting-logs', body)),
      );
      expect(responses.map((r) => r.status).sort((a, b) => a - b)).toEqual([
        200, 200, 200, 200, 200, 201,
      ]);
      expect(new Set(responses.map((r) => r.body.tastingLog.id)).size).toBe(1);
      expect(await count('tasting_logs')).toBe(1);
      expect(await count('products')).toBe(1);
    });

    it('clientRequestId는 사용자별이다', async () => {
      const clientRequestId = randomUUID();
      await createLog({ clientRequestId });
      await createLog({ clientRequestId }, other);
      expect(await count('tasting_logs')).toBe(2);
    });

    it('재평가: productId 또는 같은 정규화 이름은 같은 제품, 최신 평가가 대표', async () => {
      const first = await createLog({ tastedAt: '2026-11-01T00:00:00Z' });
      const byId = await createLog({
        product: undefined,
        categoryCode: undefined,
        productId: first.product.id,
        rating: 3,
        tastedAt: '2026-11-10T00:00:00Z',
      });
      const byName = await createLog({
        product: { name: ' 메이지  오이시이 우유', brand: ' 메이지 ' },
        rating: 2,
        tastedAt: '2026-11-05T00:00:00Z',
      });

      expect(byId.product.id).toBe(first.product.id);
      expect(byName.product.id).toBe(first.product.id);
      expect(await count('products')).toBe(1);

      const reps = await Promise.all(
        [first, byId, byName].map(
          async (log) => (await get(`/tasting-logs/${log.id}`)).body,
        ),
      );
      expect(reps.map((log) => log.isRepresentative)).toEqual([
        false,
        true,
        false,
      ]);
    });

    it('다른 사용자의 productId로는 평가할 수 없다 (404)', async () => {
      const theirs = await createLog({}, other);
      const res = await send(
        'post',
        '/tasting-logs',
        quick({ product: undefined, productId: theirs.product.id }),
      ).expect(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
      expect(await count('tasting_logs')).toBe(1);
    });

    it.each([
      [{ product: undefined }, 'product', '제품 정보를 입력해주세요.'],
      [
        { productId: randomUUID() },
        'productId',
        '제품 정보와 제품 ID 중 하나만 보내주세요.',
      ],
      [{ categoryCode: undefined }, 'categoryCode', '카테고리를 선택해주세요.'],
    ])('제품 지정 오류 %j', async (overrides, field, message) => {
      const res = await send('post', '/tasting-logs', quick(overrides)).expect(
        400,
      );
      expect(res.body.error).toMatchObject({
        code: 'VALIDATION_FAILED',
        details: [{ field, message }],
      });
    });

    it('productId와 다른 categoryCode는 거부', async () => {
      const log = await createLog();
      const res = await send(
        'post',
        '/tasting-logs',
        quick({
          product: undefined,
          productId: log.product.id,
          categoryCode: 'coffee',
        }),
      ).expect(400);
      expect(res.body.error.details).toEqual([
        { field: 'categoryCode', message: '제품의 카테고리와 달라요.' },
      ]);
    });

    it('비활성 카테고리는 CATEGORY_INACTIVE', async () => {
      const res = await send(
        'post',
        '/tasting-logs',
        quick({ categoryCode: 'coffee' }),
      ).expect(400);
      expect(res.body.error.code).toBe('CATEGORY_INACTIVE');
    });

    it.each([
      [{ rating: 0 }, 'rating'],
      [{ rating: 5.5 }, 'rating'],
      [{ rating: 4.3 }, 'rating'],
      [{ rating: '4.5' }, 'rating'],
      [{ rating: undefined }, 'rating'],
      [{ reviewText: 'a'.repeat(1001) }, 'reviewText'],
      [{ tastedAt: '2026-11-24T06:30:00' }, 'tastedAt'],
      [
        { tastedAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() },
        'tastedAt',
      ],
      [{ priceAmount: 1000 }, 'currencyCode'],
      [{ currencyCode: 'KRW' }, 'priceAmount'],
      [{ priceAmount: 1, currencyCode: 'XYZ' }, 'currencyCode'],
      [{ priceAmount: -1, currencyCode: 'KRW' }, 'priceAmount'],
      [{ priceAmount: 2.49, currencyCode: 'USD' }, 'priceAmount'],
      [{ purchaseCountryCode: 'XX' }, 'purchaseCountryCode'],
      [{ purchasePlace: 'p'.repeat(101) }, 'purchasePlace'],
      [{ clientRequestId: 'abc' }, 'clientRequestId'],
      [{ clientRequestId: undefined }, 'clientRequestId'],
      [{ product: { name: '' } }, 'product.name'],
      [
        { attributes: [{ code: 'nuttiness', value: 4.5 }] },
        'attributes.0.value',
      ],
      [{ attributes: 'nuttiness' }, 'attributes'],
      [{ userId: randomUUID() }, 'userId'],
    ])('VALIDATION_FAILED %j', async (overrides, field) => {
      const res = await send('post', '/tasting-logs', quick(overrides)).expect(
        400,
      );
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
      expect(
        res.body.error.details.map((d: { field: string }) => d.field),
      ).toContain(field);
    });

    it('길이는 DB와 같이 코드 포인트로 센다 (이모지 메모가 500이 되지 않음)', async () => {
      // '❤️'는 U+2764 + U+FE0F 두 코드 포인트 → 500개 = 1000자(허용), 501개 = 1002자(거부)
      await send(
        'post',
        '/tasting-logs',
        quick({ reviewText: '❤️'.repeat(500) }),
      ).expect(201);
      const long = await send(
        'post',
        '/tasting-logs',
        quick({ reviewText: '❤️'.repeat(501) }),
      ).expect(400);
      expect(long.body.error.details).toEqual([
        { field: 'reviewText', message: '메모는 1000자 이하로 입력해주세요.' },
      ]);
      const name = await send(
        'post',
        '/tasting-logs',
        quick({ product: { name: '❤️'.repeat(51) } }),
      ).expect(400);
      expect(
        name.body.error.details.map((d: { field: string }) => d.field),
      ).toEqual(['product.name']);
    });

    it.each([
      [[{ code: 'bitterness', value: 3 }], 'attributes.0.code'],
      [
        [
          { code: 'nuttiness', value: 3 },
          { code: 'nuttiness', value: 4 },
        ],
        'attributes.1.code',
      ],
      [[{ code: 'richness', value: 6 }], 'attributes.0.value'],
      [[{ code: 'richness', value: 0 }], 'attributes.0.value'],
    ])('INVALID_ATTRIBUTE %j', async (attributes, field) => {
      const res = await send(
        'post',
        '/tasting-logs',
        quick({ attributes }),
      ).expect(400);
      expect(res.body.error.code).toBe('INVALID_ATTRIBUTE');
      expect(
        res.body.error.details.map((d: { field: string }) => d.field),
      ).toEqual([field]);
    });

    it('저장에 실패하면 새 제품도 남지 않는다 (트랜잭션)', async () => {
      await send(
        'post',
        '/tasting-logs',
        quick({
          product: { name: '롤백 우유' },
          attributes: [{ code: 'nope', value: 3 }],
        }),
      ).expect(400);
      expect(await count('products')).toBe(0);
      expect(await count('tasting_logs')).toBe(0);
    });

    it('다른 출처의 요청은 403', async () => {
      await request(server())
        .post('/api/v1/tasting-logs')
        .set('Cookie', me.cookie)
        .set('Origin', 'https://evil.com')
        .send(quick())
        .expect(403);
    });
  });

  describe('GET /tasting-logs, /tasting-logs/:id', () => {
    it('상세: 내 것만, 형식이 틀리거나 없는 ID는 404', async () => {
      const mine = await createLog();
      const theirs = await createLog({}, other);
      await get(`/tasting-logs/${mine.id}`).expect(200);
      for (const id of [theirs.id, randomUUID(), 'nope']) {
        await get(`/tasting-logs/${id}`).expect(404);
      }
    });

    it('목록: 내 평가만 최신순, 페이지네이션·제품·카테고리 필터', async () => {
      const a = await createLog({ tastedAt: '2026-11-01T00:00:00Z' });
      const b = await createLog({
        product: { name: '서울우유' },
        tastedAt: '2026-11-03T00:00:00Z',
      });
      const c = await createLog({ tastedAt: '2026-11-02T00:00:00Z' });
      await createLog({}, other);

      const page1 = await get('/tasting-logs?pageSize=2').expect(200);
      expect(page1.body).toMatchObject({ page: 1, pageSize: 2, total: 3 });
      expect(page1.body.items.map((l: { id: string }) => l.id)).toEqual([
        b.id,
        c.id,
      ]);
      const page2 = await get('/tasting-logs?page=2&pageSize=2').expect(200);
      expect(page2.body.items.map((l: { id: string }) => l.id)).toEqual([a.id]);

      const byProduct = await get(
        `/tasting-logs?productId=${a.product.id}`,
      ).expect(200);
      expect(byProduct.body.items.map((l: { id: string }) => l.id)).toEqual([
        c.id,
        a.id,
      ]);
      expect(
        (await get('/tasting-logs?categoryCode=coffee').expect(200)).body.total,
      ).toBe(0);
      await get('/tasting-logs?productId=nope').expect(400);
    });

    it('로그인이 필요하다', async () => {
      await request(server()).get('/api/v1/tasting-logs').expect(401);
    });
  });

  describe('PATCH /tasting-logs/:id', () => {
    it('보낸 필드만 바꾸고 updatedAt을 갱신한다', async () => {
      const log = await createLog({
        reviewText: '처음 메모',
        purchaseCountryCode: 'JP',
        priceAmount: 238,
        currencyCode: 'JPY',
      });
      await new Promise((resolve) => setTimeout(resolve, 20));

      const res = await send('patch', `/tasting-logs/${log.id}`, {
        rating: 3.5,
      }).expect(200);
      expect(res.body.feedback).toEqual({
        events: [],
        primary: null,
        level: null,
      });
      expect(res.body.tastingLog).toMatchObject({
        rating: 3.5,
        reviewText: '처음 메모',
        purchaseCountryCode: 'JP',
        priceAmount: 238,
        currencyCode: 'JPY',
      });
      expect(Date.parse(res.body.tastingLog.updatedAt)).toBeGreaterThan(
        Date.parse(log.updatedAt),
      );
    });

    it('null·빈 문자열로 선택 항목을 지운다 (가격은 통화와 함께)', async () => {
      const log = await createLog({
        reviewText: '메모',
        purchasePlace: '편의점',
        priceAmount: 1000,
        currencyCode: 'KRW',
      });
      const res = await send('patch', `/tasting-logs/${log.id}`, {
        reviewText: null,
        purchasePlace: '',
        priceAmount: null,
        currencyCode: null,
      }).expect(200);
      expect(res.body.tastingLog).toMatchObject({
        reviewText: null,
        purchasePlace: null,
        priceAmount: null,
        currencyCode: null,
      });
    });

    it('통화가 이미 있으면 가격만 바꿀 수 있고, 한쪽만 지우면 거부', async () => {
      const log = await createLog({ priceAmount: 1000, currencyCode: 'KRW' });
      await send('patch', `/tasting-logs/${log.id}`, {
        priceAmount: 1200,
      }).expect(200);
      const res = await send('patch', `/tasting-logs/${log.id}`, {
        priceAmount: null,
      }).expect(400);
      expect(res.body.error.details).toEqual([
        {
          field: 'priceAmount',
          message: '통화를 선택하면 가격도 입력해주세요.',
        },
      ]);
    });

    it('세부 평가는 전체 교체, 빈 배열은 제거 (나중에 세부 평가 추가)', async () => {
      const log = await createLog();
      const added = await send('patch', `/tasting-logs/${log.id}`, {
        attributes: [{ code: 'richness', value: 4 }],
      }).expect(200);
      expect(
        added.body.tastingLog.attributes.map((a: { code: string }) => a.code),
      ).toEqual(['richness']);

      const replaced = await send('patch', `/tasting-logs/${log.id}`, {
        attributes: [
          { code: 'nuttiness', value: 2 },
          { code: 'aftertaste', value: 5 },
        ],
      }).expect(200);
      expect(
        replaced.body.tastingLog.attributes.map(
          (a: { code: string; value: number }) => [a.code, a.value],
        ),
      ).toEqual([
        ['nuttiness', 2],
        ['aftertaste', 5],
      ]);

      const cleared = await send('patch', `/tasting-logs/${log.id}`, {
        attributes: [],
      }).expect(200);
      expect(cleared.body.tastingLog.attributes).toEqual([]);
      expect(await count('tasting_attribute_values')).toBe(0);
    });

    it('제품을 바꿀 수 있고, 이전 제품은 남는다', async () => {
      const log = await createLog();
      const res = await send('patch', `/tasting-logs/${log.id}`, {
        categoryCode: 'milk',
        product: { name: '다른 우유' },
      }).expect(200);
      expect(res.body.tastingLog.product.name).toBe('다른 우유');
      expect(await count('products')).toBe(2);
    });

    it('검증에 실패하면 아무것도 바뀌지 않는다', async () => {
      const log = await createLog({
        attributes: [{ code: 'richness', value: 4 }],
      });
      await send('patch', `/tasting-logs/${log.id}`, {
        rating: 1,
        attributes: [{ code: 'richness', value: 9 }],
      }).expect(400);
      const after = await get(`/tasting-logs/${log.id}`).expect(200);
      expect(after.body.rating).toBe(4.5);
      expect(after.body.attributes).toMatchObject([
        { code: 'richness', value: 4 },
      ]);
    });

    it.each([
      [{ rating: null }, 'rating'],
      [{ tastedAt: null }, 'tastedAt'],
      [{ clientRequestId: randomUUID() }, 'clientRequestId'],
    ])('지울 수 없는 필드·바꿀 수 없는 필드 %j 는 400', async (body, field) => {
      const log = await createLog();
      const res = await send('patch', `/tasting-logs/${log.id}`, body).expect(
        400,
      );
      expect(
        res.body.error.details.map((d: { field: string }) => d.field),
      ).toContain(field);
    });

    it('다른 사용자의 평가·다른 사용자의 제품으로는 수정할 수 없다', async () => {
      const mine = await createLog();
      const theirs = await createLog({}, other);
      await send('patch', `/tasting-logs/${theirs.id}`, { rating: 1 }).expect(
        404,
      );
      await send('patch', `/tasting-logs/${mine.id}`, {
        productId: theirs.product.id,
      }).expect(404);
      expect((await get(`/tasting-logs/${theirs.id}`, other)).body.rating).toBe(
        4.5,
      );
    });
  });

  describe('DELETE /tasting-logs/:id', () => {
    it('세부 값과 함께 지우고 제품은 남긴다, 대표 평가는 이전 평가로 돌아간다', async () => {
      const older = await createLog({ tastedAt: '2026-11-01T00:00:00Z' });
      const newer = await createLog({
        tastedAt: '2026-11-02T00:00:00Z',
        attributes: [{ code: 'richness', value: 4 }],
      });

      await send('delete', `/tasting-logs/${newer.id}`).expect(204);
      await get(`/tasting-logs/${newer.id}`).expect(404);
      expect(await count('tasting_attribute_values')).toBe(0);
      expect(await count('products')).toBe(1);
      expect(
        (await get(`/tasting-logs/${older.id}`)).body.isRepresentative,
      ).toBe(true);

      await send('delete', `/tasting-logs/${newer.id}`).expect(404);
    });

    it('다른 사용자의 평가는 404이고 남아 있다', async () => {
      const theirs = await createLog({}, other);
      await send('delete', `/tasting-logs/${theirs.id}`).expect(404);
      await get(`/tasting-logs/${theirs.id}`, other).expect(200);
    });
  });
});
