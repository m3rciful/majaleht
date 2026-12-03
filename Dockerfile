# Production image (Next.js standalone output).
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# Commit shown on the System page (next.config.ts); empty is fine
ARG GIT_COMMIT=""
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS run
WORKDIR /app
# pg_dump for backups (System page): it must match the server (17), Debian
# bookworm only ships 15. Official PGDG repo; tar is in the base image.
ADD https://www.postgresql.org/media/keys/ACCC4CF8.asc \
    /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc
# apt reads the key as the unprivileged _apt user: ADD leaves a remote file
# readable by root only
RUN chmod 755 /usr/share/postgresql-common /usr/share/postgresql-common/pgdg \
 && chmod 644 /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc \
 && apt-get update -qq \
 && apt-get install -y -qq --no-install-recommends ca-certificates \
 && echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt bookworm-pgdg main" \
      > /etc/apt/sources.list.d/pgdg.list \
 && apt-get update -qq \
 && apt-get install -y -qq --no-install-recommends postgresql-client-17 \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    STORAGE_DIR=/app/storage
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
# SQL migrations, applied on start (src/instrumentation.ts)
COPY --from=build --chown=node:node /app/drizzle ./drizzle
# Uploaded files (documents, photos); a volume in compose.yaml. Created here so the
# volume starts out owned by the app user.
RUN mkdir -p /app/storage && chown node:node /app/storage
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
