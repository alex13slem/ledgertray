# Build context: monorepo root
# docker build -f apps/api/Dockerfile .

FROM node:24-alpine AS builder
WORKDIR /app

RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/emails/package.json ./packages/emails/
COPY apps/api/package.json ./apps/api/

RUN pnpm install --frozen-lockfile --filter @ledgertray/api...

COPY packages/shared ./packages/shared
COPY packages/emails ./packages/emails
COPY apps/api ./apps/api

RUN pnpm --filter @ledgertray/emails build \
    && pnpm --filter @ledgertray/api build:server \
    && pnpm --filter @ledgertray/api deploy --prod --legacy /prod/api

FROM node:24-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080

COPY --from=builder --chown=node:node /prod/api/package.json ./package.json
COPY --from=builder --chown=node:node /prod/api/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/apps/api/dist/server.mjs ./dist/server.mjs
COPY --from=builder --chown=node:node /app/apps/api/dist/server.mjs.map ./dist/server.mjs.map

USER node
EXPOSE 8080

CMD ["node", "dist/server.mjs"]
