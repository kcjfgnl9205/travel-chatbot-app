# syntax=docker/dockerfile:1.7-labs
#
# service 앱을 정적 번들로 빌드해 nginx로 서빙한다.
#
# **빌드 컨텍스트는 반드시 저장소 루트다** — pnpm 워크스페이스라 lockfile·
# pnpm-workspace.yaml·packages/* 가 함께 필요하다. 앱 폴더를 컨텍스트로 잡으면
# `@travel-chatbot-admin/shared` 를 찾지 못하고 깨진다.
#
#   docker build -f apps/service/Dockerfile -t travel-chatbot-admin-service:local .
#   (루트 package.json 의 `pnpm run docker:build:service` 이 같은 일을 한다)

# 루트 package.json 의 engines(>=26) 와 맞춘다 — rules/90 "Node 버전 고정".
ARG NODE_VERSION=26.10
ARG NGINX_VERSION=1.29

# ── deps: 매니페스트만 먼저 복사해 설치 레이어를 캐시한다 ──────────────────────
FROM node:${NODE_VERSION}-alpine AS deps
WORKDIR /repo

# node 26 이미지에는 corepack 이 번들되어 있지 않다(node 25 부터 빠졌다). npm 으로 설치해
# 루트 package.json 의 `packageManager` 필드가 pnpm 버전을 정하게 둔다 — 핀 출처는 한 곳.
RUN npm i -g corepack@latest && corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
# 워크스페이스 매니페스트만 글롭으로 가져온다(`--parents` 가 경로를 보존한다).
# 패키지를 추가하거나 지워도 이 Dockerfile 은 고칠 필요가 없다.
COPY --parents apps/*/package.json packages/*/package.json ./

# `<pkg>...` = 그 앱과 그 앱이 의존하는 워크스페이스 패키지까지.
RUN pnpm install --frozen-lockfile --filter "@travel-chatbot-admin/service..."

# ── build: 소스를 올려 정적 번들을 만든다 ────────────────────────────────────
FROM deps AS build
WORKDIR /repo

COPY tsconfig.base.json ./
COPY packages/ packages/
COPY apps/service/ apps/service/

# Vite 는 VITE_* 를 **빌드 타임에 인라인**한다. 따라서 환경별로 이미지를 따로
# 빌드한다(런타임 주입이 필요하면 entrypoint 에서 config.js 를 생성하는 방식으로 바꾼다).
ARG VITE_API_BASE_URL
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

# type-check 는 CI 게이트(rules/90)가 이미 돌리므로 이미지 빌드는 `build-only`.
RUN pnpm --filter "@travel-chatbot-admin/service" run build-only

# ── runtime: nginx 정적 서빙 ─────────────────────────────────────────────────
FROM nginx:${NGINX_VERSION}-alpine AS runtime

COPY apps/service/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/service/dist /usr/share/nginx/html

EXPOSE 80
