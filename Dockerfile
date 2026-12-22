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

FROM python:3.11-slim-bookworm AS share-font
RUN apt-get update && apt-get install -y --no-install-recommends fonts-noto-cjk \
    && pip install --no-cache-dir fonttools==4.58.0 \
    && mkdir /share-assets \
    && python3 -c "from fontTools.ttLib import TTFont; TTFont('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', fontNumber=3).save('/share-assets/NotoSansCJKtc-Regular.otf')" \
    && cp /usr/share/doc/fonts-noto-cjk/copyright /share-assets/noto-sans-cjk.txt \
    && rm -rf /var/lib/apt/lists/*

FROM dependencies AS project
COPY . .
COPY --from=share-font /share-assets/NotoSansCJKtc-Regular.otf ./apps/web/share-assets/
COPY --from=share-font /share-assets/noto-sans-cjk.txt ./apps/web/public/licenses/
RUN pnpm --filter @uaena/database generate

FROM project AS build
RUN pnpm --filter @uaena/api build

FROM base AS api
ENV NODE_ENV=production
COPY --from=build /workspace/node_modules ./node_modules
COPY --from=build /workspace/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /workspace/apps/api/dist ./apps/api/dist
RUN install -d -o node -g node -m 750 /workspace/media
USER node
CMD ["node", "apps/api/dist/index.js"]

FROM project AS tooling
RUN mkdir -p /workspace/media && chown -R node:node /workspace
USER node

FROM project AS next-build
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @uaena/web build

FROM node:22-bookworm-slim AS web
WORKDIR /workspace
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=8080
COPY --from=next-build --chown=node:node /workspace/apps/web/.next/standalone ./
COPY --from=next-build --chown=node:node /workspace/apps/web/.next/static ./apps/web/.next/static
COPY --from=next-build --chown=node:node /workspace/apps/web/public ./apps/web/public
COPY --from=next-build --chown=node:node /workspace/apps/web/share-assets ./apps/web/share-assets
USER node
CMD ["node", "apps/web/server.js"]

FROM dependencies AS browser
RUN pnpm exec playwright install --with-deps chromium firefox webkit \
    && apt-get install -y --no-install-recommends fonts-noto-cjk \
    && rm -rf /var/lib/apt/lists/*
ENV PLAYWRIGHT_BROWSERS_PATH=/root/.cache/ms-playwright

FROM browser AS e2e
COPY . .
