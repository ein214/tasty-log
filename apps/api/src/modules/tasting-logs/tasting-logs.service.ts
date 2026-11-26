import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import { AppException } from '../../common/errors/app.exception.js';
import type { ErrorDetail } from '../../common/errors/error-response.js';
import { type Page, pageOffset } from '../../common/pagination/pagination.js';
import { representativeOrderSql } from '../../database/sql.js';
import { CategoriesService } from '../categories/categories.service.js';
import { ProductsService } from '../products/products.service.js';
import type {
  CreateTastingLogDto,
  ListTastingLogsQueryDto,
  UpdateTastingLogDto,
} from './dto/tasting-log.dto.js';
import {
  type AttributeDefinitionLike,
  checkAttributes,
  checkPrice,
  checkTastedAt,
} from './tasting-log-rules.js';

export interface TastingLogDetail {
  id: string;
  product: {
    id: string;
    name: string;
    brand: string | null;
    category: { code: string; name: string };
  };
  rating: number;
  reviewText: string | null;
  tastedAt: string;
  purchaseCountryCode: string | null;
  purchasePlace: string | null;
  priceAmount: number | null;
  currencyCode: string | null;
  attributes: {
    code: string;
    label: string;
    value: number;
    minValue: number;
    maxValue: number;
  }[];
  photos: {
    id: string;
    thumbnailUrl: string;
    url: string;
    width: number;
    height: number;
  }[];
  /** 랭킹 대표 평가(제품별 가장 최근 평가) 여부 */
  isRepresentative: boolean;
  createdAt: string;
  updatedAt: string;
}

interface ResolvedProduct {
  id: string;
  categoryId: string;
  categoryActive: boolean;
}

type ProductSelection = Pick<
  CreateTastingLogDto,
  'categoryCode' | 'product' | 'productId'
>;

/** 같은 clientRequestId가 동시에 들어와 다른 요청이 먼저 저장한 경우 (트랜잭션 롤백용) */
class ConcurrentReplay extends Error {}

function validationFailed(details: ErrorDetail[]): AppException {
  return new AppException(
    HttpStatus.BAD_REQUEST,
    'VALIDATION_FAILED',
    '입력값을 확인해주세요.',
    details,
  );
}

function invalidAttribute(details: ErrorDetail[]): AppException {
  return new AppException(
    HttpStatus.BAD_REQUEST,
    'INVALID_ATTRIBUTE',
    '세부 평가 항목을 확인해주세요.',
    details,
  );
}

function categoryInactive(): AppException {
  return new AppException(
    HttpStatus.BAD_REQUEST,
    'CATEGORY_INACTIVE',
    '아직 기록할 수 없는 카테고리예요.',
  );
}

@Injectable()
export class TastingLogsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly products: ProductsService,
    private readonly categories: CategoriesService,
  ) {}

  /**
   * 평가 작성 (FR-003). 제품 find-or-create와 세부 값 저장을 한 트랜잭션으로 처리한다.
   * 같은 clientRequestId 재요청은 새로 만들지 않고 기존 평가를 돌려준다(created=false).
   */
  async create(
    userId: string,
    dto: CreateTastingLogDto,
    now = new Date(),
  ): Promise<{ tastingLog: TastingLogDetail; created: boolean }> {
    const replayed = await this.findByClientRequestId(
      userId,
      dto.clientRequestId,
    );
    if (replayed)
      return { tastingLog: await this.get(userId, replayed), created: false };

    const tastedAt = dto.tastedAt ? new Date(dto.tastedAt) : now;
    const price = {
      priceAmount: dto.priceAmount ?? null,
      currencyCode: dto.currencyCode ?? null,
    };
    const details = [...checkTastedAt(tastedAt, now), ...checkPrice(price)];
    if (details.length) throw validationFailed(details);

    let id: string;
    try {
      id = await this.dataSource.transaction(async (manager) => {
        const product = await this.resolveProduct(userId, dto, manager, true);
        const values = await this.resolveAttributes(
          product,
          dto.attributes ?? [],
          manager,
        );

        const inserted = await manager.query<{ id: string }[]>(
          `INSERT INTO tasting_logs
             (user_id, product_id, client_request_id, rating, review_text, tasted_at,
              purchase_country_code, purchase_place, price_amount, currency_code)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           ON CONFLICT ON CONSTRAINT uq_tasting_logs_client_request DO NOTHING
           RETURNING id`,
          [
            userId,
            product.id,
            dto.clientRequestId,
            dto.rating,
            dto.reviewText ?? null,
            tastedAt,
            dto.purchaseCountryCode ?? null,
            dto.purchasePlace ?? null,
            price.priceAmount,
            price.currencyCode,
          ],
        );
        const logId = inserted[0]?.id;
        if (!logId) throw new ConcurrentReplay();
        await this.insertAttributeValues(logId, values, manager);
        return logId;
      });
    } catch (error) {
      if (!(error instanceof ConcurrentReplay)) throw error;
      const existing = await this.findByClientRequestId(
        userId,
        dto.clientRequestId,
      );
      if (!existing) throw error;
      return { tastingLog: await this.get(userId, existing), created: false };
    }

    return { tastingLog: await this.get(userId, id), created: true };
  }

  /**
   * 평가 수정. 보낸 필드만 바꾸고, null은 선택 항목 지우기다.
   * attributes를 보내면 세부 값 전체를 교체한다(빈 배열 = 세부 평가 제거).
   */
  async update(
    userId: string,
    id: string,
    dto: UpdateTastingLogDto,
    now = new Date(),
  ): Promise<TastingLogDetail> {
    await this.dataSource.transaction(async (manager) => {
      const [current] = await manager.query<
        {
          product_id: string;
          category_id: string;
          category_active: boolean;
          price_amount: number | null;
          currency_code: string | null;
          attribute_count: number;
        }[]
      >(
        `SELECT tl.product_id, p.category_id, c.is_active AS category_active,
                tl.price_amount, tl.currency_code,
                (SELECT count(*)::int FROM tasting_attribute_values v WHERE v.tasting_log_id = tl.id)
                  AS attribute_count
         FROM tasting_logs tl
         JOIN products p ON p.id = tl.product_id
         JOIN categories c ON c.id = p.category_id
         WHERE tl.id = $1 AND tl.user_id = $2
         FOR UPDATE OF tl`,
        [id, userId],
      );
      if (!current) throw AppException.notFound();

      const details: ErrorDetail[] = [];
      if (dto.tastedAt !== undefined) {
        details.push(...checkTastedAt(new Date(dto.tastedAt), now));
      }
      if (dto.priceAmount !== undefined || dto.currencyCode !== undefined) {
        details.push(
          ...checkPrice({
            priceAmount:
              dto.priceAmount === undefined
                ? current.price_amount
                : dto.priceAmount,
            currencyCode:
              dto.currencyCode === undefined
                ? current.currency_code
                : dto.currencyCode,
          }),
        );
      }
      if (details.length) throw validationFailed(details);

      const changesProduct =
        dto.product !== undefined || dto.productId !== undefined;
      const product: ResolvedProduct = changesProduct
        ? await this.resolveProduct(userId, dto, manager, false)
        : {
            id: current.product_id,
            categoryId: current.category_id,
            categoryActive: current.category_active,
          };

      if (
        product.categoryId !== current.category_id &&
        dto.attributes === undefined &&
        current.attribute_count > 0
      ) {
        throw invalidAttribute([
          {
            field: 'attributes',
            message: '카테고리가 바뀌어 세부 평가를 다시 입력해주세요.',
          },
        ]);
      }

      if (dto.attributes !== undefined) {
        const values = await this.resolveAttributes(
          product,
          dto.attributes,
          manager,
        );
        await manager.query(
          'DELETE FROM tasting_attribute_values WHERE tasting_log_id = $1',
          [id],
        );
        await this.insertAttributeValues(id, values, manager);
      }

      const columns: Record<string, unknown> = {
        product_id: changesProduct ? product.id : undefined,
        rating: dto.rating,
        review_text: dto.reviewText,
        tasted_at:
          dto.tastedAt === undefined ? undefined : new Date(dto.tastedAt),
        purchase_country_code: dto.purchaseCountryCode,
        purchase_place: dto.purchasePlace,
        price_amount: dto.priceAmount,
        currency_code: dto.currencyCode,
      };
      const entries = Object.entries(columns).filter(
        ([, value]) => value !== undefined,
      );
      const assignments = entries.map(
        ([column], index) => `${column} = $${index + 3}`,
      );
      await manager.query(
        `UPDATE tasting_logs SET ${[...assignments, 'updated_at = now()'].join(', ')}
         WHERE id = $1 AND user_id = $2`,
        [id, userId, ...entries.map(([, value]) => value)],
      );
    });

    return this.get(userId, id);
  }

  /**
   * 평가 삭제. 세부 값·사진 행·초안 출처 연결은 CASCADE로 함께 지워지고,
   * 제품과 초안 본문은 남는다 (docs/02-database.md 삭제 정책).
   */
  async remove(userId: string, id: string): Promise<void> {
    // TODO(1.11): 삭제 전 사진 storage key 수집 → 커밋 후 스토리지 객체 삭제
    const deleted = await this.dataSource.query<[{ id: string }[], number]>(
      'DELETE FROM tasting_logs WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, userId],
    );
    if (deleted[1] === 0) throw AppException.notFound();
  }

  async get(userId: string, id: string): Promise<TastingLogDetail> {
    const [detail] = await this.loadDetails(userId, [id]);
    if (!detail) throw AppException.notFound();
    return detail;
  }

  /** 기본 목록 (최신순). 국가·평점·검색 필터와 정렬 옵션은 Phase 2.1 */
  async list(
    userId: string,
    query: ListTastingLogsQueryDto,
  ): Promise<Page<TastingLogDetail>> {
    const params = [
      userId,
      query.categoryCode ?? null,
      query.productId ?? null,
    ];
    const where = `
      WHERE tl.user_id = $1
        AND ($2::text IS NULL OR c.code = $2)
        AND ($3::uuid IS NULL OR tl.product_id = $3)`;
    const from = `
      FROM tasting_logs tl
      JOIN products p ON p.id = tl.product_id
      JOIN categories c ON c.id = p.category_id`;

    const [rows, countRows] = await Promise.all([
      this.dataSource.query<{ id: string }[]>(
        `SELECT tl.id ${from} ${where}
         ORDER BY ${representativeOrderSql('tl')}
         LIMIT $4 OFFSET $5`,
        [...params, query.pageSize, pageOffset(query)],
      ),
      this.dataSource.query<{ total: number }[]>(
        `SELECT count(*)::int AS total ${from} ${where}`,
        params,
      ),
    ]);

    return {
      items: await this.loadDetails(
        userId,
        rows.map((row) => row.id),
      ),
      page: query.page,
      pageSize: query.pageSize,
      total: countRows[0]?.total ?? 0,
    };
  }

  private async findByClientRequestId(
    userId: string,
    clientRequestId: string,
  ): Promise<string | null> {
    const rows = await this.dataSource.query<{ id: string }[]>(
      'SELECT id FROM tasting_logs WHERE user_id = $1 AND client_request_id = $2',
      [userId, clientRequestId],
    );
    return rows[0]?.id ?? null;
  }

  /**
   * product(새 제품 또는 찾기) / productId(재평가) 중 하나로 평가 대상 제품을 정한다.
   * 새 입력이므로 비활성 카테고리는 거부한다.
   */
  private async resolveProduct(
    userId: string,
    selection: ProductSelection,
    manager: EntityManager,
    required: boolean,
  ): Promise<ResolvedProduct> {
    if (selection.product !== undefined && selection.productId !== undefined) {
      throw validationFailed([
        {
          field: 'productId',
          message: '제품 정보와 제품 ID 중 하나만 보내주세요.',
        },
      ]);
    }

    if (selection.productId !== undefined) {
      const [row] = await manager.query<
        {
          id: string;
          category_id: string;
          category_code: string;
          is_active: boolean;
        }[]
      >(
        `SELECT p.id, p.category_id, c.code AS category_code, c.is_active
         FROM products p JOIN categories c ON c.id = p.category_id
         WHERE p.id = $1 AND p.user_id = $2`,
        [selection.productId, userId],
      );
      if (!row) throw AppException.notFound('제품을 찾을 수 없어요.');
      if (
        selection.categoryCode !== undefined &&
        selection.categoryCode !== row.category_code
      ) {
        throw validationFailed([
          { field: 'categoryCode', message: '제품의 카테고리와 달라요.' },
        ]);
      }
      if (!row.is_active) throw categoryInactive();
      return { id: row.id, categoryId: row.category_id, categoryActive: true };
    }

    if (selection.product !== undefined) {
      if (selection.categoryCode === undefined) {
        throw validationFailed([
          { field: 'categoryCode', message: '카테고리를 선택해주세요.' },
        ]);
      }
      const { id } = await this.products.findOrCreate(
        userId,
        {
          categoryCode: selection.categoryCode,
          name: selection.product.name,
          brand: selection.product.brand,
          originCountryCode: selection.product.originCountryCode,
        },
        manager,
      );
      const category = await this.categories.findByCode(
        selection.categoryCode,
        manager,
      );
      return { id, categoryId: category!.id, categoryActive: true };
    }

    if (required) {
      throw validationFailed([
        { field: 'product', message: '제품 정보를 입력해주세요.' },
      ]);
    }
    throw new Error('resolveProduct: 제품 변경 없이 호출됨');
  }

  private async resolveAttributes(
    product: ResolvedProduct,
    inputs: { code: string; value: number }[],
    manager: EntityManager,
  ): Promise<{ definitionId: string; value: number }[]> {
    if (inputs.length === 0) return [];
    if (!product.categoryActive) throw categoryInactive();
    const definitions = await manager.query<AttributeDefinitionLike[]>(
      `SELECT id, code, min_value AS "minValue", max_value AS "maxValue"
       FROM attribute_definitions
       WHERE category_id = $1 AND is_active`,
      [product.categoryId],
    );
    const result = checkAttributes(inputs, definitions);
    if (!result.ok) throw invalidAttribute(result.details);
    return result.values;
  }

  private async insertAttributeValues(
    tastingLogId: string,
    values: { definitionId: string; value: number }[],
    manager: EntityManager,
  ): Promise<void> {
    if (values.length === 0) return;
    await manager.query(
      `INSERT INTO tasting_attribute_values (tasting_log_id, attribute_definition_id, value)
       SELECT $1, definition_id, value
       FROM unnest($2::uuid[], $3::smallint[]) AS t(definition_id, value)`,
      [
        tastingLogId,
        values.map((v) => v.definitionId),
        values.map((v) => v.value),
      ],
    );
  }

  /** 상세 응답 구성. ids 순서를 유지하고, 다른 사용자의 평가는 빠진다. */
  private async loadDetails(
    userId: string,
    ids: string[],
  ): Promise<TastingLogDetail[]> {
    if (ids.length === 0) return [];

    const [logs, attributes, photos] = await Promise.all([
      this.dataSource.query<
        {
          id: string;
          product_id: string;
          product_name: string;
          product_brand: string | null;
          category_code: string;
          category_name: string;
          rating: string;
          review_text: string | null;
          tasted_at: Date;
          purchase_country_code: string | null;
          purchase_place: string | null;
          price_amount: number | null;
          currency_code: string | null;
          is_representative: boolean;
          created_at: Date;
          updated_at: Date;
        }[]
      >(
        `SELECT tl.id, tl.product_id, p.name AS product_name, p.brand AS product_brand,
                c.code AS category_code, c.name AS category_name,
                tl.rating, tl.review_text, tl.tasted_at, tl.purchase_country_code,
                tl.purchase_place, tl.price_amount, tl.currency_code,
                tl.created_at, tl.updated_at,
                tl.id = (
                  SELECT r.id FROM tasting_logs r
                  WHERE r.user_id = tl.user_id AND r.product_id = tl.product_id
                  ORDER BY ${representativeOrderSql('r')}
                  LIMIT 1
                ) AS is_representative
         FROM tasting_logs tl
         JOIN products p ON p.id = tl.product_id
         JOIN categories c ON c.id = p.category_id
         WHERE tl.user_id = $1 AND tl.id = ANY($2::uuid[])`,
        [userId, ids],
      ),
      this.dataSource.query<
        {
          tasting_log_id: string;
          code: string;
          label: string;
          value: number;
          min_value: number;
          max_value: number;
        }[]
      >(
        `SELECT v.tasting_log_id, d.code, d.label, v.value, d.min_value, d.max_value
         FROM tasting_attribute_values v
         JOIN attribute_definitions d ON d.id = v.attribute_definition_id
         JOIN tasting_logs tl ON tl.id = v.tasting_log_id
         WHERE tl.user_id = $1 AND v.tasting_log_id = ANY($2::uuid[])
         ORDER BY d.display_order, d.code`,
        [userId, ids],
      ),
      this.dataSource.query<
        { id: string; tasting_log_id: string; width: number; height: number }[]
      >(
        `SELECT id, tasting_log_id, width, height
         FROM photos
         WHERE user_id = $1 AND tasting_log_id = ANY($2::uuid[])
         ORDER BY sort_order, created_at, id`,
        [userId, ids],
      ),
    ]);

    const byId = new Map<string, TastingLogDetail>(
      logs.map((log) => [
        log.id,
        {
          id: log.id,
          product: {
            id: log.product_id,
            name: log.product_name,
            brand: log.product_brand,
            category: { code: log.category_code, name: log.category_name },
          },
          rating: Number(log.rating),
          reviewText: log.review_text,
          tastedAt: log.tasted_at.toISOString(),
          purchaseCountryCode: log.purchase_country_code,
          purchasePlace: log.purchase_place,
          priceAmount: log.price_amount,
          currencyCode: log.currency_code,
          attributes: [],
          photos: [],
          isRepresentative: log.is_representative,
          createdAt: log.created_at.toISOString(),
          updatedAt: log.updated_at.toISOString(),
        },
      ]),
    );
    for (const attribute of attributes) {
      byId.get(attribute.tasting_log_id)?.attributes.push({
        code: attribute.code,
        label: attribute.label,
        value: attribute.value,
        minValue: attribute.min_value,
        maxValue: attribute.max_value,
      });
    }
    for (const photo of photos) {
      byId.get(photo.tasting_log_id)?.photos.push({
        id: photo.id,
        thumbnailUrl: `/api/v1/photos/${photo.id}?size=thumb`,
        url: `/api/v1/photos/${photo.id}`,
        width: photo.width,
        height: photo.height,
      });
    }
    return ids.flatMap((id) => {
      const detail = byId.get(id);
      return detail ? [detail] : [];
    });
  }
}
