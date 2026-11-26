import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { normalizeBrand, normalizeProductText } from '@tasty-log/shared';
import { DataSource, type EntityManager } from 'typeorm';
import { AppException } from '../../common/errors/app.exception.js';
import { type Page, pageOffset } from '../../common/pagination/pagination.js';
import { escapeLike, representativeOrderSql } from '../../database/sql.js';
import { CategoriesService } from '../categories/categories.service.js';

export interface ProductSummary {
  id: string;
  name: string;
  brand: string | null;
  originCountryCode: string | null;
  category: { code: string; name: string };
  tastingLogCount: number;
  /** 대표 평가(가장 최근) 요약. 평가가 없으면 null */
  latestTastingLog: { id: string; rating: number; tastedAt: string } | null;
  createdAt: string;
}

export interface ProductHistoryItem {
  id: string;
  rating: number;
  reviewText: string | null;
  tastedAt: string;
  purchaseCountryCode: string | null;
  createdAt: string;
}

export interface ProductDetail {
  product: ProductSummary;
  /** 대표 평가 순서(최신순) */
  tastingLogs: ProductHistoryItem[];
  representativeTastingLogId: string | null;
}

export interface ProductInput {
  categoryCode: string;
  name: string;
  brand?: string | null;
  originCountryCode?: string | null;
}

interface ProductRow {
  id: string;
  name: string;
  brand: string | null;
  origin_country_code: string | null;
  created_at: Date;
  category_code: string;
  category_name: string;
  tasting_log_count: number;
  latest_id: string | null;
  latest_rating: string | null;
  latest_tasted_at: Date | null;
}

/** 사용자 소유 확인 + 집계까지 한 번에. WHERE 절은 호출부가 붙인다 */
const PRODUCT_SELECT_SQL = `
  SELECT p.id, p.name, p.brand, p.origin_country_code, p.created_at,
         c.code AS category_code, c.name AS category_name,
         stats.tasting_log_count, latest.id AS latest_id,
         latest.rating AS latest_rating, latest.tasted_at AS latest_tasted_at
  FROM products p
  JOIN categories c ON c.id = p.category_id
  CROSS JOIN LATERAL (
    SELECT count(*)::int AS tasting_log_count
    FROM tasting_logs tl WHERE tl.product_id = p.id
  ) stats
  LEFT JOIN LATERAL (
    SELECT tl.id, tl.rating, tl.tasted_at
    FROM tasting_logs tl WHERE tl.product_id = p.id
    ORDER BY ${representativeOrderSql('tl')}
    LIMIT 1
  ) latest ON true`;

function toSummary(row: ProductRow): ProductSummary {
  return {
    id: row.id,
    name: row.name,
    brand: row.brand,
    originCountryCode: row.origin_country_code,
    category: { code: row.category_code, name: row.category_name },
    tastingLogCount: row.tasting_log_count,
    latestTastingLog:
      row.latest_id && row.latest_rating !== null && row.latest_tasted_at
        ? {
            id: row.latest_id,
            rating: Number(row.latest_rating),
            tastedAt: row.latest_tasted_at.toISOString(),
          }
        : null,
    createdAt: row.created_at.toISOString(),
  };
}

@Injectable()
export class ProductsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly categories: CategoriesService,
  ) {}

  /**
   * 내 제품 검색 (평가 작성 자동완성, FR-004).
   * 정렬: 제품명이 검색어로 시작하는 것 → 최근 평가한 것 → 최근 등록한 것.
   */
  async search(
    userId: string,
    query: {
      categoryCode?: string;
      q?: string | null;
      page: number;
      pageSize: number;
    },
  ): Promise<Page<ProductSummary>> {
    const normalizedQuery = query.q ? normalizeProductText(query.q) : '';
    const contains = normalizedQuery
      ? `%${escapeLike(normalizedQuery)}%`
      : null;
    const prefix = normalizedQuery ? `${escapeLike(normalizedQuery)}%` : null;
    const params = [userId, query.categoryCode ?? null, contains];
    const where = `
      WHERE p.user_id = $1
        AND ($2::text IS NULL OR c.code = $2)
        AND ($3::text IS NULL
             OR p.normalized_name LIKE $3 ESCAPE '\\'
             OR p.normalized_brand LIKE $3 ESCAPE '\\')`;

    const [rows, countRows] = await Promise.all([
      this.dataSource.query<ProductRow[]>(
        `${PRODUCT_SELECT_SQL} ${where}
         ORDER BY (CASE WHEN $4::text IS NOT NULL AND p.normalized_name LIKE $4 ESCAPE '\\' THEN 0 ELSE 1 END),
                  latest.tasted_at DESC NULLS LAST, p.created_at DESC, p.id
         LIMIT $5 OFFSET $6`,
        [...params, prefix, query.pageSize, pageOffset(query)],
      ),
      this.dataSource.query<{ total: number }[]>(
        `SELECT count(*)::int AS total
         FROM products p JOIN categories c ON c.id = p.category_id ${where}`,
        params,
      ),
    ]);

    return {
      items: rows.map(toSummary),
      page: query.page,
      pageSize: query.pageSize,
      total: countRows[0]?.total ?? 0,
    };
  }

  /**
   * 정규화 키가 같은 제품이 있으면 그 제품, 없으면 새로 만든다 (D-05).
   * 동시 요청은 유니크 제약 + ON CONFLICT DO NOTHING으로 하나만 생성된다.
   * 기존 제품의 표시명·브랜드·원산지는 바꾸지 않는다(다른 평가의 표시가 바뀌지 않도록).
   * 평가 작성(1.10)이 같은 트랜잭션에서 쓰도록 manager를 받는다.
   */
  async findOrCreate(
    userId: string,
    input: ProductInput,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<{ id: string; categoryId: string; created: boolean }> {
    const category = await this.categories.requireActiveByCode(
      input.categoryCode,
      manager,
    );
    const name = input.name.trim();
    const normalizedName = normalizeProductText(name);
    if (!normalizedName) {
      throw AppException.validation([
        { field: 'name', message: '제품명을 입력해주세요.' },
      ]);
    }
    const brand = input.brand?.trim() || null;
    const normalizedBrand = normalizeBrand(brand);

    const inserted = await manager.query<{ id: string }[]>(
      `INSERT INTO products
         (user_id, category_id, name, normalized_name, brand, normalized_brand, origin_country_code)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT ON CONSTRAINT uq_products_identity DO NOTHING
       RETURNING id`,
      [
        userId,
        category.id,
        name,
        normalizedName,
        brand,
        normalizedBrand,
        input.originCountryCode ?? null,
      ],
    );
    if (inserted[0]) {
      return { id: inserted[0].id, categoryId: category.id, created: true };
    }

    const existing = await manager.query<{ id: string }[]>(
      `SELECT id FROM products
       WHERE user_id = $1 AND category_id = $2 AND normalized_name = $3 AND normalized_brand = $4`,
      [userId, category.id, normalizedName, normalizedBrand],
    );
    if (!existing[0]) {
      // ON CONFLICT가 났는데 행이 없을 수는 없다 — 제약 정의가 바뀐 경우를 드러낸다
      throw new Error('제품 find-or-create 불일치');
    }
    return { id: existing[0].id, categoryId: category.id, created: false };
  }

  /** 내 제품 요약. 없거나 다른 사용자 것이면 null */
  async findSummary(
    userId: string,
    productId: string,
  ): Promise<ProductSummary | null> {
    const rows = await this.dataSource.query<ProductRow[]>(
      `${PRODUCT_SELECT_SQL} WHERE p.user_id = $1 AND p.id = $2`,
      [userId, productId],
    );
    return rows[0] ? toSummary(rows[0]) : null;
  }

  /** 제품 상세 + 평가 이력(최신순). 없거나 다른 사용자 것이면 404 */
  async getDetail(userId: string, productId: string): Promise<ProductDetail> {
    const product = await this.findSummary(userId, productId);
    if (!product) throw AppException.notFound();

    const logs = await this.dataSource.query<
      {
        id: string;
        rating: string;
        review_text: string | null;
        tasted_at: Date;
        purchase_country_code: string | null;
        created_at: Date;
      }[]
    >(
      `SELECT id, rating, review_text, tasted_at, purchase_country_code, created_at
       FROM tasting_logs
       WHERE user_id = $1 AND product_id = $2
       ORDER BY ${representativeOrderSql()}`,
      [userId, productId],
    );

    const tastingLogs = logs.map((log) => ({
      id: log.id,
      rating: Number(log.rating),
      reviewText: log.review_text,
      tastedAt: log.tasted_at.toISOString(),
      purchaseCountryCode: log.purchase_country_code,
      createdAt: log.created_at.toISOString(),
    }));
    return {
      product,
      tastingLogs,
      representativeTastingLogId: tastingLogs[0]?.id ?? null,
    };
  }
}
