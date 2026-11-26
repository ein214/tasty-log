import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { createTestApp, TEST_WEB_ORIGIN, type TestApp } from './helpers/app.js';
import { createTestDataSource, resetUserData } from './helpers/database.js';
import { createUserWithSession } from './helpers/session.js';

type User = { userId: string; cookie: string };

function jpeg(width = 3000, height = 2000): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 250, g: 240, b: 220 },
    },
  })
    .withMetadata({ orientation: 1 })
    .withExifMerge({
      IFD0: { Make: 'TestCam' },
      IFD3: { GPSLatitude: '37/1 33/1 0/1' },
    })
    .jpeg()
    .toBuffer();
}

describe('Photos (e2e)', () => {
  let ctx: TestApp;
  let db: DataSource;
  let me: User;
  let other: User;
  let photo: Buffer;

  const server = () => ctx.app.getHttpServer();
  const upload = (
    logId: string,
    file: Buffer | null,
    user = me,
    filename = 'photo.jpg',
  ) => {
    const req = request(server())
      .post(`/api/v1/tasting-logs/${logId}/photos`)
      .set('Cookie', user.cookie)
      .set('Origin', TEST_WEB_ORIGIN);
    return file ? req.attach('file', file, filename) : req;
  };
  const send = (
    method: 'patch' | 'delete',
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

  async function createLog(user = me): Promise<string> {
    const res = await request(server())
      .post('/api/v1/tasting-logs')
      .set('Cookie', user.cookie)
      .set('Origin', TEST_WEB_ORIGIN)
      .send({
        clientRequestId: randomUUID(),
        categoryCode: 'milk',
        product: { name: '사진 우유' },
        rating: 4,
      })
      .expect(201);
    return res.body.tastingLog.id as string;
  }

  async function photoRows(): Promise<number> {
    const [row] = await db.query<{ n: number }[]>(
      'SELECT count(*)::int AS n FROM photos',
    );
    return row!.n;
  }

  beforeAll(async () => {
    db = await createTestDataSource();
    ctx = await createTestApp();
    photo = await jpeg();
  });

  afterAll(async () => {
    await ctx.app.close();
    await db.destroy();
  });

  beforeEach(async () => {
    await resetUserData(db);
    ctx.photosDisk.clear();
    me = await createUserWithSession(db, '나');
    other = await createUserWithSession(db, '다른 사람');
  });

  describe('업로드', () => {
    it('메타데이터를 지운 WebP 본 이미지·썸네일을 저장하고 평가 상세에 보인다', async () => {
      const logId = await createLog();
      const res = await upload(logId, photo).expect(201);

      expect(res.body).toEqual({
        id: expect.any(String),
        thumbnailUrl: `/api/v1/photos/${res.body.id}?size=thumb`,
        url: `/api/v1/photos/${res.body.id}`,
        width: 2048,
        height: 1365,
      });
      const keys = ctx.photosDisk.keys().sort();
      expect(keys).toEqual([
        `users/${me.userId}/logs/${logId}/${res.body.id}-full.webp`,
        `users/${me.userId}/logs/${logId}/${res.body.id}-thumb.webp`,
      ]);
      const stored = await sharp(
        await ctx.photosDisk.getBuffer(keys[0]!),
      ).metadata();
      expect(stored).toMatchObject({ format: 'webp', width: 2048 });
      expect(stored.exif).toBeUndefined();

      const detail = await get(`/tasting-logs/${logId}`).expect(200);
      expect(detail.body.photos).toEqual([res.body]);
    });

    it.each([
      [
        '이미지가 아닌 파일(확장자·타입 위조)',
        Buffer.from('<html><script>alert(1)</script></html>'),
        'evil.jpg',
      ],
      ['GIF', null, 'anim.gif'],
    ])(
      '%s 는 415이고 아무것도 저장하지 않는다',
      async (_, buffer, filename) => {
        const logId = await createLog();
        const file =
          buffer ??
          (await sharp({
            create: { width: 10, height: 10, channels: 3, background: '#000' },
          })
            .gif()
            .toBuffer());
        const res = await upload(logId, file, me, filename).expect(415);
        expect(res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
        expect(ctx.photosDisk.keys()).toEqual([]);
        expect(await photoRows()).toBe(0);
      },
    );

    it('10MB를 넘으면 413 FILE_TOO_LARGE', async () => {
      const logId = await createLog();
      const res = await upload(
        logId,
        Buffer.alloc(10 * 1024 * 1024 + 1),
      ).expect(413);
      expect(res.body.error.code).toBe('FILE_TOO_LARGE');
      expect(ctx.photosDisk.keys()).toEqual([]);
    });

    it('파일이 없으면 400', async () => {
      const logId = await createLog();
      const res = await upload(logId, null).expect(400);
      expect(res.body.error.details).toEqual([
        { field: 'file', message: '사진 파일을 첨부해주세요.' },
      ]);
    });

    it('다른 사용자의 평가에는 올릴 수 없고 파일도 남지 않는다', async () => {
      const theirs = await createLog(other);
      await upload(theirs, photo).expect(404);
      await upload(randomUUID(), photo).expect(404);
      expect(ctx.photosDisk.keys()).toEqual([]);
    });

    it('평가당 5장까지, 동시 업로드도 한도를 넘지 않고 초과분 파일은 지운다', async () => {
      const logId = await createLog();
      const small = await jpeg(400, 300);
      const results = await Promise.all(
        Array.from({ length: 7 }, () => upload(logId, small)),
      );
      expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
        201, 201, 201, 201, 201, 422, 422,
      ]);
      expect(results.find((r) => r.status === 422)?.body.error.code).toBe(
        'PHOTO_LIMIT_EXCEEDED',
      );
      expect(await photoRows()).toBe(5);
      expect(ctx.photosDisk.keys()).toHaveLength(10);
    });

    it('다른 출처의 업로드는 403', async () => {
      const logId = await createLog();
      await request(server())
        .post(`/api/v1/tasting-logs/${logId}/photos`)
        .set('Cookie', me.cookie)
        .set('Origin', 'https://evil.com')
        .attach('file', photo, 'photo.jpg')
        .expect(403);
    });
  });

  describe('조회', () => {
    it('소유자에게만 WebP로 스트리밍하고 공유 캐시에는 남기지 않는다', async () => {
      const logId = await createLog();
      const { body } = await upload(logId, photo).expect(201);

      const full = await get(`/photos/${body.id}`).expect(200);
      expect(full.headers['content-type']).toBe('image/webp');
      expect(full.headers['cache-control']).toBe('private, max-age=86400');
      expect(full.headers['x-content-type-options']).toBe('nosniff');
      expect((await sharp(full.body as Buffer).metadata()).width).toBe(2048);

      const thumb = await get(`/photos/${body.id}?size=thumb`).expect(200);
      expect((await sharp(thumb.body as Buffer).metadata()).width).toBe(400);

      await get(`/photos/${body.id}`, other).expect(404);
      await request(server()).get(`/api/v1/photos/${body.id}`).expect(401);
      await get(`/photos/${body.id}?size=huge`).expect(400);
      await get('/photos/not-a-uuid').expect(404);
    });

    it('DB에는 있지만 파일이 없으면 404', async () => {
      const logId = await createLog();
      const { body } = await upload(logId, photo).expect(201);
      ctx.photosDisk.clear();
      await get(`/photos/${body.id}`).expect(404);
    });
  });

  describe('순서 변경·삭제', () => {
    it('사진 전체를 한 번씩 보내면 순서를 바꾼다', async () => {
      const logId = await createLog();
      const small = await jpeg(400, 300);
      const a = (await upload(logId, small).expect(201)).body.id as string;
      const b = (await upload(logId, small).expect(201)).body.id as string;
      const c = (await upload(logId, small).expect(201)).body.id as string;

      const res = await send('patch', `/tasting-logs/${logId}/photos/order`, {
        photoIds: [c, a, b],
      }).expect(200);
      expect(res.body.items.map((p: { id: string }) => p.id)).toEqual([
        c,
        a,
        b,
      ]);
      const detail = await get(`/tasting-logs/${logId}`).expect(200);
      expect(detail.body.photos.map((p: { id: string }) => p.id)).toEqual([
        c,
        a,
        b,
      ]);

      for (const photoIds of [
        [c, a],
        [c, a, b, b],
        [c, a, randomUUID()],
      ]) {
        await send('patch', `/tasting-logs/${logId}/photos/order`, {
          photoIds,
        }).expect(400);
      }
      const theirLog = await createLog(other);
      await send('patch', `/tasting-logs/${theirLog}/photos/order`, {
        photoIds: [],
      }).expect(404);
    });

    it('사진을 지우면 행과 파일이 함께 사라진다', async () => {
      const logId = await createLog();
      const { body } = await upload(logId, photo).expect(201);
      await send(
        'delete',
        `/tasting-logs/${logId}/photos/${body.id}`,
        undefined,
        other,
      ).expect(404);
      await send('delete', `/tasting-logs/${logId}/photos/${body.id}`).expect(
        204,
      );
      expect(await photoRows()).toBe(0);
      expect(ctx.photosDisk.keys()).toEqual([]);
      await send('delete', `/tasting-logs/${logId}/photos/${body.id}`).expect(
        404,
      );
    });

    it('평가를 지우면 그 평가의 사진 파일만 지운다', async () => {
      const keep = await createLog();
      const remove = await createLog();
      await upload(keep, photo).expect(201);
      await upload(remove, photo).expect(201);

      await send('delete', `/tasting-logs/${remove}`).expect(204);
      const keys = ctx.photosDisk.keys();
      expect(keys).toHaveLength(2);
      expect(keys.every((key) => key.includes(`/logs/${keep}/`))).toBe(true);
    });

    it('회원 탈퇴 시 그 사용자의 사진 파일을 모두 지운다', async () => {
      await upload(await createLog(), photo).expect(201);
      await upload(await createLog(other), photo, other).expect(201);

      await send('delete', '/auth/me').expect(204);
      const keys = ctx.photosDisk.keys();
      expect(keys).toHaveLength(2);
      expect(
        keys.every((key) => key.startsWith(`users/${other.userId}/`)),
      ).toBe(true);
    });
  });
});

describe('Photos 업로드 제한 (e2e)', () => {
  it('평가 작성·사진 업로드는 IP당 분당 한도를 넘으면 429', async () => {
    const db = await createTestDataSource();
    const { app } = await createTestApp({ env: { RATE_LIMIT_PER_MINUTE: 2 } });
    try {
      await resetUserData(db);
      const me = await createUserWithSession(db);
      const post = () =>
        request(app.getHttpServer())
          .post('/api/v1/tasting-logs')
          .set('Cookie', me.cookie)
          .set('Origin', TEST_WEB_ORIGIN)
          .send({
            clientRequestId: randomUUID(),
            categoryCode: 'milk',
            product: { name: '제한 우유' },
            rating: 3,
          });
      const logId = (
        (await post().expect(201)).body as { tastingLog: { id: string } }
      ).tastingLog.id;
      await post().expect(201);
      const limited = await post().expect(429);
      expect(limited.body.error.code).toBe('RATE_LIMITED');

      const small = await jpeg(100, 100);
      const upload = () =>
        request(app.getHttpServer())
          .post(`/api/v1/tasting-logs/${logId}/photos`)
          .set('Cookie', me.cookie)
          .set('Origin', TEST_WEB_ORIGIN)
          .attach('file', small, 'p.jpg');
      await upload().expect(201);
      await upload().expect(201);
      await upload().expect(429);
    } finally {
      await app.close();
      await db.destroy();
    }
  });
});
