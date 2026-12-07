# API 운영 이미지 (D-30). 빌드 컨텍스트는 저장소 루트다:
#   docker build -f apps/api/Dockerfile -t tastylog-api .
# 같은 이미지를 Render(1단계)와 EC2 Docker Compose(2단계, D-28)에서 쓴다.
# sharp 미리 빌드된 바이너리가 glibc용이라 alpine(musl) 대신 slim(Debian)을 쓴다.

FROM node:22-bookworm-slim AS build
WORKDIR /app
# 웹 package.json도 복사해야 npm ci가 lockfile과 워크스페이스 목록을 맞춘다(웹 의존성은 설치하지 않음).
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci -w @tasty-log/shared -w @tasty-log/api --include-workspace-root
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npm run build -w @tasty-log/shared && npm run build -w @tasty-log/api

FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci -w @tasty-log/api --omit=dev && npm cache clean --force
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/apps/api/dist apps/api/dist
USER node
WORKDIR /app/apps/api
EXPOSE 4000
# 배포 시 마이그레이션(D-31): 실패하면 서버를 띄우지 않는다. exec로 node가 SIGTERM을 직접 받는다.
CMD ["sh", "-c", "node /app/node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js && exec node dist/main.js"]
