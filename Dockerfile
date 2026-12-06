# BeautyBusiness server image. Works on any host that runs Docker containers (Render, Railway, Fly.io, a VPS).
FROM node:22-slim
# PostgreSQL client tools (pg_dump / pg_restore) for the daily verified backup. They must be the same major
# version as your database or newer: build with  --build-arg PG_CLIENT=16  to match a PostgreSQL 16 server.
ARG PG_CLIENT=17
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl gnupg \
 && install -d /usr/share/postgresql-common/pgdg \
 && curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc https://www.postgresql.org/media/keys/ACCC4CF8.asc \
 && . /etc/os-release \
 && echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt ${VERSION_CODENAME}-pgdg main" > /etc/apt/sources.list.d/pgdg.list \
 && apt-get update && apt-get install -y --no-install-recommends postgresql-client-${PG_CLIENT} \
 && apt-get purge -y curl gnupg && apt-get autoremove -y && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server ./server
COPY src/tax.js ./src/tax.js
RUN mkdir -p /app/server/data && chown -R node:node /app/server/data
ENV NODE_ENV=production PORT=8787
EXPOSE 8787
USER node
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD node -e "fetch('http://localhost:'+(process.env.PORT||8787)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","server/server.js"]
# Set DATABASE_URL, BB_SECRET, BB_PUBLIC_URL and the other settings in the host's environment (see HOSTING.md).
# The login secret is kept in BB_SECRET, so no disk is needed. Put TLS in front (every host above does this for you).
