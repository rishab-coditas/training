# Build from the repo root:  docker build -f client/Dockerfile .

FROM node:22-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci

FROM deps AS build
ARG API_URL=http://server:4000
ENV API_URL=${API_URL} NEXT_TELEMETRY_DISABLED=1
COPY tsconfig.base.json ./
COPY shared shared
COPY client client
RUN npm run build -w @vr/client

FROM node:22-slim AS run
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
# Standalone output keeps the monorepo layout: the server entry is client/server.js.
COPY --from=build /app/client/.next/standalone ./
COPY --from=build /app/client/.next/static ./client/.next/static
COPY --from=build /app/client/public ./client/public
USER node
EXPOSE 3000
CMD ["node", "client/server.js"]
