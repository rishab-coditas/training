# Build from the repo root:  docker build -f server/Dockerfile .
# (npm workspaces need the root package.json and lockfile.)

FROM node:22-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci

FROM deps AS build
COPY tsconfig.base.json ./
COPY shared shared
COPY server server
RUN npm run db:generate -w @vr/server && npm run build -w @vr/server

FROM node:22-slim AS run
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/server/dist server/dist
COPY server/prisma server/prisma
COPY server/prisma.config.ts server/
WORKDIR /app/server
USER node
EXPOSE 4000
# Apply pending migrations, then start. Migrations are forward-only and safe to re-run.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/index.js"]
