# Stage 1: Build React + Vite frontend (uses repo root context for shared Zod schema)
FROM node:22-alpine AS builder
WORKDIR /workspace

COPY apps/api/package*.json ./apps/api/
RUN cd apps/api && npm ci

COPY apps/web/package*.json ./apps/web/
RUN cd apps/web && npm ci

COPY apps/api/src/validations ./apps/api/src/validations
COPY apps/web ./apps/web

ARG VITE_API_BASE_URL=http://localhost:3000
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

RUN cd apps/web && npm run build

# Stage 2: Serve static bundle via Nginx
FROM nginx:1.27-alpine AS runner

COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /workspace/apps/web/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:80/ >/dev/null || exit 1

