# CLAUDE.md — travel-chatbot-admin

이 저장소 고유의 사실만 적는다. 스택·FSD·컨벤션 등 팀 표준은 아래 `@import` 규칙이 정본이다.

## 구조 (pnpm workspace + Turborepo)

```
apps/admin      # 관리자 앱 — 한글 전용(i18n 없음), 로그인 + AdminLayout 셸
apps/service    # 서비스 앱 — vue-i18n, SiteHeader/SiteFooter 레이아웃
packages/shared # @travel-chatbot-admin/shared — 공용 컴포넌트·컴포저블·스토어·lib 의 단일 원본
packages/config # @travel-chatbot-admin/config — 공용 설정 자리(현재 스텁)
```

- 각 앱은 `src/{app,pages,widgets,features,entities,shared}` FSD 구조.
- 공용 UI·스토어·유틸은 앱에 복사하지 말고 `packages/shared` 에 추가 + `src/index.ts` 에서 export.
  앱은 `@/shared/ui`·`@/shared/stores`·`@/shared/lib` 배럴로 소비한다(`export *` 재-export).
- 포트: Storybook admin 6006 / service 6007, E2E 프리뷰 admin 4173 / service 4174 (반드시 서로 달라야 함).

## 요구사항

- **node >= 26** (`.npmrc` `engine-strict=true`), **pnpm 10** (`packageManager` — corepack 이 고정).

## 명령어

| 명령어                                                  | 설명                                      |
| ------------------------------------------------------- | ----------------------------------------- |
| `pnpm install`                                          | 의존성 설치 (+ husky 초기화)              |
| `pnpm dev` / `build` / `lint` / `test`                  | turbo 로 전 앱·패키지에 실행              |
| `pnpm type-check` / `test:e2e`                          | 〃                                        |
| `pnpm --filter @travel-chatbot-admin/admin dev`         | 특정 앱만 실행                            |
| `pnpm --filter @travel-chatbot-admin/service storybook` | 특정 앱 Storybook                         |
| `pnpm size`                                             | 번들 예산 검사 (`.size-limit.json`)       |
| `pnpm docker:build:<admin\|service>`                    | 앱별 이미지 빌드 (컨텍스트 = 저장소 루트) |
| `pnpm commit`                                           | 대화형 Conventional Commit                |

## lint-staged 위임

루트 `.lintstagedrc.json` 은 **prettier 포맷만** 한다. 린트(oxlint → eslint)는 린터가 앱 레벨 의존성이라
각 앱의 `.lintstagedrc.json` 이 담당한다.

## 팀 표준 규칙

@.claude/rules/00-core.md
@.claude/rules/05-working-with-claude.md
@.claude/rules/06-response-style.md
@.claude/rules/10-guardrails.md
@.claude/rules/15-working-sessions.md
@.claude/rules/20-project-structure.md
@.claude/rules/35-accessibility.md
@.claude/rules/36-motion-and-interaction.md
@.claude/rules/37-figma-to-code.md
@.claude/rules/40-api-types.md
@.claude/rules/50-testing-quality.md
@.claude/rules/70-git-and-reviews.md
@.claude/rules/80-security-and-secrets.md
@.claude/rules/90-ci.md
@.claude/rules/vue/code-style.md
@.claude/rules/vue/error-handling.md
@.claude/rules/vue/i18n.md
@.claude/rules/vue/state-and-data.md
