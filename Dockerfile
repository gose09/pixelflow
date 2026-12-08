# StudioFlow — image pour homelab / serveur.
#   docker compose up -d --build        (voir docs/HOMELAB.md)
FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile
ARG STUDIOFLOW_VERSION=dev
ENV STUDIOFLOW_VERSION=$STUDIOFLOW_VERSION
RUN pnpm build

FROM base AS run
ARG STUDIOFLOW_VERSION=dev
ENV NODE_ENV=production \
    STUDIOFLOW_VERSION=$STUDIOFLOW_VERSION \
    STUDIOFLOW_DATA_DIR=/data \
    STUDIOFLOW_ALLOW_REMOTE=1
COPY --from=build --chown=node:node /app /app
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
WORKDIR /app/apps/studio
CMD ["node_modules/.bin/next", "start", "-H", "0.0.0.0", "-p", "3000"]
