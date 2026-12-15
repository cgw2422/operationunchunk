# Production image for Railway (or any container host).
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Build-time placeholders only; real values are provided at runtime.
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" npm run build

FROM node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
# Runs as root so a mounted Railway volume (root-owned) is writable for local media storage.
COPY --from=build /app ./
EXPOSE 3000
# Validate configuration, apply pending migrations, then start.
CMD ["node", "scripts/start.mjs"]
