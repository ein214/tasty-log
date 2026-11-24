import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * MVP 전체 스키마 — docs/02-database.md
 *
 * 무결성 규칙은 가능한 한 DB 제약으로 강제한다(애플리케이션 검증과 이중화).
 * - 소유자 일치: tasting_logs → products, photos → tasting_logs 는 (id, user_id) 복합 FK
 * - 중복 방지: 제품 정규화 키, 평가 client_request_id, 업적 지급, 세부 항목 값
 * - 삭제: users 삭제 시 모든 개인 데이터 CASCADE. 평가 → 제품 FK는 NO ACTION이라
 *   한 문장 안의 연쇄 삭제는 허용하고 단독 제품 삭제는 막는다.
 */
export class InitialSchema1764000001000 implements MigrationInterface {
  name = 'InitialSchema1764000001000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 로그인은 카카오 전용이라 이메일·비밀번호를 저장하지 않는다 (D-03)
    await queryRunner.query(`
      CREATE TABLE users (
        id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
        nickname   varchar(30) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT ck_users_nickname CHECK (nickname = btrim(nickname) AND char_length(nickname) >= 1)
      )`);

    await queryRunner.query(`
      CREATE TABLE auth_identities (
        id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id          uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        provider         varchar(20) NOT NULL,
        provider_user_id varchar(64) NOT NULL,
        created_at       timestamptz NOT NULL DEFAULT now(),
        last_login_at    timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_auth_identities_provider_user UNIQUE (provider, provider_user_id),
        CONSTRAINT uq_auth_identities_user_provider UNIQUE (user_id, provider),
        CONSTRAINT ck_auth_identities_provider CHECK (provider IN ('kakao')),
        CONSTRAINT ck_auth_identities_provider_user_id CHECK (char_length(provider_user_id) >= 1)
      )`);

    await queryRunner.query(`
      CREATE TABLE sessions (
        id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id          uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        token_hash       char(64)    NOT NULL,
        authenticated_at timestamptz NOT NULL DEFAULT now(),
        expires_at       timestamptz NOT NULL,
        last_used_at     timestamptz NOT NULL DEFAULT now(),
        created_at       timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_sessions_token_hash UNIQUE (token_hash)
      )`);
    await queryRunner.query(
      'CREATE INDEX ix_sessions_user_id ON sessions (user_id)',
    );
    await queryRunner.query(
      'CREATE INDEX ix_sessions_expires_at ON sessions (expires_at)',
    );

    await queryRunner.query(`
      CREATE TABLE categories (
        id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
        code          varchar(30) NOT NULL,
        name          varchar(50) NOT NULL,
        icon          varchar(50) NOT NULL,
        is_active     boolean     NOT NULL DEFAULT false,
        display_order smallint    NOT NULL DEFAULT 0,
        created_at    timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_categories_code UNIQUE (code),
        CONSTRAINT ck_categories_code CHECK (code ~ '^[a-z][a-z0-9_]*$')
      )`);

    await queryRunner.query(`
      CREATE TABLE attribute_definitions (
        id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
        category_id   uuid        NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
        code          varchar(30) NOT NULL,
        label         varchar(50) NOT NULL,
        min_value     smallint    NOT NULL,
        max_value     smallint    NOT NULL,
        display_order smallint    NOT NULL DEFAULT 0,
        is_active     boolean     NOT NULL DEFAULT true,
        CONSTRAINT uq_attribute_definitions_category_code UNIQUE (category_id, code),
        CONSTRAINT ck_attribute_definitions_code CHECK (code ~ '^[a-z][a-z0-9_]*$'),
        CONSTRAINT ck_attribute_definitions_range CHECK (min_value < max_value)
      )`);

    await queryRunner.query(`
      CREATE TABLE products (
        id                  uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id             uuid         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        category_id         uuid         NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
        name                varchar(100) NOT NULL,
        normalized_name     text         NOT NULL,
        brand               varchar(50),
        normalized_brand    text         NOT NULL DEFAULT '',
        origin_country_code char(2),
        created_at          timestamptz  NOT NULL DEFAULT now(),
        updated_at          timestamptz  NOT NULL DEFAULT now(),
        CONSTRAINT uq_products_identity UNIQUE (user_id, category_id, normalized_name, normalized_brand),
        CONSTRAINT uq_products_id_user UNIQUE (id, user_id),
        CONSTRAINT ck_products_name CHECK (name = btrim(name) AND char_length(name) >= 1),
        CONSTRAINT ck_products_normalized_name CHECK (char_length(normalized_name) >= 1),
        CONSTRAINT ck_products_brand CHECK (brand IS NULL OR (brand = btrim(brand) AND char_length(brand) >= 1)),
        CONSTRAINT ck_products_origin_country CHECK (origin_country_code ~ '^[A-Z]{2}$')
      )`);
    await queryRunner.query(
      'CREATE INDEX ix_products_user_category ON products (user_id, category_id)',
    );
    await queryRunner.query(
      'CREATE INDEX ix_products_category_id ON products (category_id)',
    );
    await queryRunner.query(
      'CREATE INDEX ix_products_normalized_name_trgm ON products USING gin (normalized_name gin_trgm_ops)',
    );
    await queryRunner.query(
      'CREATE INDEX ix_products_normalized_brand_trgm ON products USING gin (normalized_brand gin_trgm_ops)',
    );

    await queryRunner.query(`
      CREATE TABLE tasting_logs (
        id                    uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id               uuid         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        product_id            uuid         NOT NULL,
        client_request_id     uuid         NOT NULL,
        rating                numeric(2,1) NOT NULL,
        review_text           text,
        purchase_country_code char(2),
        purchase_place        varchar(100),
        price_amount          integer,
        currency_code         char(3),
        tasted_at             timestamptz  NOT NULL,
        created_at            timestamptz  NOT NULL DEFAULT now(),
        updated_at            timestamptz  NOT NULL DEFAULT now(),
        CONSTRAINT fk_tasting_logs_product_owner FOREIGN KEY (product_id, user_id)
          REFERENCES products (id, user_id) ON DELETE NO ACTION,
        CONSTRAINT uq_tasting_logs_client_request UNIQUE (user_id, client_request_id),
        CONSTRAINT uq_tasting_logs_id_user UNIQUE (id, user_id),
        CONSTRAINT ck_tasting_logs_rating CHECK (rating BETWEEN 0.5 AND 5.0 AND rating * 2 = trunc(rating * 2)),
        CONSTRAINT ck_tasting_logs_review_text CHECK (char_length(review_text) <= 1000),
        CONSTRAINT ck_tasting_logs_purchase_country CHECK (purchase_country_code ~ '^[A-Z]{2}$'),
        CONSTRAINT ck_tasting_logs_purchase_place CHECK (purchase_place = btrim(purchase_place) AND char_length(purchase_place) >= 1),
        CONSTRAINT ck_tasting_logs_price CHECK (price_amount >= 0),
        CONSTRAINT ck_tasting_logs_currency CHECK (currency_code ~ '^[A-Z]{3}$'),
        CONSTRAINT ck_tasting_logs_price_currency CHECK ((price_amount IS NULL) = (currency_code IS NULL))
      )`);
    await queryRunner.query(
      'CREATE INDEX ix_tasting_logs_user_recent ON tasting_logs (user_id, tasted_at DESC, created_at DESC, id DESC)',
    );
    await queryRunner.query(
      'CREATE INDEX ix_tasting_logs_user_rating ON tasting_logs (user_id, rating)',
    );
    await queryRunner.query(
      'CREATE INDEX ix_tasting_logs_user_product_recent ON tasting_logs (user_id, product_id, tasted_at DESC, created_at DESC, id DESC)',
    );
    await queryRunner.query(
      'CREATE INDEX ix_tasting_logs_user_country ON tasting_logs (user_id, purchase_country_code)',
    );

    await queryRunner.query(`
      CREATE TABLE tasting_attribute_values (
        id                      uuid     PRIMARY KEY DEFAULT gen_random_uuid(),
        tasting_log_id          uuid     NOT NULL REFERENCES tasting_logs (id) ON DELETE CASCADE,
        attribute_definition_id uuid     NOT NULL REFERENCES attribute_definitions (id) ON DELETE RESTRICT,
        value                   smallint NOT NULL,
        CONSTRAINT uq_tasting_attribute_values UNIQUE (tasting_log_id, attribute_definition_id),
        CONSTRAINT ck_tasting_attribute_values_value CHECK (value BETWEEN 1 AND 5)
      )`);
    await queryRunner.query(
      'CREATE INDEX ix_tasting_attribute_values_definition ON tasting_attribute_values (attribute_definition_id)',
    );

    await queryRunner.query(`
      CREATE TABLE photos (
        id                    uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
        tasting_log_id        uuid         NOT NULL,
        user_id               uuid         NOT NULL,
        storage_key           varchar(255) NOT NULL,
        thumbnail_storage_key varchar(255) NOT NULL,
        mime_type             varchar(50)  NOT NULL,
        width                 integer      NOT NULL,
        height                integer      NOT NULL,
        byte_size             integer      NOT NULL,
        sort_order            smallint     NOT NULL DEFAULT 0,
        created_at            timestamptz  NOT NULL DEFAULT now(),
        CONSTRAINT fk_photos_tasting_log_owner FOREIGN KEY (tasting_log_id, user_id)
          REFERENCES tasting_logs (id, user_id) ON DELETE CASCADE,
        CONSTRAINT uq_photos_storage_key UNIQUE (storage_key),
        CONSTRAINT uq_photos_thumbnail_storage_key UNIQUE (thumbnail_storage_key),
        CONSTRAINT ck_photos_dimensions CHECK (width > 0 AND height > 0 AND byte_size > 0),
        CONSTRAINT ck_photos_sort_order CHECK (sort_order >= 0)
      )`);
    await queryRunner.query(
      'CREATE INDEX ix_photos_tasting_log_order ON photos (tasting_log_id, sort_order)',
    );
    await queryRunner.query(
      'CREATE INDEX ix_photos_user_id ON photos (user_id)',
    );

    await queryRunner.query(`
      CREATE TABLE achievements (
        id               uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
        code             varchar(50)  NOT NULL,
        name             varchar(50)  NOT NULL,
        description      varchar(200) NOT NULL,
        icon             varchar(50)  NOT NULL,
        condition_type   varchar(50)  NOT NULL,
        condition_params jsonb        NOT NULL DEFAULT '{}'::jsonb,
        target_value     integer      NOT NULL,
        display_order    smallint     NOT NULL DEFAULT 0,
        created_at       timestamptz  NOT NULL DEFAULT now(),
        CONSTRAINT uq_achievements_code UNIQUE (code),
        CONSTRAINT ck_achievements_target CHECK (target_value > 0),
        CONSTRAINT ck_achievements_params CHECK (jsonb_typeof(condition_params) = 'object')
      )`);

    await queryRunner.query(`
      CREATE TABLE user_achievements (
        id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id        uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        achievement_id uuid        NOT NULL REFERENCES achievements (id) ON DELETE RESTRICT,
        unlocked_at    timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_user_achievements UNIQUE (user_id, achievement_id)
      )`);
    await queryRunner.query(
      'CREATE INDEX ix_user_achievements_achievement_id ON user_achievements (achievement_id)',
    );

    await queryRunner.query(`
      CREATE TABLE article_drafts (
        id               uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id          uuid         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        title            varchar(200) NOT NULL,
        article_type     varchar(20)  NOT NULL,
        content_markdown text         NOT NULL DEFAULT '',
        created_at       timestamptz  NOT NULL DEFAULT now(),
        updated_at       timestamptz  NOT NULL DEFAULT now(),
        CONSTRAINT ck_article_drafts_type CHECK (article_type IN ('travel', 'ranking', 'comparison')),
        CONSTRAINT ck_article_drafts_content CHECK (char_length(content_markdown) <= 50000)
      )`);
    await queryRunner.query(
      'CREATE INDEX ix_article_drafts_user_updated ON article_drafts (user_id, updated_at DESC)',
    );

    await queryRunner.query(`
      CREATE TABLE article_draft_sources (
        article_draft_id uuid     NOT NULL REFERENCES article_drafts (id) ON DELETE CASCADE,
        tasting_log_id   uuid     NOT NULL REFERENCES tasting_logs (id) ON DELETE CASCADE,
        sort_order       smallint NOT NULL DEFAULT 0,
        PRIMARY KEY (article_draft_id, tasting_log_id)
      )`);
    await queryRunner.query(
      'CREATE INDEX ix_article_draft_sources_tasting_log ON article_draft_sources (tasting_log_id)',
    );

    await queryRunner.query(`
      CREATE TABLE article_generation_requests (
        id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        status     varchar(20) NOT NULL,
        provider   varchar(50) NOT NULL,
        error_code varchar(50),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT ck_article_generation_requests_status CHECK (status IN ('succeeded', 'failed'))
      )`);
    await queryRunner.query(
      'CREATE INDEX ix_article_generation_requests_user_created ON article_generation_requests (user_id, created_at)',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of [
      'article_generation_requests',
      'article_draft_sources',
      'article_drafts',
      'user_achievements',
      'achievements',
      'photos',
      'tasting_attribute_values',
      'tasting_logs',
      'products',
      'attribute_definitions',
      'categories',
      'sessions',
      'auth_identities',
      'users',
    ]) {
      await queryRunner.query(`DROP TABLE ${table}`);
    }
  }
}
