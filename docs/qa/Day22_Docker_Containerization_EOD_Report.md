# Day 22 – Docker Containerization

**Project:** SupportDesk  
**Date:** Thursday, 3 December 2026  
**Week:** 4 — Software Testing, QA, CI/CD and Cloud Deployment  
**Repository:** `https://github.com/SamarthChavanQloax/SupportDesk.git`

---

## EOD report

- **Tasks completed:** Audited SupportDesk runtime components, build/start commands, ports, and env vars; created `.dockerignore` and `apps/api/.dockerignore`; created multi-stage `apps/api/Dockerfile` and `apps/web/Dockerfile` (+ `apps/web/nginx.conf`); updated `docker-compose.yml`; fixed Prisma OpenSSL binary target for Alpine; built and verified all 3 containers (`postgres`, `api`, `web`).
- **Application components containerized:** Backend API (`apps/api`, Node.js 22 + Express + Prisma), Frontend Web (`apps/web`, React + Vite served via Nginx), and PostgreSQL (`postgres:16-alpine`). *(External AI APIs and empty `apps/mobile`, `agents`, `automation/n8n` placeholders were not containerized.)*
- **Dockerfile(s) created/updated:** `apps/api/Dockerfile`, `apps/web/Dockerfile` (plus `apps/web/nginx.conf`, `.dockerignore`, `apps/api/.dockerignore`).
- **Docker Compose file:** `docker-compose.yml` (services: `postgres`, `api`, `web`; volume: `supportdesk_pgdata`).
- **Docker version / environment:** Docker `29.9.2` (build `a82e528`), Docker Compose `v5.6.1` on Windows (Docker Desktop Linux engine).
- **Image build result:** Pass (`supportdesk-api` and `supportdesk-web` built cleanly with `docker compose build`).
- **Container startup result:** Pass (`supportdesk-postgres`, `supportdesk-api`, and `supportdesk-web` all `Up (healthy)` via `docker compose up -d --wait`).
- **Application URL / local port verified:** Frontend `http://localhost:8080/` -> `200 OK`; Backend API `http://localhost:3000/health` -> `200 OK` (`{"data":{"status":"ok","service":"SupportDesk API"}}`); PostgreSQL `localhost:5433` (`5432` internal).
- **Service-to-service communication:** Pass (`api` connects to `postgres:5432` on the Compose network, verified by `npx prisma migrate deploy` and `GET /health`; `web` depends on `api` `service_healthy`).
- **Volume persistence:** Pass (named volume `supportdesk_pgdata` mounted to `/var/lib/postgresql/data` on `postgres`, preserved across container restarts/rebuilds).
- **Security checks completed:** Non-root `USER node` in `apps/api/Dockerfile`; multi-stage builds excluding devDependencies/source from final images; `.dockerignore` excludes `.env`, `.env.*`, `.git`, `node_modules`, and `uploads`; no real secrets committed in Dockerfiles or `docker-compose.yml`.
- **Commands documented:** `docker compose config -q`, `docker compose build`, `docker compose up -d --wait`, `docker compose ps`, `docker logs supportdesk-api`, `docker compose down`.
- **Evidence / logs:** `docker compose ps` showed all 3 services `(healthy)`, `GET /health` returned `200`, `GET http://localhost:8080/` returned `200`, and Docker Desktop screenshot saved at `docs/qa/screenshots/day22-docker-desktop-compose.png`.
- **Bugs identified:** Initial `supportdesk-api` startup failed with `PrismaClientInitializationError: could not locate the Query Engine for runtime "linux-musl-openssl-3.0.x"` because `builder` lacked `openssl`; fixed by adding `apk add --no-cache openssl` in `apps/api/Dockerfile` `builder` and `binaryTargets = ["native", "linux-musl-openssl-3.0.x"]` in `apps/api/prisma/schema.prisma`.
- **Challenges / blockers:** Docker Desktop daemon needed to be started before building/running containers; `apps/web` importing `apps/api/src/validations/ticket.validation.ts` required using repo root (`.`) as `web`'s Docker build context.
- **Pending tasks:** Commit and push Day 22 changes to `feat/day22-docker-containerization` and open a Pull Request on GitHub.
- **GitHub branch / PR:** `https://github.com/SamarthChavanQloax/SupportDesk.git` — branch `feat/day22-docker-containerization` (pending commit/push/PR).

---

## Docker Desktop Verification Screenshot

![Docker Desktop SupportDesk Compose Stack](./screenshots/day22-docker-desktop-compose.png)
