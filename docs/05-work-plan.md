# 05. Phase별 상세 작업 계획 및 테스트 계획

> 기준: PRD §16(테스트 전략), §17(개발 우선순위), §20(DoD)
> 각 작업은 "작업 → 검증(typecheck·lint·test) → 커밋" 단위로 진행한다. 체크 표시는 검증까지 끝난 항목만 한다.

## Phase 1 — Foundation

**완료 기준**: 사용자가 로그인 후 제품을 평가하고 다시 조회할 수 있다.

| # | 작업 | 산출물 | 검증 |
|---|---|---|---|
| 1.1 | 모노레포 초기화 | 루트 `package.json`(npm workspaces), `tsconfig.base.json`(strict), ESLint/Prettier, `.editorconfig`, `.gitignore`, `.nvmrc` | `npm install` 성공 |
| 1.2 | `packages/shared` | 빌드 설정, 평점·길이 상수, 평점 검증 함수 + 테스트 | Vitest |
| 1.3 | `apps/api` 골격 | NestJS, 환경변수 Zod 검증, `/api/v1` prefix, ValidationPipe, Swagger, 에러 필터, 요청 로깅, `/health` | e2e 테스트: health 200 |
| 1.4 | DB 연결 | TypeORM DataSource, 마이그레이션 실행 스크립트, `docker-compose.yml`(PostgreSQL·MinIO) | 빈 마이그레이션 실행 |
| 1.5 | `apps/web` 골격 | Next.js, Tailwind, shadcn/ui 초기화, 디자인 토큰, `/api` 프록시, 한국어 기본 레이아웃 | `next build` |
| 1.6 | 품질 스크립트·CI | 루트 `typecheck`/`lint`/`test`/`build`, GitHub Actions(PostgreSQL 서비스 포함) | 로컬에서 전체 통과 |
| 1.7 | 스키마 마이그레이션 | 전체 테이블·제약·인덱스 + 참조 데이터 시드 ([02-database](02-database.md)) | 마이그레이션 up/down 왕복 |
| 1.8 | 인증 | users·sessions, scrypt 해시, 가입/로그인/로그아웃/me/탈퇴, SessionGuard, rate limit | 단위: 해시·토큰 / 통합: 흐름·로그아웃 후 401 |
| 1.9 | 카테고리·제품 | `GET /categories`, products find-or-create(정규화 키), 검색 | 단위: 이름 정규화 / 통합: 중복 미생성 |
| 1.10 | 평가 CRUD | 생성(멱등)·조회·수정·삭제, 세부 평가 검증, 사용자 격리 | 단위: 검증 규칙 / 통합: CRUD·격리·멱등 |
| 1.11 | 이미지 업로드 | ObjectStorage(S3 + 테스트용 메모리), sharp 검증·리사이즈·EXIF 제거, 스트리밍 | 통합: 업로드·조회·삭제·위조 MIME 거부 |
| 1.12 | 최소 UI | 로그인/가입, 평가 작성(Quick+Detailed+사진), 평가 목록(기본), 상세 | 수동 확인 + 컴포넌트 테스트 일부 |

## Phase 2 — Critic Experience

**완료 기준**: 평가 데이터가 개인 순위와 통계로 연결된다.

| # | 작업 | 검증 |
|---|---|---|
| 2.1 | 목록 필터·정렬·검색·페이지네이션 완성 (URL 상태) | 통합: 조합 쿼리 / 단위: 쿼리 파라미터 파싱 |
| 2.2 | 랭킹 순수 함수 (`selectRepresentative`, `rankProducts`) | 단위: 대표 선택·동점 규칙·결정성·중복 제품 |
| 2.3 | `GET /rankings` | 통합: 수정·삭제 후 갱신, 타 사용자 영향 없음 |
| 2.4 | 통계 API 3종 | 통합 |
| 2.5 | 제품 상세(평가 이력) API·화면 | 통합 |
| 2.6 | Home 대시보드, 평가 상세 완성, Rankings 화면, My 통계 | 수동 + 컴포넌트 |
| 2.7 | 작성 폼 UX: 임시 저장, 이탈 확인, 키보드 대응, 자동완성 | 수동(모바일 Safari/Chrome) |

## Phase 3 — Gamification

**완료 기준**: 새로운 평가로 조건을 만족했을 때 올바른 보상이 표시된다.

| # | 작업 | 검증 |
|---|---|---|
| 3.1 | 레벨 계산 함수 + 정의 테이블 | 단위: 경계값(0,1,4,5,49,50,51), 삭제 후 하락 |
| 3.2 | 업적 판정 엔진 (condition_type별 진행도 계산) | 단위: 각 유형, 재평가가 종류 수를 늘리지 않음 |
| 3.3 | 업적 지급 (ON CONFLICT DO NOTHING), `/achievements*` | 통합: 동시 요청 중복 지급 없음, 삭제 후 유지·진행도 재계산 |
| 3.4 | 이벤트 피드백 판정 (스냅샷 비교) + 템플릿 + 우선순위 | 단위: 첫 평가/새 국가/새 카테고리/최고점 갱신/TOP3 진입/업적/레벨업 동시 발생 |
| 3.5 | 평가 저장 흐름 연결 (트랜잭션 분리, 실패 격리) | 통합: 판정 실패 주입 시 평가는 저장됨 |
| 3.6 | UI: LevelBadge·Progress, AchievementGrid, FeedbackDialog | 수동 + 컴포넌트 |

## Phase 4 — AI Article

**완료 기준**: 기록을 선택하여 블로그 초안을 생성하고 수정 및 내보내기까지 완료할 수 있다.

| # | 작업 | 검증 |
|---|---|---|
| 4.1 | `LlmProvider` 인터페이스, `MockLlmProvider` | 단위 |
| 4.2 | 입력 구성 `buildArticleInput` (최소 정보) | 단위: 누락 필드 제외, 개인정보 미포함 |
| 4.3 | 출력 스키마 검증 + 참조 검증 + Markdown 렌더링(평점은 원본 삽입) | 단위: 잘못된 JSON·타인 ID·없는 사진 거부, 평점 불변 |
| 4.4 | 실제 공급자 어댑터 (결정 [D-10](06-decisions.md)) + 프롬프트 | 수동 통합 테스트(별도 스크립트) |
| 4.5 | `/articles` API, 사용량 제한, 실패 처리 | 통합: 실패 시 평가 데이터 불변, 한도 초과 429 |
| 4.6 | 다중 선택 UI, Generator, Editor, 내보내기 | 수동 + 컴포넌트 |
| 4.7 | 미식 칼럼니스트 업적 연결 | 통합 |

## Phase 5 — Polish & Beta

| # | 작업 | 검증 |
|---|---|---|
| 5.1 | PWA (manifest, SW, 아이콘, 오프라인 폴백) | Lighthouse PWA 설치 가능 |
| 5.2 | 반응형·접근성 점검 (360px, 키보드, 대비) | axe 자동 검사 + 수동 |
| 5.3 | 에러 처리 정비 (전역 에러 경계, 네트워크 오류) | 수동 |
| 5.4 | E2E (Playwright, Mock LLM) — PRD §16 시나리오 10개 | CI 통과 |
| 5.5 | 성능 측정 (목록 p95 500ms, 저장 p95 1s) | 측정 결과 문서화 |
| 5.6 | 배포 (Vercel + API 호스팅 + 관리형 PG + S3 호환), 고아 사진 정리 스크립트 | 스테이징 스모크 테스트 |
| 5.7 | README 배포 절차, 운영 체크리스트 | — |

## 테스트 계획

| 레벨 | 도구 | 대상 | 실행 |
|---|---|---|---|
| 단위 | Vitest (`shared`, `web`), Jest (`api`) | 순수 도메인 함수, 검증 규칙, 서비스(리포지토리 대역) | `npm test`, CI |
| 통합 | Jest + supertest + 실제 PostgreSQL(`tastylog_test`) | 컨트롤러~DB 전 구간, 사용자 격리, 트랜잭션 | `npm run test:integration`, CI(PostgreSQL 서비스 컨테이너) |
| E2E | Playwright (모바일 뷰포트) | PRD §16 시나리오 10개 | Phase 5부터 CI |
| 수동 | 실제 iOS Safari / Android Chrome | 카메라 촬영, 키보드, PWA 설치 | 각 Phase 종료 시 |

**PRD §16 단위 테스트 항목 매핑**

| PRD 항목 | 위치 |
|---|---|
| 평점 유효성 검증 | `packages/shared` `isValidRating` (Phase 1) |
| 랭킹 계산 | `packages/shared` `rankProducts` (Phase 2) |
| 동일 제품 중복 평가 처리 | `normalizeProductName` + 랭킹 대표 선택 + 업적 종류 수 (Phase 1~3) |
| 레벨 계산 | `packages/shared` `computeLevel` (Phase 3) |
| 업적 달성 판정 | `apps/api` gamification (Phase 3) |
| 글 생성 입력 데이터 구성 | `apps/api` articles `buildArticleInput` (Phase 4) |

통합 테스트는 테스트마다 트랜잭션 롤백 대신 **테이블 TRUNCATE**로 격리한다(서비스 내부 트랜잭션과 충돌 방지).

## DoD 추적표 (PRD §20)

| 항목 | Phase |
|---|---|
| 가입·로그인 | 1 |
| 카테고리·제품 등록 | 1 |
| 사진 포함 평가 작성 | 1 |
| 기본·정밀 평가 | 1 |
| 조회·수정·삭제 | 1 |
| 동일 제품 재평가 | 1 (UI 진입점 2) |
| 카테고리별 개인 랭킹 | 2 |
| 평가 기반 통계 | 2 |
| 레벨·칭호 | 3 |
| 업적 자동 판정 | 3 |
| 다중 선택 | 4 |
| AI 초안 생성·편집·저장 | 4 |
| 복사·Markdown 다운로드 | 4 |
| 모바일 반응형 | 1~5 (5에서 점검) |
| PWA 설치 | 5 |
| 사용자별 접근 권한 검증 | 1~4 각 통합 테스트 |
| 핵심 로직 테스트 | 1~4 |
| E2E | 5 |
| 환경 설정 문서화 | 1 (5에서 배포 보완) |
