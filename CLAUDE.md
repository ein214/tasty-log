# Tasty Log

개인 미식 평론가 PWA. 설계 문서는 [docs/](docs/README.md), 작업 순서는 [docs/05-work-plan.md](docs/05-work-plan.md).

- 코딩 작업에는 `ponytail` 스킬(full, `.claude/skills/ponytail/SKILL.md`)을 적용한다: 요청하지 않은 추상화·옵션·의존성을 만들지 않고, 가장 작은 완전한 변경을 고른다. 검증·보안·데이터 보호와 테스트는 줄이지 않는다.
- 결정은 `docs/06-decisions.md`(D-번호)에 기록한다. `docs/adr/`·`GLOSSARY.md`를 따로 만들지 않는다.
- 사용자 노출 문구는 한국어.
- 기능마다 `npm run check`와 API 통합 테스트(`npm run test:e2e`)를 통과시킨 뒤 커밋한다.
- 작업 방식은 D-29: 단위마다 브랜치·PR, `main` 직접 푸시 금지, 비밀 키는 커밋·채팅에 남기지 않는다. 다음 할 일은 `docs/05-work-plan.md` 맨 위.
