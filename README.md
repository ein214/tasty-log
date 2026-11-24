# Tasty Log

> 나만의 입맛으로 세상을 평가하다.

먹어본 제품을 사진·평점·시음평으로 기록하고, 개인 랭킹·업적·AI 블로그 초안으로 이어지는 **개인 미식 평론가** 서비스입니다. 모바일 우선 PWA로 개발합니다.

- 요구사항: [docs/00-prd-v1.0.md](docs/00-prd-v1.0.md)
- 설계 문서: [docs/](docs/README.md) — 아키텍처, ERD, API, 화면 설계, 작업 계획, 결정 로그, 리스크

## 구성

```text
apps/
  web/        Next.js 16 (App Router) · React 19 · Tailwind CSS 4 · shadcn/ui
  api/        NestJS 12 · TypeORM 1.x · PostgreSQL
packages/
  shared/     프론트·백 공유 계약 (상수, 검증 함수, 스키마)
docs/         설계 문서
```

npm workspaces 모노레포입니다. 브라우저는 웹 서버의 `/api/*`만 호출하고, Next.js가 API 서버로 프록시합니다.

## 요구 사항

- Node.js 22 (`.nvmrc`) — `nvm use`
- npm 10
- PostgreSQL 17 — Docker(`docker compose`) 또는 로컬 설치

## 로컬 실행

```bash
npm install
```

```bash
npm run db:up
```

Docker 없이 로컬 PostgreSQL을 쓴다면 `tastylog`, `tastylog_test` 데이터베이스를 만들고 아래 `.env`의 `DATABASE_URL`을 그 주소로 바꿉니다.

```bash
cp apps/api/.env.example apps/api/.env
```

```bash
cp apps/web/.env.example apps/web/.env.local
```

```bash
npm run db:migrate
```

```bash
npm run dev
```

| 주소                                | 내용             |
| ----------------------------------- | ---------------- |
| http://localhost:3000               | 웹               |
| http://localhost:4000/api/v1/health | API 헬스체크     |
| http://localhost:4000/api/docs      | Swagger (개발용) |

## 품질 검사

| 명령                | 내용                                                      |
| ------------------- | --------------------------------------------------------- |
| `npm run check`     | 포맷 검사 + 타입 검사 + 린트 + 단위 테스트 (커밋 전 실행) |
| `npm run typecheck` | 전체 워크스페이스 TypeScript 검사 (strict)                |
| `npm run lint`      | api·shared: oxlint / web: ESLint(next)                    |
| `npm run test`      | 단위 테스트 (Vitest)                                      |
| `npm run test:e2e`  | API 통합 테스트 (실제 PostgreSQL `tastylog_test` 필요)    |
| `npm run build`     | 전체 빌드                                                 |

통합 테스트 DB 주소는 `TEST_DATABASE_URL`로 바꿀 수 있습니다 (기본: Docker의 `postgres://tastylog:tastylog@localhost:5434/tastylog_test`).

## 환경 변수

| 앱  | 변수           | 설명                                                |
| --- | -------------- | --------------------------------------------------- |
| api | `NODE_ENV`     | `development` · `test` · `production`               |
| api | `PORT`         | 기본 4000                                           |
| api | `DATABASE_URL` | PostgreSQL 연결 문자열 (필수)                       |
| api | `DATABASE_SSL` | 관리형 DB에서 TLS가 필요하면 `true`                 |
| web | `API_ORIGIN`   | `/api/*` 프록시 대상 (기본 `http://localhost:4000`) |

API는 기동 시 환경변수를 검증하며, 누락·형식 오류가 있으면 바로 종료합니다.

## 데이터베이스 마이그레이션

스키마는 TypeORM 마이그레이션으로만 바꿉니다 (`synchronize` 사용 안 함). 새 마이그레이션은 `apps/api/src/database/migrations/`에 추가하고 같은 폴더의 `index.ts`에 등록합니다.

```bash
npm run db:migrate
```

## 배포

Phase 5에서 확정합니다. 현재 기본안은 [docs/06-decisions.md D-13](docs/06-decisions.md)을 참고하세요 (웹 Vercel, API 관리형 Node 호스팅, 관리형 PostgreSQL, S3 호환 스토리지).

## 진행 상황

[docs/05-work-plan.md](docs/05-work-plan.md)의 Phase별 계획을 따릅니다.

- [x] 설계 문서
- [x] Phase 1.1–1.6 프로젝트 초기화 및 기본 환경
- [ ] Phase 1.7– 스키마, 인증, 평가 CRUD, 이미지 업로드
