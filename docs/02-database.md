# 02. 데이터베이스 설계 (ERD)

> 기준: PRD §11 논리 모델. 정규화·제약·인덱스를 검토해 물리 모델로 확정한다.
> DB: PostgreSQL 17 · ORM: TypeORM (마이그레이션만 사용, `synchronize: false`)

## 1. ERD

```mermaid
erDiagram
  users ||--o{ sessions : has
  users ||--|{ auth_identities : "signs in with"
  users ||--o{ products : owns
  users ||--o{ tasting_logs : writes
  users ||--o{ user_achievements : unlocks
  users ||--o{ article_drafts : owns
  users ||--o{ article_generation_requests : requests

  categories ||--o{ products : classifies
  categories ||--o{ attribute_definitions : defines

  products ||--o{ tasting_logs : "rated by"
  tasting_logs ||--o{ tasting_attribute_values : has
  attribute_definitions ||--o{ tasting_attribute_values : "measured by"
  tasting_logs ||--o{ photos : has

  achievements ||--o{ user_achievements : "granted as"

  article_drafts ||--o{ article_draft_sources : cites
  tasting_logs ||--o{ article_draft_sources : "cited by"

  users {
    uuid id PK
    varchar nickname
    timestamptz created_at
    timestamptz updated_at
  }
  auth_identities {
    uuid id PK
    uuid user_id FK
    varchar provider "kakao"
    varchar provider_user_id
    timestamptz created_at
    timestamptz last_login_at
  }
  sessions {
    uuid id PK
    uuid user_id FK
    char token_hash UK "SHA-256 hex"
    timestamptz authenticated_at "카카오 로그인 시각"
    timestamptz expires_at
    timestamptz last_used_at
    timestamptz created_at
  }
  categories {
    uuid id PK
    varchar code UK "milk, coffee ..."
    varchar name
    varchar icon
    boolean is_active
    smallint display_order
  }
  attribute_definitions {
    uuid id PK
    uuid category_id FK
    varchar code
    varchar label
    smallint min_value
    smallint max_value
    smallint display_order
    boolean is_active
  }
  products {
    uuid id PK
    uuid user_id FK "PRD createdBy"
    uuid category_id FK
    varchar name
    text normalized_name
    varchar brand
    text normalized_brand "'' if null"
    char origin_country_code "ISO 3166-1 a2"
    timestamptz created_at
    timestamptz updated_at
  }
  tasting_logs {
    uuid id PK
    uuid user_id FK
    uuid product_id FK
    uuid client_request_id "idempotency"
    numeric rating "2,1"
    text review_text
    char purchase_country_code
    varchar purchase_place
    integer price_amount "정수, 소수 없음"
    char currency_code "ISO 4217"
    timestamptz tasted_at
    timestamptz created_at
    timestamptz updated_at
  }
  tasting_attribute_values {
    uuid id PK
    uuid tasting_log_id FK
    uuid attribute_definition_id FK
    smallint value
  }
  photos {
    uuid id PK
    uuid tasting_log_id FK
    uuid user_id FK "denormalized for auth"
    varchar storage_key
    varchar thumbnail_storage_key
    varchar mime_type
    integer width
    integer height
    integer byte_size
    smallint sort_order
    timestamptz created_at
  }
  achievements {
    uuid id PK
    varchar code UK
    varchar name
    varchar description
    varchar icon
    varchar condition_type
    jsonb condition_params
    integer target_value
    smallint display_order
  }
  user_achievements {
    uuid id PK
    uuid user_id FK
    uuid achievement_id FK
    timestamptz unlocked_at
  }
  article_drafts {
    uuid id PK
    uuid user_id FK
    varchar title
    varchar article_type
    text content_markdown
    timestamptz created_at
    timestamptz updated_at
  }
  article_draft_sources {
    uuid article_draft_id PK,FK
    uuid tasting_log_id PK,FK
    smallint sort_order
  }
  article_generation_requests {
    uuid id PK
    uuid user_id FK
    varchar status "succeeded|failed"
    varchar provider
    varchar error_code
    timestamptz created_at
  }
```

## 2. 테이블 상세

### users

| 컬럼     | 타입          | 제약                               |
| -------- | ------------- | ---------------------------------- |
| nickname | `varchar(30)` | NOT NULL, 앞뒤 공백 제거 후 1~30자 |

- 이메일·비밀번호를 저장하지 않는다. 로그인은 카카오 전용 ([D-03](06-decisions.md)).

### auth_identities

- 외부 로그인 수단과 사용자 연결. `provider`는 `CHECK (provider IN ('kakao'))`.
- `provider_user_id`: 카카오 회원번호(숫자)를 문자열로 저장 (`varchar(64)`).
- `UNIQUE(provider, provider_user_id)` — 같은 카카오 계정은 하나의 사용자에만 연결
- `UNIQUE(user_id, provider)` — 사용자당 카카오 계정 1개
- `ON DELETE CASCADE` (users)

### sessions

- 브라우저 쿠키에는 랜덤 32바이트 토큰 원문, DB에는 SHA-256 해시만 저장 → DB 유출 시에도 세션 탈취 불가
- 인덱스: `UNIQUE(token_hash)`, `(user_id)`
- `ON DELETE CASCADE` (users)
- 만료: 30일 슬라이딩. 만료된 세션은 조회 시 무시하고 주기적 정리
- `authenticated_at`: 카카오 로그인을 실제로 거친 시각. 탈퇴 같은 민감 작업의 재인증 판정에 쓴다(슬라이딩 연장으로 바뀌지 않음)

### categories / attribute_definitions (참조 데이터)

- 카테고리는 Enum이 아닌 **행**으로 관리 (FR-002). 코드는 애플리케이션이 의존하는 안정 식별자.
- `attribute_definitions`: `UNIQUE(category_id, code)`, `CHECK (min_value < max_value)`
- 시드(마이그레이션): 6개 카테고리, Milk만 `is_active = true`. Milk 세부 항목 4개(고소함 `nuttiness`, 진함 `richness`, 단맛 `sweetness`, 뒷맛 만족도 `aftertaste`), 범위 1~5.
- 비활성 카테고리/항목은 신규 입력에서 제외하지만 기존 데이터는 그대로 조회된다(관계 보존).

### products

- MVP에서는 **사용자 소유** 제품 (PRD §11). 다른 사용자와 공유하지 않는다.
- `normalized_name`: NFKC 정규화 → 앞뒤 공백 제거 → 연속 공백 1개로 → 소문자 (`@tasty-log/shared`의 `normalizeProductText`). NFKC를 먼저 해 전각 공백처럼 정규화 후 생기는 공백까지 정리한다. 표시용 `name`은 트림만 적용한 원문.
- `normalized_brand`: 브랜드 없으면 `''` (NULL은 유니크 비교에서 서로 다르게 취급되므로 빈 문자열 사용)
- **유니크**: `(user_id, category_id, normalized_name, normalized_brand)` — 같은 제품의 재평가는 같은 product 행으로 귀결되어 "서로 다른 제품 수" 계산이 정확해진다.
- 인덱스: `(user_id, category_id)`, 검색용 `pg_trgm` GIN 인덱스 `(normalized_name)`, `(normalized_brand)` — 부분 검색 `ILIKE '%q%'` 대응
- 삭제 정책: 마지막 평가가 삭제되어도 product는 남긴다(자동완성에 재사용). 랭킹·통계는 평가가 있는 제품만 집계하므로 영향 없음.

### tasting_logs

| 컬럼                  | 제약                                                                                          |
| --------------------- | --------------------------------------------------------------------------------------------- |
| rating                | `numeric(2,1) NOT NULL CHECK (rating BETWEEN 0.5 AND 5.0 AND rating * 2 = trunc(rating * 2))` |
| review_text           | `text`, `CHECK (char_length(review_text) <= 1000)`                                            |
| purchase_country_code | `char(2)`, `CHECK (~ '^[A-Z]{2}$')` — 실제 코드 목록 검증은 애플리케이션                      |
| purchase_place        | `varchar(100)`                                                                                |
| price_amount          | `integer CHECK (price_amount >= 0)` — 소수 없는 정수 금액 ([D-17](06-decisions.md))           |
| currency_code         | `char(3)`                                                                                     |
| (복합)                | `CHECK ((price_amount IS NULL) = (currency_code IS NULL))` — 가격과 통화는 함께 존재          |
| client_request_id     | `uuid NOT NULL`, `UNIQUE(user_id, client_request_id)` — 중복 저장 방지                        |

- FK: `user_id → users ON DELETE CASCADE`, `product_id → products ON DELETE NO ACTION`
  - `RESTRICT`가 아닌 `NO ACTION`을 쓰는 이유: 회원 탈퇴 시 users CASCADE로 products와 tasting_logs가 한 문장 안에서 함께 삭제되는데, `NO ACTION`은 문장 종료 시점에 검사하므로 정상 처리된다. 단독 제품 삭제는 평가가 남아 있으면 거부된다.
- **제품과 평가의 소유자 일치**: 서비스에서 보장 + 복합 FK `(product_id, user_id) → products(id, user_id)` 로 DB에서도 강제 (products에 `UNIQUE(id, user_id)` 추가)
- 인덱스:
  - `(user_id, tasted_at DESC, created_at DESC, id DESC)` — 최신순 목록
  - `(user_id, rating)` — 평점순/범위 필터
  - `(user_id, product_id, tasted_at DESC, created_at DESC, id DESC)` — 제품별 대표 평가 선택, 제품 이력
  - `(user_id, purchase_country_code)` — 국가 필터·통계

### tasting_attribute_values

- `UNIQUE(tasting_log_id, attribute_definition_id)` — 한 평가에서 항목 중복 금지
- `CHECK (value BETWEEN 1 AND 5)` + 서비스에서 해당 정의의 min/max로 재검증
- 항목이 평가 카테고리에 속하는지는 서비스에서 검증
- `ON DELETE CASCADE` (tasting_logs)

### photos

- `user_id`를 중복 저장해 사진 스트리밍 시 조인 없이 소유권 확인. 복합 FK `(tasting_log_id, user_id) → tasting_logs(id, user_id) ON DELETE CASCADE`로 평가 소유자와 일치를 강제 (tasting_logs에 `UNIQUE(id, user_id)` 추가)
- `storage_key`, `thumbnail_storage_key` 각각 UNIQUE
- `UNIQUE(tasting_log_id, sort_order)` 는 재정렬을 어렵게 하므로 두지 않고 인덱스 `(tasting_log_id, sort_order)`만 둔다
- 평가당 최대 5장은 서비스에서 `SELECT ... FOR UPDATE`(부모 평가 행 잠금) 후 개수 확인
- `ON DELETE CASCADE` (tasting_logs). 스토리지 객체는 애플리케이션이 삭제

### achievements / user_achievements

- `achievements`는 시드 데이터. `condition_type` + `condition_params(jsonb)` + `target_value`로 판정 규칙을 데이터화

| code                 | name            | condition_type                  | params                    | target |
| -------------------- | --------------- | ------------------------------- | ------------------------- | ------ |
| `first_sip`          | 첫 모금         | `TASTING_LOG_COUNT`             | `{}`                      | 1      |
| `milk_rookie`        | 밀크 루키       | `DISTINCT_PRODUCTS_IN_CATEGORY` | `{"categoryCode":"milk"}` | 3      |
| `milk_hunter`        | 밀크 헌터       | `DISTINCT_PRODUCTS_IN_CATEGORY` | `{"categoryCode":"milk"}` | 10     |
| `world_taster`       | 월드 테이스터   | `DISTINCT_PURCHASE_COUNTRIES`   | `{}`                      | 3      |
| `tasting_researcher` | 테이스팅 연구원 | `DETAILED_TASTING_LOG_COUNT`    | `{}`                      | 10     |
| `food_columnist`     | 미식 칼럼니스트 | `ARTICLE_DRAFT_COUNT`           | `{}`                      | 3      |
| `food_judge`         | 미식 심사위원   | `DISTINCT_PRODUCTS`             | `{}`                      | 30     |

- `user_achievements`: `UNIQUE(user_id, achievement_id)` — 중복 지급 방지. 지급은 `INSERT ... ON CONFLICT DO NOTHING`.
- 평가 삭제 시 `user_achievements`는 유지, 진행도는 실데이터로 재계산(FR-008).

### 레벨 (테이블 없음)

레벨은 `packages/shared`의 설정 상수로 관리하고 "서로 다른 제품 수"로 매번 계산한다. 저장하지 않으므로 삭제 시 자동 재계산된다(FR-007). 운영 중 변경이 잦아지면 테이블로 이전한다([D-08](06-decisions.md)).

### article_drafts / article_draft_sources

- `article_type`: `travel | ranking | comparison` (`CHECK` 제약; 새 유형 추가는 마이그레이션 1줄)
- `title varchar(200)`, `content_markdown text` (`CHECK char_length <= 50000`)
- `article_draft_sources`: PRD의 `sourceTastingLogIds[]`를 관계 테이블로 정규화. `tasting_log_id`는 `ON DELETE CASCADE` — 원본 평가가 삭제되면 출처 연결만 사라지고 **초안 본문은 변경되지 않는다**(FR-005 삭제 정책).

### article_generation_requests

- 사용자별 일일 생성 한도 판정과 실패 추적용. 프롬프트·응답 본문은 저장하지 않는다(개인정보 최소화).
- 인덱스 `(user_id, created_at)`

## 3. 구현 메모 (Phase 1.7, 2026-11-24)

- 마이그레이션: `1764000000000-EnableExtensions` → `1764000001000-InitialSchema` → `1764000002000-SeedReferenceData`. revert 3회 → run 왕복 확인.
- 제약 이름은 `uq_`/`ck_`/`fk_`/`ix_` 접두사로 명시해 에러 처리·테스트에서 식별한다.
- `normalized_name`·`normalized_brand`는 NFKC 정규화로 길이가 늘 수 있어 `text`로 두고, 원문(`name` 100자, `brand` 50자)에서 길이를 제한한다.
- TypeORM 엔티티는 리포지토리 API로 다루는 테이블(users, auth_identities, sessions, categories, attribute_definitions)에만 둔다. 제품·평가·세부 값·사진은 SQL로 직접 다루므로 엔티티가 없다 ([D-23](06-decisions.md)).
- 문자 길이는 PostgreSQL처럼 코드 포인트로 센다(`CharLength`). class-validator `Length`는 이모지 변형 문자(U+FE0F)를 빼고 세서 DB 제약과 어긋난다.
- 제약 검증은 `apps/api/test/schema.e2e-spec.ts`(22건)가 실제 PostgreSQL에서 확인한다.

## 4. 공통 규칙

- PK: `uuid` (`gen_random_uuid()`), 외부 노출 ID와 동일
- 모든 시각: `timestamptz`, UTC 저장
- 필요한 확장: `pg_trgm` (`gen_random_uuid`는 PG13+ 기본 내장)
- 마이그레이션 = 스키마 + 참조 데이터 시드. 개발용 샘플 데이터는 별도 `seed:dev` 스크립트

## 5. 랭킹 산출 쿼리(참고)

랭킹은 저장하지 않는다. 사용자 1명의 평가 수는 수백 건 수준이므로, 필터가 적용된 평가 후보를 가져와 `packages/shared`의 순수 함수로 계산한다(테스트 용이). 데이터가 커지면 동일 규칙을 SQL로 옮긴다:

```sql
WITH representative AS (
  SELECT DISTINCT ON (tl.product_id)
         tl.product_id, tl.id AS tasting_log_id, tl.rating, tl.tasted_at
  FROM tasting_logs tl
  JOIN products p ON p.id = tl.product_id
  WHERE tl.user_id = $1 AND p.category_id = $2
    AND ($3::char(2) IS NULL OR tl.purchase_country_code = $3)
  ORDER BY tl.product_id, tl.tasted_at DESC, tl.created_at DESC, tl.id DESC
)
SELECT * FROM representative
ORDER BY rating DESC, tasted_at DESC, product_id ASC   -- 최저순은 rating ASC
LIMIT $4;
```

## 6. 회원 탈퇴 시 데이터 처리

1. 사용자의 모든 사진 storage key 수집
2. 트랜잭션: `DELETE FROM users WHERE id = $1` → sessions, products, tasting_logs, attribute values, photos, user_achievements, drafts, sources, generation_requests 모두 CASCADE (통합 테스트로 검증)
3. 커밋 후 스토리지 객체 삭제(실패분은 로그 → 정리 스크립트)
4. 소프트 삭제·유예기간은 두지 않는다(MVP 단순화, [D-04](06-decisions.md))
