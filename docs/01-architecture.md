# 01. 시스템 아키텍처

> 기준 문서: Tasty Log PRD v1.0 · 작성일 2026-11-24
> 관련 문서: [02-database](02-database.md) · [03-api](03-api.md) · [06-decisions](06-decisions.md)

## 1. PRD 분석 요약

### 1.1 MVP 범위 (구현 대상)

| 영역     | 요구사항 ID  | 핵심                                                                                             |
| -------- | ------------ | ------------------------------------------------------------------------------------------------ |
| 인증     | FR-001       | 카카오 로그인(비밀번호 없음), 로그아웃, 세션 유지, 탈퇴 시 데이터 삭제 ([D-03](06-decisions.md)) |
| 카테고리 | FR-002       | DB 기반 카테고리 + 카테고리별 세부 평가 항목, Milk만 활성                                        |
| 평가     | FR-003~005   | Quick/Detailed 작성, 사진, 목록(필터·정렬·검색·페이지네이션), 상세, 재평가                       |
| 랭킹     | FR-006       | 제품 단위, 최신 유효 평가가 대표 점수, 결정적 정렬                                               |
| 게임화   | FR-007~009   | 레벨(파생 계산), 업적(영구 획득), 템플릿 기반 이벤트 피드백                                      |
| AI 초안  | FR-010       | 1~20개 평가 선택 → 3가지 글 유형 → 구조화 JSON 생성/검증 → Markdown 편집/저장/내보내기           |
| 통계     | Screen 01/06 | 누적 평가 수, 평균 평점, 국가 수, 카테고리별·국가별 개수                                         |
| 비기능   | §14          | 사용자별 접근 제어, 업로드 검증, UTC 저장, ISO 코드, 접근성, PWA                                 |

### 1.2 MVP 비목표 (구현하지 않음)

PRD §2.3 목록 전부 + §18 로드맵 전부. 특히 다음은 **설계상 확장 지점만 남기고 코드는 작성하지 않는다.**

- 공유 제품 카탈로그 / 제품 병합 → `products`는 사용자 소유로 시작
- 사용자 정의 평가 항목 → `attribute_definitions`는 카테고리 소유로 시작
- 공개 프로필·공유 → 모든 리소스는 소유자 전용
- 수동 순위 조정 → 랭킹은 계산 결과만 제공 (저장하지 않음)

### 1.3 PRD에서 해석이 필요했던 지점

해석 결과와 근거는 [06-decisions](06-decisions.md)에 기록한다. 요약하면:

1. Quick Review 필드 표에는 **브랜드**가 없지만 상세 화면·검색에는 있다 → 선택 입력 필드로 추가
2. "정밀 평가"의 정의 → 세부 항목 값이 1개 이상 있는 평가
3. 랭킹 국가 필터의 기준 → 필터를 먼저 적용한 뒤 제품별 대표 평가를 고른다
4. 레벨 Lv.1 조건("평가 1개")과 Lv.2+ 조건("서로 다른 제품 N개") → 모두 "서로 다른 제품 수"로 통일 (평가 1개 = 제품 1개이므로 결과 동일)

## 2. 전체 구성

```mermaid
flowchart LR
  subgraph Client["모바일 브라우저 / PWA"]
    UI["Next.js App<br/>(React, TanStack Query)"]
  end

  subgraph Web["apps/web (Next.js)"]
    Pages["App Router 페이지<br/>(클라이언트 렌더링 중심)"]
    Proxy["/api/* rewrite 프록시"]
  end

  subgraph Api["apps/api (NestJS)"]
    Guard["SessionGuard"]
    Modules["도메인 모듈<br/>auth · categories · products · tasting-logs<br/>photos · rankings · statistics · achievements · articles"]
    LLM["LlmProvider 인터페이스<br/>(Mock / 실제 공급자)"]
    Storage["ObjectStorage 인터페이스<br/>(S3 호환)"]
  end

  DB[("PostgreSQL")]
  S3[("S3 호환 스토리지")]
  Ext["외부 LLM API"]

  UI --> Pages
  UI -- "fetch /api/v1/*<br/>(httpOnly 쿠키)" --> Proxy
  Proxy --> Guard --> Modules
  Modules --> DB
  Modules --> Storage --> S3
  Modules --> LLM --> Ext
```

### 2.1 핵심 결정 요약

| 항목           | 선택                                                                                       | 이유                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| 모노레포       | npm workspaces (`apps/*`, `packages/*`)                                                    | 추가 도구 없이 동작. 빌드 캐시가 필요해지면 Turborepo 도입 검토 ([D-01](06-decisions.md)) |
| 프론트–백 통신 | Next.js `rewrites`로 `/api/*`를 API 서버에 프록시                                          | 브라우저 입장에서 동일 출처 → 쿠키가 1st-party, CORS 불필요                               |
| 인증           | 카카오 로그인 전용(비밀번호 미저장), 서버 세션(불투명 토큰, DB에 해시 저장), httpOnly 쿠키 | 로그아웃·탈퇴 즉시 무효화 가능 (FR-001 AC) ([D-03](06-decisions.md))                      |
| 렌더링         | 인증 영역은 클라이언트 렌더링 + TanStack Query                                             | 개인 데이터만 존재 → SEO 불필요, 서버 렌더링 복잡도 회피                                  |
| 사진 전송      | API가 권한 확인 후 스트리밍 (`Cache-Control: private`)                                     | 사진 기본 비공개, 스토리지 공개 엔드포인트 불필요 ([D-06](06-decisions.md))               |
| 랭킹           | 저장하지 않고 조회 시 계산                                                                 | 수정·삭제 직후 항상 일관됨. 개인 데이터 규모(수백 건)에서 충분                            |
| 레벨           | 저장하지 않고 조회 시 계산                                                                 | 삭제 시 재계산 요구(FR-007)를 자동 충족                                                   |
| 업적           | `user_achievements`에 영구 저장, 유니크 제약                                               | 삭제 후에도 유지(FR-008), 중복 지급 방지                                                  |
| AI             | `LlmProvider` 인터페이스 + 공급자별 어댑터, 서버에서만 호출                                | 공급자 비종속, 키 서버 보관                                                               |

## 3. 백엔드 (apps/api)

### 3.1 모듈 구조

```text
apps/api/src/
├── main.ts                 # 부트스트랩, 글로벌 prefix /api/v1, ValidationPipe, Swagger
├── app.module.ts
├── config/                 # 환경변수 스키마(Zod) 및 typed config
├── database/
│   ├── data-source.ts      # TypeORM DataSource (CLI · 앱 공용)
│   └── migrations/         # 스키마 + 참조 데이터(카테고리/세부항목/업적) 시드
├── common/
│   ├── errors/             # 도메인 에러 → HTTP 에러 매핑, 공통 에러 응답 필터
│   ├── logging/            # 요청 ID 부여, 요청 단위 로깅(민감정보 마스킹)
│   ├── pagination/
│   └── auth/               # SessionGuard, @CurrentUser 데코레이터
└── modules/
    ├── health/
    ├── auth/               # 가입·로그인·로그아웃·me·탈퇴, 세션
    ├── profile/
    ├── categories/         # 카테고리 + 세부 평가 항목 조회
    ├── products/           # 사용자 소유 제품, 자동완성, 제품별 이력
    ├── tasting-logs/       # 평가 CRUD, 멱등성, 피드백 이벤트 조립
    ├── photos/             # 업로드 검증·리사이즈·스토리지·스트리밍
    ├── rankings/           # 순수 함수 랭킹 계산
    ├── statistics/
    ├── gamification/       # 레벨 계산, 업적 판정, 이벤트 피드백 (achievements API 포함)
    └── articles/           # 초안 생성(LLM)·편집·내보내기
```

### 3.2 계층 원칙

- **Controller**: DTO 검증, 인증 사용자 주입, 응답 변환만 담당.
- **Service**: 트랜잭션 경계와 유스케이스 흐름.
- **도메인 함수(순수)**: 랭킹 정렬, 레벨 계산, 업적 판정, 이벤트 판정, LLM 입력 구성·출력 검증. DB 없이 단위 테스트한다.
- **Repository**: TypeORM `Repository`/`QueryBuilder`. 모든 조회는 `userId` 조건을 반드시 포함한다. (별도 리포지토리 추상화 계층은 두지 않는다.)

### 3.3 평가 저장 흐름과 트랜잭션 경계

```mermaid
sequenceDiagram
  participant C as Client
  participant S as TastingLogsService
  participant DB as PostgreSQL
  participant G as GamificationService

  C->>S: POST /tasting-logs (clientRequestId 포함)
  S->>DB: 동일 (userId, clientRequestId) 존재 확인
  alt 이미 존재
    S-->>C: 200 기존 평가 반환 (중복 생성 없음)
  else 신규
    S->>G: 저장 전 스냅샷 (통계·랭킹 상위·레벨)
    rect rgb(240,240,240)
    note over S,DB: 트랜잭션 ①
    S->>DB: product find-or-create
    S->>DB: tasting_log insert
    S->>DB: attribute values insert
    end
    S->>G: 업적 판정 (트랜잭션 ② — 실패해도 ①은 유지)
    G->>DB: INSERT user_achievements ON CONFLICT DO NOTHING
    S->>G: 저장 후 스냅샷과 비교 → 피드백 이벤트 생성
    S-->>C: 201 { tastingLog, feedback }
  end
```

- 평가 기록 정합성(트랜잭션 ①)과 보상 처리(②)를 분리한다. ②가 실패하면 로그만 남기고 평가 응답은 성공으로 반환한다.
- 누락된 업적은 `GET /achievements/me` 호출 시 다시 판정하므로 자가 복구된다 (판정은 멱등).
- 중복 요청은 `tasting_logs (user_id, client_request_id)` 유니크 제약이 최종 방어선이다. 동시 요청이 경합하면 유니크 위반을 잡아 기존 레코드를 반환한다.

### 3.4 사진 처리

1. `POST /tasting-logs/:id/photos` (multipart, 1장씩)
2. 크기 제한(10MB) → `sharp`로 실제 디코딩하여 형식 판별(JPEG/PNG/WebP만 허용; 확장자·Content-Type은 신뢰하지 않음)
3. 회전 보정 후 EXIF 등 메타데이터 제거(위치정보 유출 방지) → 본 이미지(긴 변 2048px) + 썸네일(긴 변 400px) WebP 생성
4. 스토리지 저장 후 `photos` insert. DB insert 실패 시 업로드한 객체 삭제(보상 처리)
5. 조회는 `GET /photos/:id?size=thumb|full` → 소유자 확인 후 스트리밍

평가당 최대 5장. 평가·탈퇴 삭제 시 DB 행은 cascade, 스토리지 객체는 커밋 후 삭제한다(실패 시 로그로 남기고 고아 객체 정리 스크립트로 처리 — [07-risks R-05](07-risks.md)).

### 3.5 AI 초안 생성

```text
ArticlesService.generate(userId, tastingLogIds, articleType)
  1. 소유권 검증: 요청한 ID 전부가 userId 소유인지 확인 (아니면 404)
  2. 사용량 제한: 사용자별 일일 생성 횟수 확인 (article_generation_requests)
  3. buildArticleInput(): 필요한 최소 필드만 추출 (닉네임·사용자 ID 제외)
  4. LlmProvider.generateArticle(input) → unknown(JSON)
  5. GeneratedArticle Zod 스키마 검증
  6. 참조 검증: sections[].tastingLogId ⊆ 요청 ID, photoIds ⊆ 해당 평가의 사진 ID
  7. 렌더링: 평점은 원본 DB 값으로 서버가 직접 삽입 (LLM 출력 평점 사용하지 않음)
  8. article_drafts + article_draft_sources 저장 (단일 트랜잭션)
  실패 시: 요청 기록만 failed로 남기고 평가 데이터에는 쓰지 않음 → 재시도 가능
```

- 사진 바이트는 LLM에 보내지 않는다. 사진은 ID만 전달하여 "삽입 위치"를 지정하게 한다 ([D-09](06-decisions.md)).
- `LlmProvider` 구현체: `MockLlmProvider`(테스트·로컬 기본), 실제 공급자 어댑터 1종(Phase 4에서 결정).

## 4. 프론트엔드 (apps/web)

자세한 내용은 [04-frontend](04-frontend.md).

- Next.js App Router. `(auth)` 그룹(로그인·가입)과 `(app)` 그룹(하단 탭 4개)으로 분리
- 서버 상태: TanStack Query. 폼: React Hook Form + Zod (스키마는 `packages/shared`와 공유)
- UI: Tailwind CSS + shadcn/ui. 크림 배경·둥근 카드 디자인 토큰을 CSS 변수로 정의
- 인증 확인: `proxy.ts`(Next.js 16에서 `middleware`가 `proxy`로 변경)에서 세션 쿠키 유무로 1차 리다이렉트, 실제 검증은 API 401 응답 처리
- PWA: Web App Manifest + 최소 Service Worker (정적 자원 캐시만; 개인 데이터 API 응답은 캐시하지 않음)

## 5. 공유 패키지 (packages/shared)

공유 대상은 **계약(contract)**에 한정해 프론트–백 결합을 제한한다.

| 포함                                    | 미포함               |
| --------------------------------------- | -------------------- |
| 요청/응답 Zod 스키마와 추론 타입        | 엔티티, ORM 타입     |
| 상수: 평점 범위, 길이 제한, 페이지 크기 | 비즈니스 서비스 로직 |
| ISO 국가/통화 코드 목록                 | UI 컴포넌트          |
| 레벨 정의 테이블, 피드백 메시지 템플릿  |                      |
| 랭킹 정렬 비교 함수 등 순수 도메인 함수 |                      |

백엔드는 class-validator DTO를 사용하되(PRD 기술 스택), 숫자 범위·길이 같은 상수는 `shared`에서 가져와 규칙이 갈라지지 않게 한다.

## 6. 환경 구성

| 환경       | Web              | API                                                | DB                                        | Storage                    | LLM         |
| ---------- | ---------------- | -------------------------------------------------- | ----------------------------------------- | -------------------------- | ----------- |
| local      | `next dev` :3000 | `nest start --watch` :4000                         | Docker PostgreSQL 17 :5434 (또는 로컬 PG) | Docker MinIO :9000         | Mock        |
| test       | —                | Vitest + supertest                                 | 별도 DB `tastylog_test`                   | 메모리 구현                | Mock        |
| production | Vercel           | 관리형 Node 호스팅 (Render/Fly.io/Railway 중 결정) | 관리형 PostgreSQL                         | S3 호환 (Cloudflare R2 등) | 실제 공급자 |

모든 설정은 환경변수로 주입하며 API 기동 시 Zod로 검증한다(누락 시 즉시 실패).

## 7. 횡단 관심사

- **에러 응답**: `{ "error": { "code": "TASTING_LOG_NOT_FOUND", "message": "...", "details": [...], "requestId": "..." } }`
- **로깅**: 요청 ID(`x-request-id`), 메서드, 경로, 상태, 소요 시간. 요청 본문·쿠키·OAuth 인가 코드·리뷰 본문은 로깅하지 않음.
- **시간**: DB는 `timestamptz`(UTC). API는 ISO 8601 UTC 문자열. 표시 시 브라우저 시간대로 변환.
- **권한**: 다른 사용자 리소스 접근은 403이 아닌 **404**로 응답해 존재 여부를 노출하지 않는다.
- **Rate limit**: 로그인/가입(IP 기준), AI 생성(사용자 기준 일일 한도).
