# Keep the exact tag available from the LAN Docker cache/mirror.
FROM public.ecr.aws/docker/library/node:24.21.0-bookworm-slim

WORKDIR /app
ENV HOST=0.0.0.0 \
    ANNOTATION_PORT=4400 \
    ANNOTATION_DB=/data/annotation-all.sqlite

COPY package.json package-lock.json ./
RUN npm ci --include=dev --ignore-scripts

COPY . .
RUN npm run build

ENV NODE_ENV=production

VOLUME ["/data"]
EXPOSE 4400

CMD ["node", "server/index.mjs"]
