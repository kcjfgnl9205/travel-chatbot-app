# 두 저장소를 하나로 — backend / frontend 모노레포 전환 계획

> 작성 2026-12-28. 대상: `travel-chatbot-app`(백엔드) + `travel-chatbot-app-admin`(어드민).
> **아직 아무것도 실행하지 않았다.** 이 문서는 집에서 다시 읽고 판단하기 위한 계획서다.

## 1. 목표

- 두 저장소를 **git 이력을 유지한 채** `travel-chatbot-app` 하나로 합친다.
- 디렉터리는 `backend/` 와 `frontend/` 로 깔끔히 나눈다 (섞지 않는다).
- **백엔드만 고치면 백엔드만, 프론트만 고치면 프론트만 배포**되게 한다.

## 2. 최종 구조

```
travel-chatbot-app/
├── .github/workflows/deploy.yml   ← 루트 고정. GitHub 은 루트의 .github 만 읽는다
├── README.md                      ← 어디에 뭐가 있는지 안내만
├── .gitignore                     ← 백엔드 것을 루트에 남긴다 (저장소 전역 규칙)
├── backend/                       ← 지금 travel-chatbot-app 루트에 있는 전부
│   ├── src/ db/ deploy/ test/ scripts/ loadtest/ supabase/ docs/
│   ├── Dockerfile docker-compose.yml .dockerignore
│   └── package.json package-lock.json tsconfig*.json nest-cli.json eslint.config.mjs
└── frontend/                      ← 지금 travel-chatbot-app-admin 전부
    ├── apps/admin apps/service packages/
    └── package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json .husky/ ...
```

배포 주체:

| 대상   | 배포 경로                                          | 트리거             |
| ------ | -------------------------------------------------- | ------------------ |
| 백엔드 | GitHub Actions → SSH → Oracle 서버 (`/opt/gajago`) | `backend/**` 변경  |
| 프론트 | Cloudflare (apps/admin)                            | `frontend/**` 변경 |

## 3. 사전 확인된 사실 (조사 완료)

- 백엔드 커밋 249개, 어드민 커밋 33개. **경로가 하나도 안 겹쳐서 병합 충돌 0건.**
- 백엔드 테스트는 전부 `__dirname` 기준 상대경로(`test/mysql-schema.spec.ts:13`,
  `test/nginx-fallback.spec.ts:19` 등). **트리를 통째로 옮기면 그대로 통과한다.**
- 백엔드에는 husky 가 없다. 어드민에만 있다 (→ 7단계 참고).
- 어드민 저장소에 Cloudflare 설정 파일(`wrangler.toml` 등)이 **없다.**
  → 대시보드에서 직접 연결한 형태. 저장소 설정 변경이 아니라 **대시보드 작업**이 필요하다.
- `git-filter-repo` 는 이 맥에 설치되어 있지 않다 (→ 2단계에 대안 포함).

## 4. ⚠️ 먼저 알아야 할 함정 3개

### (1) docker compose 프로젝트 이름이 바뀐다 — 제일 위험

compose 파일이 `/opt/gajago` → `/opt/gajago/backend` 로 내려가면 **기본 프로젝트명이
`gajago` 에서 `backend` 로 바뀐다.** 그러면 `docker compose ps` 가 돌고 있는 컨테이너를
못 찾고, 새 이름으로 하나 더 띄우려다 **127.0.0.1:8000 포트 충돌로 배포가 죽는다.**

→ `backend/docker-compose.yml` 맨 위에 한 줄 박아 고정한다:

```yaml
name: gajago

services:
  app: ...
```

### (2) 서버 `.env` 를 손으로 옮겨야 한다

`deploy/write-env.sh` 는 GitHub Secrets 에 등록된 6개(`OPENAI_API_KEY`, `MYSQL_*`)만
갱신하고 **나머지 줄은 서버 파일에만 있다**(애드픽 등). 제자리에 없으면 그 값들이 사라진다.

→ **푸시하기 전에** 서버에서 미리 옮긴다. `.env` 는 untracked 라 이후 `git reset --hard`
가 건드리지 않는다.

```bash
ssh <서버>
cd /opt/gajago && mkdir -p backend && mv .env backend/.env && ls -l backend/.env
```

### (3) Cloudflare Pages 는 연결 저장소를 바꾸지 못할 수 있다

공식 문서에 기존 Pages 프로젝트의 Git 저장소를 **다른 저장소로 교체하는 절차가 없다.**
커뮤니티 답변은 "한 번 고르면 못 바꾸니 프로젝트를 새로 만들라"고 한다(비공식·시점 불명).

→ 집에서 대시보드를 열어 **Settings → Builds → Git Repository → Manage** 에 저장소 교체
옵션이 있는지 먼저 확인할 것. 없으면 6단계의 "플랜 B"로 간다.

---

## 5. 실행 순서 (로컬 git 작업)

### 0단계 — 백업과 정리

```bash
# 백엔드
cd ~/Documents/github/travel-chatbot-app
git checkout main && git pull --ff-only
git branch backup/pre-monorepo && git push origin backup/pre-monorepo

# 어드민
cd ~/Documents/github/travel-chatbot-app-admin
git checkout main && git pull --ff-only
git branch backup/pre-monorepo && git push origin backup/pre-monorepo
```

**미병합 브랜치를 먼저 처리한다.** 합친 뒤에는 경로가 어긋나 전부 충돌한다.

- 어드민: `feat/admin-analytics`
- 백엔드: `feat/mention-button`, `fix/dockerfile-migrations`, `refactor/attraction-cleanup`

살릴 것은 지금 main 에 머지하고, 버릴 것은 지운다.

### 1단계 — 어드민 이력을 `frontend/` 아래로 재작성

**방법 A (권장)** — `git-filter-repo` 설치해서 쓰기. 빠르고 안전하다.

```bash
brew install git-filter-repo

cd /tmp && rm -rf admin-rewrite
git clone ~/Documents/github/travel-chatbot-app-admin admin-rewrite
cd admin-rewrite
git filter-repo --to-subdirectory-filter frontend

git log --oneline -3 --stat | head -20   # 경로가 frontend/ 로 바뀌었는지 눈으로 확인
```

**방법 B** — 설치 없이 내장 `filter-branch`. 33커밋뿐이라 금방 끝난다.

```bash
cd /tmp && rm -rf admin-rewrite
git clone ~/Documents/github/travel-chatbot-app-admin admin-rewrite
cd admin-rewrite
git filter-branch --index-filter '
  git ls-files -s | sed "s|\t|&frontend/|" |
  GIT_INDEX_FILE="$GIT_INDEX_FILE.new" git update-index --index-info &&
  mv "$GIT_INDEX_FILE.new" "$GIT_INDEX_FILE"
' --tag-name-filter cat -- --all
```

> 둘 다 `/tmp` 의 복제본에서만 돈다. 원본 어드민 저장소는 손대지 않는다.

### 2단계 — 백엔드 저장소로 병합

```bash
cd ~/Documents/github/travel-chatbot-app
git remote add admin-src /tmp/admin-rewrite
git fetch admin-src
git merge --allow-unrelated-histories admin-src/main \
  -m "chore: 어드민 저장소를 frontend/ 로 합친다 (이력 유지)"
git remote remove admin-src

git log --oneline | wc -l    # 249 + 33 + 1 ≈ 283
ls frontend/                  # apps packages turbo.json ... 이 보여야 한다
```

### 3단계 — 백엔드를 `backend/` 로 이동

```bash
cd ~/Documents/github/travel-chatbot-app
mkdir backend
git mv src db deploy test scripts loadtest supabase docs \
       Dockerfile docker-compose.yml .dockerignore .env.example \
       package.json package-lock.json nest-cli.json \
       tsconfig.json tsconfig.build.json eslint.config.mjs README.md \
       backend/

# 추적 안 되는 것들은 그냥 mv (없으면 건너뛴다)
mv .env backend/.env 2>/dev/null
mv dist backend/dist 2>/dev/null
mv node_modules backend/node_modules 2>/dev/null
```

루트에 남는 것: `.git`, `.github`, `.gitignore`, `frontend/`, `backend/`.
루트 `README.md` 는 새로 한 장 쓴다(백엔드 README 는 `backend/README.md` 가 됐다).

### 4단계 — 경로 수정 4곳

**(a) `backend/docker-compose.yml`** — 맨 위에 `name: gajago` 추가 (함정 1).

**(b) `backend/deploy/remote.sh`** — 기본 작업 디렉터리를 내린다.

```bash
APP_DIR="${APP_DIR:-/opt/gajago/backend}"
```

**(c) `.github/workflows/deploy.yml`** — 트리거에 경로 필터:

```yaml
on:
  push:
    branches: [main]
    paths:
      - 'backend/**'
      - '.github/workflows/deploy.yml'
  workflow_dispatch:
```

test 잡:

```yaml
test:
  runs-on: ubuntu-latest
  defaults:
    run:
      working-directory: backend
  steps:
    - uses: actions/checkout@v4
    - uses: actions/setup-node@v4
      with:
        node-version: '24'
        cache: npm
        cache-dependency-path: backend/package-lock.json
    - run: npm ci
    - run: npm run lint
    - run: npx tsc --noEmit
    - run: npm test
```

build 잡 — `docker/build-push-action` 의 컨텍스트:

```yaml
with:
  context: ./backend
```

deploy 잡 — SSH 스크립트 안의 두 줄:

```bash
bash backend/deploy/write-env.sh backend/.env OPENAI_API_KEY MYSQL_HOST MYSQL_PORT MYSQL_USER MYSQL_PASSWORD MYSQL_DATABASE
IMAGE_TAG="$IMAGE_TAG" bash backend/deploy/remote.sh
```

(`cd /opt/gajago` 와 git fetch/reset 부분은 그대로 둔다. remote.sh 가 알아서 backend 로 내려간다.)

**(d) 루트 `.gitignore`** — 그대로 두면 된다. `node_modules/`·`dist/`·`.env*` 가 저장소
전역 패턴이라 `frontend/` 에도 그대로 먹는다. `frontend/.gitignore` 가 turbo·playwright 등
프론트 전용 항목을 더한다.

### 5단계 — 로컬 검증 (푸시 전)

```bash
cd ~/Documents/github/travel-chatbot-app/backend
npm ci && npm run lint && npx tsc --noEmit && npm test
docker build -t travel-chatbot-app:local .      # 컨텍스트가 backend/ 로 좁아졌는지

cd ../frontend
pnpm install && pnpm lint && pnpm type-check && pnpm test && pnpm build
```

### 6단계 — 서버 준비 → 푸시

1. **함정 2의 `.env` 이동을 먼저 한다** (ssh).
2. `git push origin main`
3. Actions 로그에서 test → build → deploy 순서 확인.
4. 실패해도 `remote.sh` 는 **돌던 컨테이너를 그대로 두고 멈춘다.** 서비스는 안 내려간다.
5. 성공하면 서버에서 확인:

```bash
ssh <서버>
cd /opt/gajago/backend && docker compose ps     # 프로젝트명이 gajago 로 유지되는지
curl -s https://bot.puzmu.com/health
```

---

## 6. Cloudflare 재설정 (apps/admin)

먼저 대시보드에서 **저장소 교체가 가능한지** 확인한다 (함정 3).

### 플랜 A — 교체가 된다면

| 설정                        | 값                                                                  |
| --------------------------- | ------------------------------------------------------------------- |
| Repository                  | `kcjfgnl9205/travel-chatbot-app`                                    |
| Root directory              | `frontend`                                                          |
| Build command               | 지금 쓰던 그대로 (root directory 가 `frontend` 라 경로가 안 바뀐다) |
| Build output directory      | `apps/admin/dist`                                                   |
| Build watch paths (include) | `frontend/*`                                                        |

**Build watch paths 를 꼭 넣는다.** 안 넣으면 백엔드 커밋마다 프론트가 재빌드된다.

### 플랜 B — 교체가 안 된다면

1. 새 Pages(또는 Workers Builds) 프로젝트를 `travel-chatbot-app` 에 연결해 만든다.
2. 위 표대로 설정하고 **임시 `*.pages.dev` 주소로 먼저 빌드가 되는지 확인**한다.
3. 되는 걸 본 뒤에 커스텀 도메인을 옮긴다 — **한 도메인은 한 프로젝트에만 붙으므로
   옛 프로젝트에서 먼저 떼야 한다.** 잠깐 끊긴다.
4. 옛 프로젝트 삭제.

> Node 버전은 지금 되고 있는 설정(`NODE_VERSION` 등)을 그대로 가져간다 —
> `.npmrc` 의 `engine-strict=true` + `node >= 26` 때문에 낮추면 설치부터 깨진다.

---

## 7. husky 처리 (잊기 쉬움)

어드민의 `prepare: husky` 는 **git 루트를 가정**한다. `frontend/` 로 내려가면
`pnpm install` 때 `.git can't be found` 로 훅이 아예 안 깔린다.

→ `frontend/package.json`:

```json
"prepare": "cd .. && husky frontend/.husky"
```

→ `frontend/.husky/pre-commit`:

```sh
cd frontend && npx lint-staged
```

→ `frontend/.husky/commit-msg`:

```sh
cd frontend && npx --no-install commitlint --edit "$1"
```

`core.hooksPath` 는 **저장소 전역**이라 백엔드 커밋에도 이 훅이 걸린다. lint-staged 는
cwd 하위의 스테이징 파일만 보므로 백엔드만 고친 커밋에서는 아무 일도 안 하고 지나간다.

`pre-push` 의 `npm run type-check` 는 백엔드 푸시에서도 프론트 타입체크를 돌린다 —
느리면 빼거나 `cd frontend` 를 붙여 범위를 좁힌다.

---

## 8. 배포가 어떻게 갈리는가 (결과)

| 커밋이 건드린 곳        | 백엔드  | 프론트  |
| ----------------------- | ------- | ------- |
| `backend/` 만           | ✅ 배포 | 건너뜀  |
| `frontend/` 만          | 건너뜀  | ✅ 배포 |
| 둘 다                   | ✅      | ✅      |
| 루트 파일만 (README 등) | 건너뜀  | 건너뜀  |

- 한 커밋에 둘 다 담기면 둘 다 나간다. 따로 내보내고 싶으면 **커밋을 둘로 나눈다.**
- 건너뛴 모습이 다르다: Actions 는 **실행 자체가 안 뜨고**, Cloudflare 는 빌드를
  시작했다가 **Skipped 로 표시**한다. 정상이다.
- 서버에는 `frontend/` 소스도 같이 내려간다(`git reset --hard origin/main` 이 저장소
  전체를 맞춘다). 배포에는 영향 없고 디스크 몇 MB 더 쓴다.

## 9. 되돌리기

- 로컬: `git reset --hard backup/pre-monorepo`
- 원격: 두 저장소 모두 `backup/pre-monorepo` 브랜치가 올라가 있다.
- 서버: `IMAGE_TAG=<옛 커밋SHA> bash deploy/remote.sh` 가 그대로 유효하다
  (옛 이미지 + 옛 커밋으로 같이 되돌린다).
- Cloudflare: 옛 프로젝트를 삭제하기 전까지는 언제든 도메인을 되돌릴 수 있다.
  **그래서 7번(옛 프로젝트 삭제)을 제일 마지막에 둔다.**

## 10. 체크리스트

- [ ] 양쪽 저장소 `backup/pre-monorepo` 푸시
- [ ] 미병합 브랜치 4개 정리
- [ ] 어드민 이력 `frontend/` 로 재작성 → 병합 (충돌 0건 확인)
- [ ] 백엔드 `backend/` 로 이동
- [ ] `docker-compose.yml` 에 `name: gajago`
- [ ] `remote.sh` 의 `APP_DIR`
- [ ] `deploy.yml` 의 paths · working-directory · context · 스크립트 경로
- [ ] 로컬 검증 (백엔드 test/build, 프론트 build)
- [ ] husky 경로 수정
- [ ] **서버 `.env` 이동** (푸시 전)
- [ ] 푸시 → 배포 성공 → `/health` 확인
- [ ] Cloudflare 재연결 + Root directory + Build watch paths
- [ ] 프론트 배포 확인 후 옛 어드민 저장소 archive
