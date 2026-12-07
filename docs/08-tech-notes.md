# 08. 기술 정리 — 코드에서 꼭 알아야 할 것

> 2026-12-07 기준. 설계 문서(01~04)가 "무엇을 만들까"라면, 이 문서는 "지금 코드가 실제로 어떻게 동작하고, 왜 그렇게 했는가"다. 면접에서 설명할 수 있는 수준을 목표로 한다. 결정의 자세한 배경은 [06-decisions](06-decisions.md)의 D-번호를 따라간다.

## 1. 전체 구조 한 장

```text
[갤럭시 폴드 브라우저]
      │  https://<web>.vercel.app  (같은 출처: 화면 + /api/*)
      ▼
[Next.js 16 웹 — Vercel]  ── /api/* rewrite 프록시 ──▶  [NestJS 12 API — Render, Docker]
  · 서버 컴포넌트가 API 조회                               │            │
  · proxy.ts: 쿠키 없으면 /login                            ▼            ▼
                                                    [Neon PostgreSQL]  [Cloudflare R2]
                                                     (평가·제품·세션)   (사진 WebP, 비공개)
```

| 레이어    | 위치                                                       | 한 줄 요약                                                          |
| --------- | ---------------------------------------------------------- | ------------------------------------------------------------------- |
| 공용 규칙 | `packages/shared`                                          | 평점·길이 상수, 정규화, 국가·통화 코드. 웹과 API가 같은 규칙을 쓴다 |
| API       | `apps/api`                                                 | NestJS. 인증·평가·제품·사진. DB 접근은 대부분 SQL 직접 작성(D-23)   |
| 웹        | `apps/web`                                                 | Next.js App Router. 조회는 서버 컴포넌트, 폼만 클라이언트(D-25)     |
| 인프라    | `apps/api/Dockerfile`, `render.yaml`, `docker-compose.yml` | 운영 이미지 하나(D-30), 로컬은 Docker PostgreSQL                    |

## 2. 요청 하나가 지나가는 길

1. 브라우저가 `/reviews`를 연다 → `apps/web/src/proxy.ts`가 세션 쿠키 유무만 보고, 없으면 `/login?next=/reviews`로 보낸다. **유효성 판단은 하지 않는다**(API의 몫).
2. 서버 컴포넌트가 `lib/server-api.ts`로 API를 부르며 쿠키를 전달한다.
3. 브라우저에서 직접 부르는 요청(`/api/v1/...`)은 `next.config.ts`의 `rewrites`가 API로 넘긴다. 브라우저 입장에서는 같은 출처라 **CORS가 필요 없고 세션 쿠키가 1st-party**다.
4. API 진입: `app.setup.ts` — `/api/v1` prefix, `ValidationPipe(whitelist, forbidNonWhitelisted)`로 DTO에 없는 필드는 거부, 운영에서는 Swagger 꺼짐.
5. 전역 `SessionGuard`(`modules/auth/session.guard.ts`)가 **기본 거부**: `@Public()`이 없으면 유효한 세션이 있어야 통과한다.
6. 상태 변경 요청은 `common/http/origin-check.ts`가 `Origin` 헤더를 웹 주소와 비교한다(CSRF 2차 방어).
7. 서비스가 SQL을 실행할 때 **항상 `user_id` 조건**을 건다 → 다른 사람 데이터는 404.
8. 오류는 `common/errors/http-exception.filter.ts`가 공통 형식(`code`, 한국어 `message`, 필드별 `details`)으로 바꾼다.

## 3. 인증 — 비밀번호 없는 카카오 로그인 (D-03)

| 단계      | 코드                                   | 핵심                                                                                                  |
| --------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 시작      | `auth.controller.ts` `GET /auth/kakao` | 랜덤 `state`(24바이트)를 httpOnly 쿠키에 담고 카카오로 리다이렉트 (`oauth-state.ts`)                  |
| 콜백      | `GET /auth/kakao/callback`             | 쿠키 state와 카카오가 돌려준 state를 **상수 시간 비교**(`timingSafeEqual`) → OAuth CSRF 방어          |
| 토큰 교환 | `kakao/http-kakao.client.ts`           | 서버에서 Client Secret으로 교환, 응답은 Zod로 검증, 5초 타임아웃. **카카오 토큰은 저장하지 않는다**   |
| 세션 발급 | `sessions.service.ts`                  | 랜덤 토큰은 쿠키에만, DB에는 **SHA-256 해시만** 저장. 30일 슬라이딩(1시간마다 연장)                   |
| 쿠키      | `auth.cookies.ts`                      | `httpOnly`, `SameSite=Lax`, 운영에서 `Secure`                                                         |
| 이동      | `sanitizeNextPath` (shared)            | 로그인 후 `next`는 `/`로 시작하는 내부 경로만 → 오픈 리다이렉트 방지                                  |
| 탈퇴      | `auth.service.ts`                      | 최근 10분 내 로그인한 세션만 허용(재인증), 데이터 즉시 삭제 후 카카오 연결 끊기(실패해도 탈퇴는 완료) |

**면접 포인트**: "비밀번호를 받지 않아서 유출·무차별 대입·재사용 공격면 자체가 없다. 대신 OAuth 구현 결함(state 미검증, 오픈 리다이렉트)이 위험이라 그 두 가지를 테스트로 고정했다(검사를 일부러 끄면 테스트가 실패하는 것까지 확인)."

## 4. 데이터 격리 — IDOR 방지 (R-07)

- 모든 조회·수정·삭제 SQL에 `WHERE ... AND user_id = $n`. 예: `tasting-logs.service.ts`의 `update`(`FOR UPDATE OF tl` + `user_id` 조건), `remove`(`DELETE ... WHERE id = $1 AND user_id = $2 RETURNING id`).
- DB에서도 강제: 평가가 다른 사용자의 제품을 가리키지 못하게 **복합 FK**(제품 id + user_id)를 둔다(02-database).
- 다른 사람 리소스는 403이 아니라 **404** — 존재 여부도 알려주지 않는다.
- 엔드포인트마다 "다른 사용자로 접근 → 404" 통합 테스트가 있다.

## 5. 동시성과 중복 방지

| 문제                                 | 해법                                                                                                                                           | 코드                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| 저장 버튼 더블탭·재전송으로 평가 2개 | 폼이 `clientRequestId = crypto.randomUUID()`를 만들고, DB 유니크 제약 + `ON CONFLICT DO NOTHING`. 같은 ID면 기존 평가를 200으로 돌려준다(멱등) | `review-form.tsx`, `tasting-logs.service.ts` `create`               |
| 같은 제품이 표기 차이로 여러 개      | 정규화 키(NFKC → trim → 공백 축약 → 소문자) + 유니크 제약 + `ON CONFLICT` find-or-create. 동시 8건도 1개만 생성                                | `products.service.ts` `findOrCreate`, shared `normalizeProductText` |
| 동시 업로드로 사진 5장 초과          | 트랜잭션에서 평가 행을 `FOR UPDATE`로 잠근 뒤 개수 확인                                                                                        | `photos.service.ts` `upload`                                        |
| 이모지 길이 계산 오류로 500          | 코드 포인트 기준 길이 검사(`CharLength`)로 DB 제약과 일치                                                                                      | `common/validation/decorators.ts`                                   |

## 6. 사진 파이프라인 (D-06, D-24)

1. **브라우저**: 업로드 전에 긴 변 2560px JPEG로 줄인다(HEIC·큰 원본 대응, Vercel 프록시 크기 제한 R-10 회피).
2. **API**: 소유 확인 → `image-processing.ts`의 sharp가 **실제로 디코딩**해서 형식을 판별(확장자·MIME 헤더를 믿지 않음), 4천만 픽셀 한도(압축 폭탄 방지), 회전 보정, **EXIF/GPS 제거**, WebP 2장(2048 / 400) 생성. 원본은 저장하지 않는다.
3. **저장 순서**: 파일을 먼저 R2에 쓰고 → DB 트랜잭션. DB 단계가 실패하면 쓴 파일을 지운다(보상). 평가 삭제·탈퇴 때는 키 prefix(`사용자/평가/`)로 파일을 정리한다.
4. **조회**: 버킷은 완전 비공개. `GET /photos/:id`에서 API가 소유를 확인하고 스트리밍한다(`private` 캐시, `nosniff`).

## 7. 배포와 운영 (R4, D-13·D-30·D-31)

| 주제           | 지금 구조                                                                                                                                                       | 왜                                                                                                                                         |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 실행 단위      | 멀티 스테이지 `apps/api/Dockerfile` — shared·api만 빌드, 런타임엔 devDependencies 없음, `node` 사용자, `NODE_ENV=production` 기본값                             | Render와 나중의 EC2(D-28)에서 **같은 이미지**를 실행. 바뀌는 건 "어디서 실행하나"뿐                                                        |
| 마이그레이션   | 컨테이너 시작 명령 `migration:run && exec node dist/main.js`                                                                                                    | Render 무료에는 pre-deploy 명령이 없다. 실패하면 서버가 뜨지 않아 새 코드가 옛 스키마로 돌지 않는다. `exec`로 node가 SIGTERM을 직접 받는다 |
| 운영 설정 검증 | `config/env.ts` — 운영이면 **마이그레이션 전에** 검사: DB TLS(`sslmode`와 충돌 금지), 웹 주소 https·비localhost, 카카오 콜백 = 웹 주소 + 경로, S3 https·키 존재 | 잘못된 설정으로 "떠 있지만 고장난" 서버를 막는다(R-20). 실제로 첫 Render 배포에서 잘못된 콜백 주소를 잡아 DB를 건드리기 전에 멈췄다        |
| 설정의 코드화  | `render.yaml` — Docker·Free·Singapore·헬스 체크·`checksPass`, 비밀은 `sync: false`                                                                              | 대시보드 클릭 대신 저장소에 남긴다. 비밀은 저장소에 두지 않는다                                                                            |
| 배포 게이트    | main 보호(PR·CI 필수) + `autoDeployTrigger: checksPass`                                                                                                         | 테스트가 깨진 코드는 자동 배포되지 않는다. 단 최초 적용·수동 배포·Blueprint 동기화는 별도라 CI를 직접 확인                                 |
| DB 연결        | Neon **직접 연결** + `sslmode=verify-full`                                                                                                                      | 스키마 마이그레이션은 직접 연결이 권장. 인스턴스가 하나라 pooler가 필요 없다                                                               |
| 비밀 관리      | 로컬 `.env`(git 제외, 운영 값은 주석 보관), 운영은 Render 대시보드. GitHub Secret scanning·Push protection                                                      | 키가 저장소에 들어가는 순간 GitHub가 막는다                                                                                                |

**알려진 한계**(다음에 정할 것):

- `TRUST_PROXY` 기본값 `loopback` — Render·Vercel 뒤에서는 모든 사용자가 rate limit 한 칸을 공유한다. R5.1에서 프록시 구조에 맞춰 정한다. 너무 넓게 열면 `X-Forwarded-For` 위조로 우회된다.
- Render 무료 인스턴스는 15분 유휴 후 잠든다(콜드 스타트). R6에서 측정해 D-28(AWS 이전) 조건으로 쓴다.
- rate limit 저장소가 프로세스 메모리(D-21) — 인스턴스가 늘면 공유 저장소가 필요하다.
- 마이그레이션은 이전 코드와 호환되게 써야 한다. 배포 중 잠깐 옛 인스턴스가 새 스키마 위에서 돌고, 헬스 체크 실패로 배포가 취소돼도 이미 커밋된 마이그레이션은 남는다.

## 8. 테스트 전략

| 레벨     | 도구                                 | 무엇을                                                 | 실행                                        |
| -------- | ------------------------------------ | ------------------------------------------------------ | ------------------------------------------- |
| 단위     | Vitest                               | 순수 규칙(정규화, 검증, OAuth state, 환경변수 검증)    | `npm run check`                             |
| 통합     | Vitest + supertest + 실제 PostgreSQL | 컨트롤러~DB 전 구간, 사용자 격리, 동시성, 멱등 (151개) | `npm run test:e2e` (테이블 TRUNCATE로 격리) |
| 컨테이너 | Docker(amd64)                        | 운영 이미지 기동, 잘못된 설정 7가지 거부               | R4.1에서 수동                               |

**"테스트를 검증하는" 습관**: 중요한 보안 검사(state 검증, 재인증, 사용자 조건, `ON CONFLICT`, 업로드 잠금)는 일부러 끈 상태에서 통합 테스트가 실패하는지 확인한 뒤 원복했다(05-work-plan 각 결과 표). 테스트가 통과만 하고 아무것도 지키지 않는 상황을 막는다.

## 9. 작업 방식 (D-29)

- 단위마다 브랜치 → 워커(Claude 또는 GPT/Codex) 구현 → **다른 모델이 교차 리뷰** → 반영 → PR → CI → 사용자 승인 병합.
- R4.1 예: Claude 구현 → GPT 리뷰(차단 0, 권장 9) → 반영 → PR #4. 리뷰가 실제로 찾은 것: `sslmode=disable`이 `DATABASE_SSL=true`를 무력화하는 문제, 엔드포인트 누락 시 헬스는 통과하고 업로드만 실패하는 문제, https 접두사 문자열 비교의 허점.
- 워커 권한은 `.claude/settings.json` 허용 목록으로 제한하고, `.env` 읽기·`.claude`·`.github` 수정·강제 푸시는 막는다.

## 10. 면접 질문으로 정리

| 질문                          | 짧은 답                                                                                  | 근거           |
| ----------------------------- | ---------------------------------------------------------------------------------------- | -------------- |
| 왜 Vercel+Render로 시작했나?  | 비용 0으로 먼저 실사용 → 한계(콜드 스타트)를 측정해서 AWS 이전 근거로 삼으려고           | D-13, D-28     |
| 왜 Docker로 배포했나?         | 같은 이미지를 Render와 EC2에서 실행, 운영 런타임을 코드로 통제(비 root, dev 의존성 제외) | D-30           |
| 마이그레이션은 언제 도나?     | 컨테이너 시작 시 먼저. 실패하면 서버가 안 뜬다. 무료 플랜에 pre-deploy가 없어서          | D-31           |
| 운영 설정 실수는 어떻게 막나? | 시작 전 환경변수 검증. 실제 첫 배포에서 잘못된 콜백 주소를 마이그레이션 전에 잡았다      | `env.ts`, R4.2 |
| CSRF는?                       | SameSite=Lax 쿠키 + 상태 변경 요청의 Origin 검사, OAuth는 state 상수 시간 비교           | D-03, R-14     |
| IDOR은?                       | 모든 SQL에 user_id, 복합 FK, 타 사용자 404 통합 테스트                                   | R-07           |
| 중복 요청은?                  | clientRequestId 유니크 + ON CONFLICT 멱등 저장                                           | R-02           |
| 사진 업로드 보안은?           | 실제 디코딩 형식 판별, 픽셀 한도, EXIF 제거, 비공개 버킷 + API 소유 확인 스트리밍        | D-06, D-24     |
| 세션은 어떻게 저장하나?       | 랜덤 토큰은 쿠키에만, DB엔 SHA-256 해시. 30일 슬라이딩, 로그인 시 교체                   | D-03           |
