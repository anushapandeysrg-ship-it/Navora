# =============================================================================
# Frontend Dockerfile — Multi-stage build
# Stage 1 (dev): Vite dev server with hot reload
# Stage 2 (build): Production Vite build
# Stage 3 (prod): Serve with nginx
# =============================================================================

# ---- Base ----
FROM node:20-alpine AS base
WORKDIR /app

# ---- Dependencies ----
FROM base AS deps
COPY package*.json ./
RUN npm ci

# ---- Development ----
FROM base AS development
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package*.json ./
EXPOSE 5173
CMD ["node_modules/.bin/vite", "--host", "0.0.0.0"]

# ---- Builder: Vite production build ----
FROM deps AS builder
COPY . .
ARG VITE_API_BASE_URL
ARG VITE_SOCKET_URL
ARG VITE_APP_NAME=NAVORA
RUN npm run build

# ---- Production: nginx ----
FROM nginx:alpine AS production
COPY --from=builder /app/dist /usr/share/nginx/html
# nginx config: redirect all routes to index.html for SPA
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
