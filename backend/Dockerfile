# =============================================================================
# Backend Dockerfile — Multi-stage build
# Stage 1 (dev): Fast dev server with hot reload (tsx watch)
# Stage 2 (build): Compile TypeScript
# Stage 3 (prod): Minimal production image
# =============================================================================

# ---- Base: shared Node environment ----
FROM node:20-alpine AS base
WORKDIR /app
# Install dumb-init for proper signal handling in containers
RUN apk add --no-cache dumb-init

# ---- Dependencies ----
FROM base AS deps
COPY package*.json ./
# Install all deps (including devDeps needed for tsx/prisma generate)
RUN npm ci

# ---- Development ----
FROM base AS development
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package*.json ./
COPY prisma ./prisma
EXPOSE 8000
CMD ["dumb-init", "sh", "-c", "npx prisma generate && npx tsx watch src/server.ts"]

# ---- Builder: compile TypeScript ----
FROM deps AS builder
COPY . .
RUN npx prisma generate
RUN npm run build

# ---- Production ----
FROM base AS production
ENV NODE_ENV=production
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma
COPY package*.json ./
EXPOSE 8000
CMD ["dumb-init", "sh", "-c", "npx prisma migrate deploy && node dist/server.js"]
