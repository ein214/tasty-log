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

| 앱  | 변수                                                              | 설명                                                                                   |
| --- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| api | `NODE_ENV`                                                        | `development` · `test` · `production`                                                  |
| api | `PORT`                                                            | 기본 4000                                                                              |
| api | `DATABASE_URL`                                                    | PostgreSQL 연결 문자열 (필수)                                                          |
| api | `DATABASE_SSL`                                                    | 관리형 DB에서 TLS가 필요하면 `true`                                                    |
| api | `WEB_ORIGIN`                                                      | 웹 주소. 로그인 후 이동·Origin 검증 (기본 `http://localhost:3000`)                     |
| api | `TRUST_PROXY`                                                     | 신뢰할 프록시 (기본 `loopback`, rate limit의 클라이언트 IP 판단)                       |
| api | `RATE_LIMIT_PER_MINUTE`                                           | 로그인 IP당 분당 한도 (기본 30)                                                        |
| api | `KAKAO_REST_API_KEY` · `KAKAO_CLIENT_SECRET` · `KAKAO_ADMIN_KEY`  | 카카오 로그인·연결 끊기 (운영 필수, 개발에선 비우면 로그인만 비활성)                   |
| api | `KAKAO_REDIRECT_URI`                                              | Kakao Developers에 등록한 값 (기본 `http://localhost:3000/api/v1/auth/kakao/callback`) |
| api | `STORAGE_DRIVER`                                                  | 사진 저장소 `local`(기본, `.storage/`) · `s3`(운영 필수)                               |
| api | `S3_BUCKET` · `S3_ENDPOINT` · `S3_REGION` · `S3_FORCE_PATH_STYLE` | S3 호환 저장소 설정 (인증은 `AWS_ACCESS_KEY_ID`·`AWS_SECRET_ACCESS_KEY`)               |
| web | `API_ORIGIN`                                                      | `/api/*` 프록시 대상 (기본 `http://localhost:4000`)                                    |

API는 기동 시 환경변수를 검증하며, 누락·형식 오류가 있으면 바로 종료합니다.

## 카카오 로그인 설정

로그인은 카카오 전용입니다 ([D-03](docs/06-decisions.md)). 키가 없어도 앱은 뜨지만 로그인 버튼을 누르면 "사용할 수 없어요" 안내가 나옵니다. 통합 테스트는 가짜 카카오 클라이언트를 쓰므로 키가 필요 없습니다.

1. [Kakao Developers](https://developers.kakao.com)에서 애플리케이션을 만들고 카카오 로그인을 켭니다.
2. Redirect URI에 `http://localhost:3000/api/v1/auth/kakao/callback`을 등록합니다.
3. 보안 메뉴에서 Client Secret을 만들고 활성화합니다.
4. 동의항목에서 닉네임을 "선택 동의"로 둡니다 (이메일 등 다른 항목은 받지 않습니다).
5. REST API 키, Client Secret, Admin 키를 `apps/api/.env`의 `KAKAO_*`에 넣습니다. 키는 커밋하지 않습니다.

## 사진 저장소

개발 기본값은 `apps/api/.storage/` 폴더입니다(git 제외). S3 호환 저장소를 쓰려면 `docker compose up -d minio`로 MinIO를 띄우고 콘솔(http://localhost:9001, `tastylog` / `tastylog-secret`)에서 버킷 `tastylog-photos`를 만든 뒤 `apps/api/.env.example`의 S3 예시를 켜세요. 버킷은 공개하지 않습니다(사진은 API가 소유자 확인 후 전달).

## 데이터베이스 마이그레이션

스키마는 TypeORM 마이그레이션으로만 바꿉니다 (`synchronize` 사용 안 함). 새 마이그레이션은 `apps/api/src/database/migrations/`에 추가하고 같은 폴더의 `index.ts`에 등록합니다.

```bash
npm run db:migrate
```

## 배포

1단계는 웹 Vercel, API Render 무료, DB Neon, 사진 Cloudflare R2입니다([D-13](docs/06-decisions.md)). API는 컨테이너 이미지 하나로 배포하고([D-30](docs/06-decisions.md)), 컨테이너가 시작할 때 마이그레이션을 먼저 실행해 실패하면 서버를 띄우지 않습니다([D-31](docs/06-decisions.md)). Render 설정은 [`render.yaml`](render.yaml)에 있습니다.

```bash
# 저장소 루트에서 운영 이미지 빌드·로컬 실행
docker build -f apps/api/Dockerfile -t tastylog-api .
docker run --rm --env-file <운영 형식 env 파일> -p 4000:4000 tastylog-api
```

운영 API 환경변수 (헬스 체크 경로 `/api/v1/health`, Swagger는 운영에서 꺼짐). 아래 운영 검증은 모두 마이그레이션 전에 실행됩니다.

- **Neon 연결 문자열**: 스키마 마이그레이션은 Neon 권장대로 직접 연결을 쓰고, API 인스턴스가 하나라 앱도 같은 주소를 씁니다(D-31). `sslmode=verify-full`로 적습니다. 사용 중인 pg 8.23은 `sslmode` 생략·`require`·`verify-ca`도 `verify-full`(인증서·호스트 검증)로 처리하지만, `require`는 경고를 내고 libpq 호환 모드(`uselibpqcompat=true`)에서는 검증 없이 암호화만 하는 뜻으로 바뀌므로 명시적으로 `verify-full`을 씁니다.
- **`NODE_ENV`**: 이미지 기본값이 `production`입니다. 실행 환경에서 다른 값으로 덮어쓰지 않습니다.

| 변수                                                             | 예시 형식                                                                                 | 필수        | 비밀 | 비고                                                                                                                                                      |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ----------- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                                       | `production`                                                                              | 이미지 고정 |      | Dockerfile `ENV`                                                                                                                                          |
| `PORT`                                                           | `10000`                                                                                   | Render 제공 |      | Render가 자동으로 넣는다                                                                                                                                  |
| `DATABASE_URL`                                                   | `postgres://<user>:<password>@<endpoint>.<region>.aws.neon.tech/<db>?sslmode=verify-full` | 필수        | 비밀 | Neon **직접 연결**(pooler 아님, 호스트에 `-pooler` 없음). `DATABASE_SSL=true`와 함께 `sslmode=disable`·`allow`·`prefer`·`no-verify`·`ssl=0`이면 기동 실패 |
| `DATABASE_SSL`                                                   | `true`                                                                                    | 필수        |      | 운영에서 생략하면 기동 실패. URL에 `sslmode`가 있으면 pg가 URL을 우선한다                                                                                 |
| `WEB_ORIGIN`                                                     | `https://<프로젝트>.vercel.app`                                                           | 필수        |      | https만, localhost 불가                                                                                                                                   |
| `KAKAO_REDIRECT_URI`                                             | `https://<프로젝트>.vercel.app/api/v1/auth/kakao/callback`                                | 필수        |      | `WEB_ORIGIN` + `/api/v1/auth/kakao/callback`과 정확히 같아야 함(같은 출처 프록시), Kakao Developers 등록 값과 같게                                        |
| `KAKAO_REST_API_KEY` · `KAKAO_CLIENT_SECRET` · `KAKAO_ADMIN_KEY` | (카카오 콘솔 값)                                                                          | 필수        | 비밀 |                                                                                                                                                           |
| `STORAGE_DRIVER`                                                 | `s3`                                                                                      | 필수        |      | 운영에서 `local`이면 기동 실패                                                                                                                            |
| `S3_BUCKET`                                                      | `tastylog-photos`                                                                         | 필수        |      |                                                                                                                                                           |
| `S3_ENDPOINT`                                                    | `https://<account-id>.r2.cloudflarestorage.com`                                           | R2면 필수   |      | https만. AWS S3면 비우고 `S3_REGION`을 실제 리전으로                                                                                                      |
| `S3_REGION`                                                      | `auto`                                                                                    | 기본값      |      | R2는 `auto`                                                                                                                                               |
| `AWS_ACCESS_KEY_ID` · `AWS_SECRET_ACCESS_KEY`                    | (R2 API 토큰)                                                                             | 필수        | 비밀 | 비어 있으면 기동(마이그레이션) 전에 실패. 키의 유효성·권한은 실제 업로드·조회 때 확인된다                                                                 |
| `TRUST_PROXY`                                                    | R5.1에서 결정                                                                             | 기본값      |      | 기본 `loopback`의 위험은 D-30 참고                                                                                                                        |
| `RATE_LIMIT_PER_MINUTE`                                          | `30`                                                                                      | 기본값      |      |                                                                                                                                                           |

## 진행 상황

[docs/05-work-plan.md](docs/05-work-plan.md)의 Phase별 계획을 따릅니다.

- [x] 설계 문서
- [x] Phase 1.1–1.6 프로젝트 초기화 및 기본 환경
- [x] Phase 1.7 스키마 마이그레이션
- [x] Phase 1.8 카카오 로그인 (실제 카카오 연동은 키 설정 후 수동 확인 필요)
- [x] Phase 1.9 카테고리·제품 API
- [x] Phase 1.10 평가 CRUD API
- [x] Phase 1.11 사진 업로드 API (S3 실연동은 미검증)
- [x] Phase 1.12 최소 UI (로그인·작성·목록·상세)
- [ ] Phase 2 Critic Experience
