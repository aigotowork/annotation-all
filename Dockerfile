# Stage 1: Build Control Center & UI bundles
FROM public.ecr.aws/docker/library/node:24.21.0-bookworm-slim AS builder

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev --ignore-scripts

COPY build.mjs ./
COPY ui ./ui
COPY extension ./extension
RUN npm run build

# Stage 2: Minimal pure Node 24 runtime (zero node_modules required)
FROM public.ecr.aws/docker/library/node:24.21.0-bookworm-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    ANNOTATION_PORT=4400 \
    ANNOTATION_DB=/data/annotation-all.sqlite

COPY package.json LICENSE ./
COPY bin ./bin
COPY server ./server
COPY skills ./skills
COPY docs/contracts ./docs/contracts
COPY extension/domain ./extension/domain
COPY extension/application ./extension/application
COPY extension/infrastructure ./extension/infrastructure
COPY extension/capture ./extension/capture
COPY extension/library ./extension/library
COPY extension/page-api.d.ts ./extension/page-api.d.ts
COPY --from=builder /app/extension/ui-build ./extension/ui-build

VOLUME ["/data"]
EXPOSE 4400

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.ANNOTATION_PORT || 4400) + '/api/v1/agent/guides').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/index.mjs"]
