# 03. API 명세

> 기준: PRD §13. REST, JSON, 기본 경로 `/api/v1`. 실제 스키마의 원천은 Swagger(`/api/docs`)이며 이 문서는 설계 기준이다.

## 1. 공통 규약

### 인증

- 세션 쿠키 `tl_session` (httpOnly, Secure(운영), SameSite=Lax, Path=/, 30일 슬라이딩)
- 별도 표시가 없는 모든 엔드포인트는 인증 필요. 미인증 → `401 UNAUTHENTICATED`
- 다른 사용자의 리소스 → `404` (존재 여부 비노출)
- 상태 변경 요청(POST/PATCH/DELETE)은 `Origin` 헤더가 허용 출처와 일치해야 한다(CSRF 방어; SameSite=Lax와 이중화)

### 에러 응답

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "입력값을 확인해주세요.",
    "details": [
      { "field": "rating", "message": "평점은 0.5 단위여야 합니다." }
    ],
    "requestId": "c0a8..."
  }
}
```

| HTTP | code 예시                                                     |
| ---- | ------------------------------------------------------------- |
| 400  | `VALIDATION_FAILED`, `INVALID_ATTRIBUTE`, `CATEGORY_INACTIVE` |
| 401  | `UNAUTHENTICATED`, `REAUTH_REQUIRED`                          |
| 404  | `NOT_FOUND`                                                   |
| 413  | `FILE_TOO_LARGE`                                              |
| 415  | `UNSUPPORTED_MEDIA_TYPE`                                      |
| 422  | `PHOTO_LIMIT_EXCEEDED`                                        |
| 429  | `RATE_LIMITED`, `GENERATION_QUOTA_EXCEEDED`                   |
| 502  | `GENERATION_FAILED` (LLM 오류·스키마 불일치)                  |

`message`는 사용자에게 그대로 보여줄 수 있는 한국어 문장이다. 검증 오류(`VALIDATION_FAILED`)의 `details`는 필드별 첫 메시지 하나이며(존재·타입 오류 우선), 중첩 필드는 `product.name`처럼 점으로 잇는다. 정의되지 않은 필드는 `허용되지 않은 항목이에요.`

### 페이지네이션

요청 `?page=1&pageSize=20` (pageSize 최대 50)

```json
{ "items": [], "page": 1, "pageSize": 20, "total": 134 }
```

### 표기

- 시각: ISO 8601 UTC (`2026-11-24T06:30:00.000Z`)
- 평점: number (`4.5`), 가격: 정수 number (`1280`, 소수 없음 — [D-17](06-decisions.md))
- 국가: ISO 3166-1 alpha-2 대문자, 통화: ISO 4217 대문자

## 2. 엔드포인트

### 2.1 Health

| Method | Path      | 인증 | 설명             |
| ------ | --------- | ---- | ---------------- |
| GET    | `/health` | ✗    | API·DB 연결 상태 |

### 2.2 Auth — `/auth`

카카오 로그인 전용이다. 비밀번호·이메일을 받지 않는다 ([D-03](06-decisions.md)).

| Method | Path                   | 인증 | 설명                                                    |
| ------ | ---------------------- | ---- | ------------------------------------------------------- |
| GET    | `/auth/kakao`          | ✗    | 카카오 로그인 시작 → 302 카카오 인증 페이지             |
| GET    | `/auth/kakao/callback` | ✗    | 카카오가 돌려보내는 주소 → 세션 발급 후 302 웹으로 이동 |
| POST   | `/auth/logout`         | ✓    | 현재 세션 폐기                                          |
| GET    | `/auth/me`             | ✓    | 현재 사용자                                             |
| DELETE | `/auth/me`             | ✓    | 회원 탈퇴 (최근 10분 내 카카오 재로그인 필요)           |

```jsonc
// GET /auth/kakao?next=/reviews/new[&reauth=true]
// → Set-Cookie: tl_oauth_state=<state>.<base64url(next)>; HttpOnly; SameSite=Lax; Path=/api/v1/auth/kakao; Max-Age=600
// → 302 https://kauth.kakao.com/oauth/authorize?client_id=...&redirect_uri=...&response_type=code&state=...[&prompt=login]
// 카카오 키 미설정 → 302 {WEB_ORIGIN}/login?error=kakao_unavailable[&next=...]

// GET /auth/kakao/callback?code=...&state=...
// 성공 → Set-Cookie: tl_session=...; HttpOnly; SameSite=Lax; Path=/; Max-Age=30일 → 302 {WEB_ORIGIN}{next 또는 /}
// 실패(state 불일치·쿠키 없음·재사용, 사용자 취소, 카카오 오류) → 302 {WEB_ORIGIN}/login?error=kakao_failed[&next=...]
// state 쿠키는 성공·실패와 무관하게 콜백에서 지운다(1회용)

// GET /auth/me → 200
{ "user": { "id": "uuid", "nickname": "우유평론가", "createdAt": "..." } }

// POST /auth/logout → 204, 세션 행 삭제, 쿠키 삭제

// DELETE /auth/me
// 최근 10분 내 카카오 로그인 없음 → 401 REAUTH_REQUIRED
//   (클라이언트는 /auth/kakao?reauth=true&next=/my/settings 로 보냄. prompt=login으로 카카오 재로그인 강제)
// 성공 → 204, 쿠키 삭제, 카카오 연결 끊기(실패해도 탈퇴는 완료, 로그만 남김)
```

- `next`는 `/`로 시작하고 `//`로 시작하지 않으며 백슬래시·제어문자가 없는 앱 내부 경로만 허용한다(오픈 리다이렉트 방지). 그 외는 `/`. 규칙은 `@tasty-log/shared`의 `sanitizeNextPath`로 웹과 공유한다.
- 로그인 시 기존 세션 쿠키가 있으면 그 세션을 폐기하고 새로 발급한다(세션 고정 방지).
- 첫 로그인은 가입을 겸한다. 닉네임은 카카오 닉네임(최대 30자), 동의하지 않았으면 `미식가`.
- 카카오 액세스 토큰은 저장하지 않는다.
- IP 기준 rate limit: `/auth/kakao`, `/auth/kakao/callback` 각각 분당 `RATE_LIMIT_PER_MINUTE`(기본 30)회. 초과 시 429 `RATE_LIMITED` ([D-21](06-decisions.md)).
- 인증: 전역 `SessionGuard`가 기본으로 모든 엔드포인트에 세션을 요구한다. 로그인 없이 쓰는 곳(`/health`, `/auth/kakao*`)만 `@Public()`.
- CSRF: 세션 쿠키 SameSite=Lax + 상태 변경 요청(POST·PATCH·PUT·DELETE)의 `Origin`이 `WEB_ORIGIN`과 다르면 403 `FORBIDDEN_ORIGIN` (R-14).

### 2.3 Profile — `/profile`

| Method | Path       | 설명                      |
| ------ | ---------- | ------------------------- |
| GET    | `/profile` | 닉네임·가입일 + 현재 레벨 |
| PATCH  | `/profile` | `{ "nickname" }` 수정     |

### 2.4 Categories — `/categories`

| Method | Path          | 설명                                                                                       |
| ------ | ------------- | ------------------------------------------------------------------------------------------ |
| GET    | `/categories` | 활성 카테고리 + 세부 평가 항목 (`?includeInactive=true` 시 비활성 포함 — 기존 기록 표시용) |

```json
{
  "items": [
    {
      "id": "uuid",
      "code": "milk",
      "name": "우유",
      "icon": "milk",
      "isActive": true,
      "attributes": [
        {
          "id": "uuid",
          "code": "nuttiness",
          "label": "고소함",
          "minValue": 1,
          "maxValue": 5,
          "displayOrder": 1
        }
      ]
    }
  ]
}
```

### 2.5 Products — `/products`

| Method | Path                                                 | 설명                                                                                                        |
| ------ | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| GET    | `/products?categoryCode=milk&q=메이지&page&pageSize` | 내 제품 검색 (평가 작성 시 자동완성)                                                                        |
| POST   | `/products`                                          | 제품 등록 `{ categoryCode, name, brand?, originCountryCode? }` (동일 정규화 키가 있으면 기존 제품 200 반환) |
| GET    | `/products/:id`                                      | 제품 + 평가 이력(최신순) + 현재 대표 평가 ID                                                                |

> 평가 작성 시에는 `/tasting-logs` 하나로 제품 find-or-create가 처리되므로, 별도 `POST /products` 호출은 필요 없다.

```jsonc
// ProductSummary (목록 items, POST 응답 product, 상세 product)
{
  "id": "uuid",
  "name": "메이지 오이시이 우유",
  "brand": "메이지", // 없으면 null
  "originCountryCode": "JP", // 없으면 null
  "category": { "code": "milk", "name": "우유" },
  "tastingLogCount": 2,
  "latestTastingLog": { "id": "uuid", "rating": 4.5, "tastedAt": "..." }, // 대표 평가. 없으면 null
  "createdAt": "...",
}

// GET /products/:id
{
  "product": {/* ProductSummary */},
  "tastingLogs": [
    { "id": "uuid", "rating": 4.5, "reviewText": null, "tastedAt": "...", "purchaseCountryCode": "JP", "createdAt": "..." },
  ],
  "representativeTastingLogId": "uuid", // tastingLogs[0], 평가가 없으면 null
}
```

- 검색: `q`는 제품명과 같은 규칙으로 정규화한 뒤 제품명·브랜드 부분 일치(`%`·`_`는 문자 그대로). 정렬은 제품명 앞부분 일치 → 최근 평가 → 최근 등록. `categoryCode`는 비활성 카테고리도 허용(기존 기록 조회).
- 등록: 이름·브랜드는 앞뒤 공백 제거, 빈 브랜드는 없음으로 본다. `originCountryCode`는 대문자로 바꿔 ISO 3166-1 목록으로 검증. 비활성 카테고리 → 400 `CATEGORY_INACTIVE`, 없는 카테고리 → 400 `VALIDATION_FAILED`.
- 같은 정규화 키의 제품이 있으면 `200`과 기존 제품을 돌려주며 기존 표시명·브랜드·원산지는 바꾸지 않는다. 동시 요청도 하나만 만든다(`ON CONFLICT DO NOTHING`).
- 대표 평가 순서: `tasted_at DESC, created_at DESC, id DESC` (랭킹과 같은 규칙).
- 다른 사용자 제품·없는 ID·형식이 틀린 ID → 404.

### 2.6 Tasting Logs — `/tasting-logs`

| Method | Path                | 설명                                         |
| ------ | ------------------- | -------------------------------------------- |
| GET    | `/tasting-logs`     | 목록 (필터·정렬·검색·페이지네이션)           |
| POST   | `/tasting-logs`     | 작성 (멱등)                                  |
| GET    | `/tasting-logs/:id` | 상세                                         |
| PATCH  | `/tasting-logs/:id` | 수정 (세부 평가 나중 추가 포함)              |
| DELETE | `/tasting-logs/:id` | 삭제 (세부 값·사진·초안 출처 연결 함께 처리) |

**GET 쿼리 파라미터**

| 이름                     | 예                                                                | 설명                                   |
| ------------------------ | ----------------------------------------------------------------- | -------------------------------------- |
| `categoryCode`           | `milk`                                                            |                                        |
| `countryCode`            | `JP`                                                              | 구매 국가                              |
| `ratingMin`, `ratingMax` | `3.5`, `5`                                                        | 포함 범위                              |
| `q`                      | `메이지`                                                          | 제품명·브랜드 부분 일치                |
| `sort`                   | `tasted_desc`(기본) · `tasted_asc` · `rating_desc` · `rating_asc` | 평점 동점 시 `tasted_at DESC, id DESC` |
| `productId`              | uuid                                                              | 제품별 이력                            |
| `page`, `pageSize`       |                                                                   |                                        |

**POST 요청**

```jsonc
{
  "clientRequestId": "uuid", // 폼 1회당 1개 생성. 재전송 시 동일 값
  "categoryCode": "milk",
  "product": { "name": "메이지 오이시이 우유", "brand": "메이지" }, // 또는 "productId": "uuid" (재평가)
  "rating": 4.5,
  "reviewText": "고소하고 진함",
  "tastedAt": "2026-11-24T06:30:00.000Z",
  "purchaseCountryCode": "JP",
  "purchasePlace": "세븐일레븐 신주쿠점",
  "priceAmount": 238,
  "currencyCode": "JPY",
  "attributes": [{ "code": "nuttiness", "value": 5 }], // 생략 = Quick Review
}
```

검증 규칙: 제품명 trim 후 1~100자, 평점 0.5~5.0 & 0.5 단위, 리뷰 ≤1000자, 가격·통화 동시 입력, 국가·통화 코드 목록 검증, 세부 항목은 해당 카테고리의 활성 항목만·범위 내 정수·중복 불가, 비활성 카테고리 불가, `productId` 사용 시 본인 소유 확인.

**POST 응답** `201` (동일 `clientRequestId` 재요청 시 `200`, feedback은 빈 배열)

```jsonc
{
  "tastingLog": {/* TastingLogDetail */},
  "feedback": {
    "events": [
      {
        "type": "ACHIEVEMENT_UNLOCKED",
        "achievementCode": "milk_rookie",
        "message": "밀크 루키 달성! ...",
      },
      { "type": "NEW_TOP_RATED", "message": "새로운 최고 평점! ..." },
    ],
    "primary": {/* 위 이벤트 중 표시 우선순위 1위 */},
    "level": { "before": 1, "after": 2, "leveledUp": true },
  },
}
```

**TastingLogDetail**

```jsonc
{
  "id": "uuid",
  "product": {
    "id": "uuid",
    "name": "...",
    "brand": "...",
    "category": { "code": "milk", "name": "우유" },
  },
  "rating": 4.5,
  "reviewText": "...",
  "tastedAt": "...",
  "purchaseCountryCode": "JP",
  "purchasePlace": "...",
  "priceAmount": 238,
  "currencyCode": "JPY",
  "attributes": [
    {
      "code": "nuttiness",
      "label": "고소함",
      "value": 5,
      "minValue": 1,
      "maxValue": 5,
    },
  ],
  "photos": [
    {
      "id": "uuid",
      "thumbnailUrl": "/api/v1/photos/uuid?size=thumb",
      "url": "/api/v1/photos/uuid",
      "width": 1536,
      "height": 2048,
    },
  ],
  "isRepresentative": true, // 랭킹 대표 평가 여부
  "createdAt": "...",
  "updatedAt": "...",
}
```

**PATCH**: POST와 같은 필드의 부분 집합. `attributes`를 보내면 해당 평가의 세부 값 전체를 교체한다(빈 배열 = 세부 평가 제거). 제품 변경은 `productId` 또는 `product`로. 응답은 POST와 동일 구조(`feedback` 포함).

**DELETE** `204`. 응답 바디 없음. 레벨·랭킹은 다음 조회 시 재계산된다.

**구현 세부 (1.10)**

- 목록은 1.10에서 `categoryCode`·`productId`·페이지네이션과 기본 정렬(최신순 = 대표 평가 순서 `tasted_at DESC, created_at DESC, id DESC`)만 지원한다. 국가·평점·검색 필터와 정렬 옵션은 Phase 2.1. 목록 `items`는 `TastingLogDetail`이다.
- `feedback`은 Phase 3.5에서 판정을 연결하기 전까지 `{ "events": [], "primary": null, "level": null }`이다.
- 제품 지정: `product`(새 제품 또는 정규화 키로 기존 제품 찾기, `categoryCode` 필수)와 `productId`(재평가) 중 하나. 둘 다·둘 다 없음 → 400. 다른 사용자의 `productId` → 404. `productId`와 다른 `categoryCode` → 400.
- `tastedAt`: 생략하면 서버 현재 시각. 시간대(`Z` 또는 `+09:00`)가 있어야 하고, 2000-01-01 이후, 현재 시각 + 10분 이내 ([D-22](06-decisions.md)).
- 선택 문자열(`reviewText`, `purchasePlace`)은 앞뒤 공백 제거, 비면 `null`. 국가·통화 코드는 대문자로 바꿔 검증(통화는 ICU의 ISO 4217 목록).
- 세부 평가 오류는 400 `INVALID_ATTRIBUTE`, `details.field`는 `attributes.{index}.code|value`. 정수가 아닌 값은 형식 오류라 `VALIDATION_FAILED`.
- PATCH: 생략 = 변경 없음, `null`·빈 문자열 = 지우기(`rating`·`tastedAt`·제품은 지울 수 없음). 가격·통화 규칙은 기존 값과 합친 결과로 검사한다. 카테고리가 다른 제품으로 바꿀 때 기존 세부 평가가 있으면 `attributes`를 함께 보내야 한다(`INVALID_ATTRIBUTE`). `clientRequestId`는 바꿀 수 없다.
- 작성·수정은 한 트랜잭션이다. 검증에 실패하면 새 제품도 남지 않는다. 같은 `clientRequestId` 동시 요청은 하나만 저장되고 나머지는 200.

### 2.7 Photos

| Method | Path                                | 설명                                                              |
| ------ | ----------------------------------- | ----------------------------------------------------------------- |
| POST   | `/tasting-logs/:id/photos`          | multipart `file` 1장 업로드 → `201 Photo`                         |
| DELETE | `/tasting-logs/:id/photos/:photoId` | 삭제 `204`                                                        |
| PATCH  | `/tasting-logs/:id/photos/order`    | `{ "photoIds": [...] }` 순서 변경                                 |
| GET    | `/photos/:photoId?size=thumb\|full` | 이미지 스트림 (소유자만, `Cache-Control: private, max-age=86400`) |

제한: JPEG/PNG/WebP, 10MB, 평가당 5장. 서버에서 디코딩·메타데이터 제거·리사이즈(본 2048px, 썸네일 400px, WebP).

```jsonc
// Photo (업로드 응답, TastingLogDetail.photos[])
{
  "id": "uuid",
  "thumbnailUrl": "/api/v1/photos/uuid?size=thumb",
  "url": "/api/v1/photos/uuid",
  "width": 2048,
  "height": 1365,
}
// PATCH .../photos/order → { "items": [Photo, ...] } (새 순서)
```

- 평가 작성(`POST /tasting-logs`)과 사진 업로드는 로그인과 같은 IP당 분당 한도(`RATE_LIMIT_PER_MINUTE`, 기본 30)를 각각 적용한다. 초과 시 429 `RATE_LIMITED`.
- 업로드: multipart 필드 이름 `file`(다른 필드는 받지 않음). 없으면 400 `VALIDATION_FAILED`(`file`), 10MB 초과 413 `FILE_TOO_LARGE`, 디코딩할 수 없거나 JPEG/PNG/WebP가 아니면 415 `UNSUPPORTED_MEDIA_TYPE`(확장자·Content-Type은 보지 않음), 6장째 422 `PHOTO_LIMIT_EXCEEDED`(동시 업로드도 평가 행 잠금으로 한도 유지). 다른 사용자의 평가 → 404.
- 원본은 저장하지 않는다. 회전 보정 후 메타데이터(EXIF·GPS)를 버린 WebP만 저장하고, `width`·`height`는 본 이미지 크기다. 압축 폭탄 방지로 4천만 픽셀 넘는 입력은 415.
- 순서 변경은 그 평가의 사진 전체를 한 번씩 보내야 한다(빠짐·중복·다른 ID → 400).
- 조회 응답: `Content-Type: image/webp`, `Cache-Control: private, max-age=86400`, `X-Content-Type-Options: nosniff`, ETag·Range 지원. 다른 사용자의 사진·파일 유실 → 404.
- 저장 키: `users/{userId}/logs/{tastingLogId}/{photoId}-full|thumb.webp`. 평가 삭제·회원 탈퇴 뒤 해당 경로의 파일을 지운다(실패는 로그만, R-05).

### 2.8 Rankings — `/rankings`

| Method | Path                                                             | 설명           |
| ------ | ---------------------------------------------------------------- | -------------- |
| GET    | `/rankings?categoryCode=milk&countryCode=JP&order=desc&limit=10` | 제품 단위 순위 |

- `order`: `desc`(최고 평점, 기본) · `asc`(최저 평점). `limit` 1~100 (기본 50). TOP 3/TOP 10은 클라이언트에서 `limit`으로 표현.
- 대표 평가: 필터를 통과한 평가 중 `tasted_at DESC, created_at DESC, id DESC` 첫 번째.
- 정렬: `rating`(order 방향) → `tasted_at DESC` → `product_id ASC`.

```json
{
  "items": [
    {
      "rank": 1,
      "product": { "id": "uuid", "name": "...", "brand": "..." },
      "rating": 5.0,
      "representativeTastingLogId": "uuid",
      "tastedAt": "...",
      "purchaseCountryCode": "JP",
      "tastingCount": 3,
      "thumbnailUrl": "/api/v1/photos/uuid?size=thumb"
    }
  ]
}
```

- `rank`는 단순 순번(1,2,3...)이다. 동점 공동 순위 표기는 하지 않는다(사용자 지정 동점 순위는 v1.1).

### 2.9 Statistics — `/statistics`

| Method | Path                     | 응답                                                                                                                             |
| ------ | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/statistics/summary`    | `{ tastingLogCount, distinctProductCount, averageRating, countryCount, level: { level, title, current, nextTarget, progress } }` |
| GET    | `/statistics/categories` | `{ items: [{ categoryCode, name, tastingLogCount, distinctProductCount }] }`                                                     |
| GET    | `/statistics/countries`  | `{ items: [{ countryCode, tastingLogCount }] }` (국가 미입력은 `null` 한 항목)                                                   |

`averageRating`: 평가 기록 단위 평균, 소수 둘째 자리 반올림. 평가 없으면 `null`.

### 2.10 Achievements — `/achievements`

| Method | Path               | 설명                                                               |
| ------ | ------------------ | ------------------------------------------------------------------ |
| GET    | `/achievements`    | 전체 업적 정의                                                     |
| GET    | `/achievements/me` | 내 업적: 획득 여부, 획득 시각, 진행도 (호출 시 재판정 — 자가 복구) |

```json
{
  "items": [
    {
      "code": "milk_hunter",
      "name": "밀크 헌터",
      "description": "우유 제품 10종 평가",
      "icon": "milk",
      "unlocked": false,
      "unlockedAt": null,
      "progress": { "current": 4, "target": 10 }
    }
  ]
}
```

### 2.11 Articles — `/articles`

| Method | Path                                   | 설명                                                  |
| ------ | -------------------------------------- | ----------------------------------------------------- |
| GET    | `/articles`                            | 내 초안 목록 (페이지네이션, `updatedAt DESC`)         |
| POST   | `/articles/generate`                   | 생성 + 초안 저장                                      |
| GET    | `/articles/:id`                        | 초안 상세 (출처 평가 요약·사진 목록 포함)             |
| PATCH  | `/articles/:id`                        | `{ title?, contentMarkdown? }` 저장                   |
| DELETE | `/articles/:id`                        | 삭제                                                  |
| GET    | `/articles/:id/export?format=markdown` | `text/markdown` 첨부 다운로드 (`Content-Disposition`) |

```jsonc
// POST /articles/generate
{ "tastingLogIds": ["uuid", "..."], "articleType": "travel" }   // 1~20개, 중복 불가
// 201
{ "article": { "id": "uuid", "title": "...", "articleType": "travel", "contentMarkdown": "...", "sources": [...], "createdAt": "..." },
  "feedback": { "events": [ /* 미식 칼럼니스트 달성 등 */ ] } }
// 502 GENERATION_FAILED → 평가 데이터 변화 없음, 재시도 가능
// 429 GENERATION_QUOTA_EXCEEDED → 일일 한도
```

Markdown 내 사진 위치는 `![사진](tastylog-photo:<photoId>)` 플레이스홀더로 표현한다. 에디터 미리보기는 이를 `/api/v1/photos/:id`로 치환하고, 내보내기 파일에서는 "📷 사진: <제품명> (n번째)" 안내 문구로 치환한다(외부에서 접근할 수 없는 비공개 URL을 내보내지 않기 위함).

## 3. PRD 대비 변경 사항

| PRD                                    | 변경                                      | 사유                                          |
| -------------------------------------- | ----------------------------------------- | --------------------------------------------- |
| `GET /auth/me`만 존재                  | `DELETE /auth/me` 추가                    | FR-001 회원 탈퇴                              |
| `/tasting-logs/:id/photos` POST/DELETE | `PATCH .../order`, `GET /photos/:id` 추가 | 비공개 사진 전송, 사진 위치 편집              |
| `/articles`                            | `GET /:id/export`에 `format` 쿼리         | HTML 등 추후 확장 여지만 둠(MVP는 markdown만) |
| `GET /health` 없음                     | 추가                                      | 배포 헬스체크                                 |
