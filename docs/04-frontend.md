# 04. 프론트엔드 화면 및 컴포넌트 설계

> 기준: PRD §4(UX/디자인), §5(IA), §10(화면). 모든 사용자 노출 문구는 한국어.

## 1. 라우트 구조 (Next.js App Router)

```text
apps/web/src/app/
├── layout.tsx                   # html lang="ko", 폰트, Providers(QueryClient, Toaster)
├── manifest.ts                  # PWA manifest
├── (auth)/
│   └── login/page.tsx           # "카카오로 시작하기" 버튼 하나 (가입·로그인 통합), ?error= 안내, ?next= 전달
└── (app)/
    ├── layout.tsx               # AppShell: 모바일 하단 탭 / 데스크톱 사이드 내비
    ├── page.tsx                 # Screen 01 Home            → /
    ├── reviews/
    │   ├── page.tsx             # Screen 02 Review List     → /reviews
    │   ├── new/page.tsx         # Screen 03 Create          → /reviews/new?productId=
    │   └── [id]/
    │       ├── page.tsx         # Screen 04 Detail          → /reviews/:id
    │       └── edit/page.tsx    # Screen 03 Edit
    ├── rankings/page.tsx        # Screen 05 Rankings        → /rankings
    ├── products/[id]/page.tsx   # 제품 상세(평가 이력)        → /products/:id
    ├── my/
    │   ├── page.tsx             # Screen 06 My Profile      → /my
    │   ├── achievements/page.tsx
    │   └── settings/page.tsx    # 닉네임, 로그아웃, 회원 탈퇴
    └── articles/
        ├── page.tsx             # 초안 목록
        ├── new/page.tsx         # Screen 07 Generator       → /articles/new?ids=a,b,c
        └── [id]/page.tsx        # Screen 08 Editor
```

- `src/proxy.ts`(Next.js 16의 미들웨어 파일): 세션 쿠키가 없으면 `(app)` 경로에서 `/login?next=...`로 리다이렉트하고, 있으면 쿠키 만료를 30일로 다시 맞춘다. 실제 유효성은 API가 판단하며 401 수신 시 로그인으로 이동.
- 1.12 최소 UI의 구현 방식과 범위 차이는 [D-25](06-decisions.md) 참고.
- `/api/*`는 `next.config.ts` rewrites로 API 서버에 프록시.

## 2. 기능(feature) 단위 디렉터리

```text
apps/web/src/
├── components/
│   ├── ui/                 # shadcn/ui 생성 컴포넌트 (button, input, dialog, sheet, tabs, toast ...)
│   └── common/             # 도메인 무관 공용: AppShell, BottomNav, PageHeader, EmptyState,
│                           #   ErrorState, LoadingSkeleton, ConfirmDialog
├── features/
│   ├── auth/               # LoginForm, SignupForm, useMe, useLogout
│   ├── reviews/            # ReviewForm, ReviewCard, ReviewList, ReviewFilters, ...
│   ├── rankings/           # RankingList, RankingItem, Podium
│   ├── achievements/       # LevelBadge, LevelProgress, AchievementGrid, FeedbackToast
│   ├── statistics/         # StatTiles, CountryBreakdown, CategoryBreakdown
│   └── articles/           # ArticleGenerator, ArticleEditor, MarkdownPreview, ExportActions
└── lib/
    ├── api-client.ts       # fetch 래퍼: credentials, 에러 정규화(ApiError), 401 처리
    ├── query-keys.ts       # TanStack Query 키 팩토리
    ├── format.ts           # 날짜(로컬 시간대), 국가명(Intl.DisplayNames ko), 통화(Intl.NumberFormat)
    └── utils.ts            # cn() 등
```

각 feature는 `api.ts`(쿼리·뮤테이션 훅) / `components/` / `schemas.ts`(shared 스키마 재수출·폼 전용 확장)로 구성한다.

## 3. 화면별 설계

### Screen 01 — Home (`/`)

| 영역          | 컴포넌트                                                                   | 데이터                                 |
| ------------- | -------------------------------------------------------------------------- | -------------------------------------- |
| 프로필 요약   | `CriticHeader` (닉네임, `LevelBadge`, `LevelProgress`)                     | `/statistics/summary`                  |
| 누적 통계     | `StatTiles` (평가 수 · 평균 평점 · 국가 수)                                | 〃                                     |
| 최근 평가 3개 | `ReviewCard` × 3 (compact)                                                 | `/tasting-logs?pageSize=3`             |
| 최근 업적     | `AchievementChip` 목록                                                     | `/achievements/me` (unlockedAt 최신 3) |
| 새 평가       | `NewReviewFab` (모바일 하단 우측 플로팅)                                   | —                                      |
| 빈 화면       | `EmptyState` "아직 평가한 음식이 없어요. 첫 번째 맛을 기록해볼까요?" + CTA | 평가 0건                               |

### Screen 02 — Review List (`/reviews`)

- 상단: `SearchInput`(디바운스 300ms) · `ReviewFilters`(카테고리·국가·평점 범위 — 모바일은 `Sheet`) · `SortSelect`
- 필터/정렬/검색 상태는 **URL 쿼리스트링**에 저장 → 뒤로가기·새로고침 시 유지, 상태와 목록이 항상 일치
- 목록: `ReviewCard`(썸네일, 제품명, `StarRating`, 국가 플래그+이름, 평가일, 메모 2줄 말줄임) + 무한 스크롤(`useInfiniteQuery`, 페이지 기반)
- 다중 선택 모드: 헤더 "선택" 버튼 → 카드에 체크박스 → 하단 고정 바 "n개 선택 · 블로그 글 만들기"(1~20개일 때 활성)

### Screen 03 — Review Create/Edit (`/reviews/new`, `/reviews/:id/edit`)

```text
ReviewForm
├── ModeToggle            Quick | Detailed (Detailed는 아래 AttributeSliders 노출)
├── CategorySelect        활성 카테고리가 1개면 숨김(우유 고정 표시)
├── ProductNameInput      자동완성(내 제품 검색) — 선택 시 productId 연결(재평가)
├── PhotoPicker           <input type=file accept="image/*" capture="environment">, 미리보기·제거, 최대 5장
├── RatingInput           0.5 단위 별 10칸 터치 + 숫자 표시 (색상 외 숫자로도 표시)
├── ReviewTextarea        글자 수 n/1000
├── TastedAtInput         기본 현재 시각(로컬), datetime-local
├── CountrySelect         검색 가능한 콤보박스, 최근 사용 국가 상단
├── OptionalDetails       (접힘) 브랜드 · 구매 장소
├── AttributeSliders      Detailed 모드: 카테고리 항목별 1~5 세그먼트 버튼
├── PriceDetails          (접힘, 폼 맨 아래) "가격 (선택)": 정수 금액 + CurrencySelect(국가 선택 시 통화 추천) — D-17
└── StickySaveBar         화면 하단 고정 저장 버튼 (키보드 위로 올라오도록 visualViewport 대응)
```

- 상태: React Hook Form + Zod resolver (`packages/shared`의 `createTastingLogSchema`)
- **임시 입력 유지**: 신규 작성 폼 값을 `localStorage`(`tl:draft:review`)에 디바운스 저장, 저장 성공 시 삭제. 사진은 저장하지 않음(용량) — 복원 시 "사진은 다시 선택해주세요" 안내
- **이탈 확인**: dirty 상태에서 라우트 이동/새로고침 시 `ConfirmDialog` + `beforeunload`
- **중복 방지**: 폼 마운트 시 `clientRequestId = crypto.randomUUID()` 생성, 제출 중 버튼 비활성화. 실패 후 재시도도 같은 ID 사용
- **저장 순서**: 평가 POST → 성공 시 사진을 순차 업로드(진행률 표시) → 실패한 사진은 상세 화면에서 재시도 안내. 실패 시 입력값 보존
- **저장 후**: `FeedbackDialog`/`Toast`로 피드백 표시 → 상세 화면으로 이동. `tasting-logs`, `rankings`, `statistics`, `achievements` 쿼리 무효화

### Screen 04 — Review Detail (`/reviews/:id`)

- `PhotoCarousel` · 제품명/브랜드/카테고리 · `StarRating`(큰 크기) · `AttributeBars` · 메모 · 평가일 · 구매 국가/장소 · 가격(입력한 경우만)
- `ProductHistory`: 같은 제품의 다른 평가 타임라인(대표 평가 표시)
- 액션: 수정 · 삭제(`ConfirmDialog`: "삭제하면 되돌릴 수 없어요. 이미 만든 블로그 초안은 바뀌지 않아요.") · "다시 평가하기"(`/reviews/new?productId=`) · "블로그 글에 추가"(선택 바구니에 추가 후 Reviews 선택 모드로)

### Screen 05 — Rankings (`/rankings`)

- `CategoryTabs` · `CountrySelect`(전체 포함) · `OrderToggle`(최고/최저)
- `Podium`: TOP 3 강조 카드 (1·2·3 숫자 표기로 색상 비의존)
- `RankingList`: 4위 이후, 순위 번호 + 썸네일 + 제품명 + 점수 + 평가 횟수. "TOP 10 / 전체" 토글
- 항목 클릭 → `/products/:id`

### Screen 06 — My (`/my`)

- 프로필(닉네임) · `LevelBadge` + `LevelProgress` + 다음 칭호 안내
- `AchievementGrid` 미리보기 → `/my/achievements`(획득/미획득 탭, 진행도 바, 획득일)
- `CategoryBreakdown`, `CountryBreakdown` (막대 + 숫자)
- 블로그 초안 목록 링크(`/articles`) · 설정(`/my/settings`) · 로그아웃

### Screen 07 — Article Generator (`/articles/new?ids=`)

- 선택한 평가 요약 리스트(제거 가능) · `ArticleTypeSelect`(여행 후기 / 순위 리뷰 / 비교 리뷰, 각 설명 포함)
- 데이터 전송 안내: "선택한 평가의 제품명·평점·메모·국가·날짜가 AI 서비스로 전송돼요. 사진은 전송되지 않아요." (PRD §14.3 동의 명확화) — 최초 1회 체크 후 진행
- 생성 버튼 → `GenerationStatus`(진행 중 애니메이션, 평균 10~30초 안내) → 성공 시 에디터로 이동 / 실패 시 `ErrorState` + 재시도

### Screen 08 — Article Editor (`/articles/:id`)

- 제목 `Input` · 모바일은 `Tabs`(편집 | 미리보기), 데스크톱은 좌우 분할
- `MarkdownEditor`: `textarea` 기반(MVP), 사진 플레이스홀더 삽입 버튼
- `MarkdownPreview`: `react-markdown` + `rehype-sanitize`(XSS 방어, raw HTML 비허용)
- `RelatedPhotos`: 출처 평가 사진 그리드 → 탭하면 커서 위치에 플레이스홀더 삽입, 개별 다운로드
- `ExportActions`: 클립보드 복사(Clipboard API), Markdown 다운로드(`/export`)
- 저장: 명시적 저장 버튼 + 이탈 시 확인

## 4. 공용 컴포넌트

| 컴포넌트                  | 설명                                                   | 접근성                                   |
| ------------------------- | ------------------------------------------------------ | ---------------------------------------- |
| `StarRating`              | 읽기 전용 별점, 숫자 병기                              | `aria-label="평점 4.5점 (5점 만점)"`     |
| `RatingInput`             | 0.5 단위 입력                                          | `role="slider"`, 좌우 화살표 키 0.5 증감 |
| `BottomNav`               | 홈·평가·랭킹·마이 4탭                                  | `nav aria-label`, 현재 탭 `aria-current` |
| `AppShell`                | md 미만: 하단 탭, md 이상: 좌측 사이드바 + 넓은 콘텐츠 |                                          |
| `EmptyState`/`ErrorState` | 아이콘 + 문구 + CTA                                    |                                          |
| `FeedbackDialog`          | 업적/레벨 축하. 우선순위 1개 강조 + 나머지 요약 한 줄  | 포커스 트랩, Esc 닫기                    |
| `CountryFlag`             | 국기 이모지 + 국가명(색상만 의존 금지)                 |                                          |

## 5. 디자인 토큰

```css
/* globals.css (Tailwind v4 @theme) — 초안 */
--background: #fff9f0; /* 크림 */
--card: #ffffff;
--foreground: #2b2a28;
--muted-foreground: #6f6a62; /* 크림 배경 대비 4.5:1 이상 확인 */
--primary: #e8875b; /* 부드러운 테라코타 */
--accent: #f6d58e; /* 버터 옐로 — 별점 */
--radius: 1rem; /* 둥근 카드 */
```

- 터치 타깃 최소 44×44px, 본문 16px(iOS 확대 방지), 360px 폭 기준 레이아웃
- 다크 모드는 MVP 범위 밖(토큰 구조만 호환되게 유지)

## 6. 상태 관리 원칙

| 종류                 | 도구                                                                  |
| -------------------- | --------------------------------------------------------------------- |
| 서버 상태            | TanStack Query (staleTime 30s, 포커스 시 재조회)                      |
| URL 상태             | 목록 필터·정렬·랭킹 조건 → searchParams                               |
| 폼 상태              | React Hook Form                                                       |
| 영속 로컬 상태       | localStorage (작성 중 폼, AI 전송 안내 확인 여부, 블로그 선택 바구니) |
| 전역 클라이언트 상태 | 사용하지 않음 (필요해지면 그때 도입)                                  |

## 7. PWA

- `app/manifest.ts`: name "Tasty Log", short_name, `display: standalone`, theme/background color, 192/512 아이콘(maskable 포함)
- Service Worker: 정적 자산(Next 빌드 산출물, 아이콘, 폰트)만 캐시. `/api/*` 응답은 캐시하지 않음(개인 데이터·사진 비공개 원칙)
- 오프라인 시 "인터넷 연결을 확인해주세요" 폴백 페이지
- 구현 도구는 Phase 5에서 확정 ([D-12](06-decisions.md))
