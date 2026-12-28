# travel-chatbot-app

카카오 여행 챗봇 "가자고"의 백엔드와 어드민 프론트엔드를 한 저장소에 둔다.
두 저장소를 git 이력을 유지한 채 합쳤다 — 계획과 배경은
[frontend/docs/monorepo-merge-plan.md](frontend/docs/monorepo-merge-plan.md).

| 디렉터리               | 내용                                                              | 배포                                               |
| ---------------------- | ----------------------------------------------------------------- | -------------------------------------------------- |
| [backend/](backend/)   | NestJS 챗봇 서버 (옛 `travel-chatbot-app`)                        | GitHub Actions → Oracle 서버 `/opt/gajago/backend` |
| [frontend/](frontend/) | pnpm + Turborepo 어드민·서비스 앱 (옛 `travel-chatbot-app-admin`) | Cloudflare — Root directory `frontend`             |

- `backend/` 만 고친 커밋은 백엔드만, `frontend/` 만 고친 커밋은 프론트만 배포된다.
  둘을 따로 내보내려면 커밋을 나눈다.
- 각자 자기 디렉터리에서 명령을 돌린다: `cd backend && npm ci && npm test`,
  `cd frontend && pnpm install && pnpm test`.
- git 훅(husky)은 `frontend/.husky` 에 있고 `cd frontend && pnpm install` 때 깔린다.
  백엔드만 고친 커밋에서는 lint-staged 가 할 일이 없어 그냥 지나간다.
