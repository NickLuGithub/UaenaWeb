# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
WORKDIR /workspace
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl && rm -rf /var/lib/apt/lists/* \
    && npm install --global pnpm@10.11.0 --no-audit --no-fund

FROM base AS dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/database/package.json packages/database/
COPY packages/shared/package.json packages/shared/
COPY packages/validation/package.json packages/validation/
COPY packages/storage/package.json packages/storage/
RUN pnpm install --frozen-lockfile

FROM dependencies AS project
COPY . .
RUN pnpm --filter @uaena/database generate

FROM project AS build
RUN pnpm build

FROM base AS api
ENV NODE_ENV=production
COPY --from=build /workspace/node_modules ./node_modules
COPY --from=build /workspace/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /workspace/apps/api/dist ./apps/api/dist
USER node
CMD ["node", "apps/api/dist/index.js"]

FROM project AS tooling
RUN chown -R node:node /workspace
USER node

FROM nginxinc/nginx-unprivileged:1.28-alpine AS web
COPY infrastructure/gateway/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/apps/web/dist /usr/share/nginx/html

FROM dependencies AS browser
RUN pnpm exec playwright install --with-deps chromium \
    && apt-get install -y --no-install-recommends fonts-noto-cjk \
    && rm -rf /var/lib/apt/lists/*
ENV PLAYWRIGHT_BROWSERS_PATH=/root/.cache/ms-playwright

FROM browser AS e2e
COPY . .
