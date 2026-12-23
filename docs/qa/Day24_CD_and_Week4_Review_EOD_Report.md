# Day 24 – Continuous Deployment (CD) & Week 4 Review (EOD Report)

**Project:** SupportDesk  
**Date:** Saturday, 5 December 2026 (completed 9 December 2026)  
**Week:** 4 — Software Testing, QA, CI/CD & Cloud Deployment  
**Repository:** `https://github.com/SamarthChavanQloax/SupportDesk.git`

---

## Part 1: Continuous Deployment (CD) Summary

- **CD Workflow Created:** `.github/workflows/cd.yml` (`SupportDesk CD (Staging)`)
  - **Triggers:** `push` to `main` (auto-deploys on PR merge) + `workflow_dispatch`.
  - **Permissions:** `contents: read` (least privilege), `concurrency: deploy-staging` (`cancel-in-progress: false`).
  - **Jobs:**
    1. `verify-docker-build`: Builds `apps/api/Dockerfile` and `apps/web/Dockerfile.aws` before touching EC2.
    2. `deploy-aws-staging`: Connects via SSH using GitHub Secrets (`EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`), checks out the exact triggering `${{ github.sha }}`, runs `docker compose -f docker-compose.aws.yml --env-file .env.aws up -d --build --wait`, and checks `/health`.
    3. `post-deploy-smoke-tests`: Opens an encrypted SSH local port-forward (`127.0.0.1:18080 -> EC2:80`), runs Newman (`SupportDesk_Day19_API_Testing.postman_collection.json` + `SupportDesk_Staging.postman_environment.json`) against `http://127.0.0.1:18080/api` using `${{ secrets.STAGING_TEST_PASSWORD }}`, and uploads `staging-smoke-report.html` (`skipHeaders: authorization`, `skipSensitiveData`).
- **Pre-CD Fix Applied:** Stripped the UTF-8 BOM from `apps/web/nginx.aws.conf` in Git so automated `git pull` deployments on EC2 start Nginx cleanly without manual intervention.
- **Deployment SOP & Rollback Docs:** [`docs/qa/Deploy_to_Staging_SOP.md`](Deploy_to_Staging_SOP.md)
- **Live CD Run #1 (`PR #36` -> `7493dbf`):** **PASSED** — Run [`#48257184165`](https://github.com/SamarthChavanQloax/SupportDesk/actions/runs/48257184165) (`Verify Docker Images`, `Deploy to AWS Staging (EC2)`, and `Post-Deployment Postman Smoke Tests` all succeeded; `staging-smoke-report` artifact generated).
- **Live CD Run #2 (`PR #37` -> `f580e36`):** **PASSED** — Run [`#48269192378`](https://github.com/SamarthChavanQloax/SupportDesk/actions/runs/48269192378) (auto-deployed the 3 E2E bugfixes to EC2 and passed all post-deploy Newman smoke tests).
- **Live Browser E2E Lifecycle Test:** **PASSED** — `TCK-2026-0056` verified end-to-end across Customer -> Agent -> Admin -> Customer in [`docs/qa/Day24_E2E_Browser_Lifecycle_Test_Report.md`](Day24_E2E_Browser_Lifecycle_Test_Report.md). The 3 bugs uncovered (hard-reload 401 auth race in `apps/web/src/lib/auth.tsx`, stale first-comment thread in `apps/web/src/features/tickets/hooks/useTickets.ts`, missing comment author `role` in `apps/api/src/repositories/ticket.repository.ts`) were fixed, verified locally, and auto-deployed via `PR #37`.

---

## Evidence, Verification & Test Reports

### 1. Test Reports & Runbooks
- **E2E Browser Lifecycle Test Report:** [`docs/qa/Day24_E2E_Browser_Lifecycle_Test_Report.md`](Day24_E2E_Browser_Lifecycle_Test_Report.md) (`TC-E2E-01` through `TC-E2E-05` all **PASS**)
- **Staging Deployment & Rollback SOP:** [`docs/qa/Deploy_to_Staging_SOP.md`](Deploy_to_Staging_SOP.md)
- **Postman Staging Environment:** [`postman/SupportDesk_Staging.postman_environment.json`](../../postman/SupportDesk_Staging.postman_environment.json)
- **Newman HTML Smoke Reports:** Uploaded as GitHub Actions artifact `staging-smoke-report` on runs `#48257184165` and `#48269192378`.

### 2. Local Build & Test Verification (for `PR #37` bugfixes)
- `apps/api` (`npm run build` / `tsc`): **PASS** (exit code `0`)
- `apps/web` (`npm run build` / `tsc -b && vite build`): **PASS** (exit code `0`)
- `apps/web` (`npm test -- --run`): **PASS** — `17/17` test files passed, `71/71` tests passed

### 3. Live Staging Verification Logs
- **GitHub Actions CD (`#48269192378`):**
  - `Verify Docker Images`: `completed / success`
  - `Deploy to AWS Staging (EC2)`: `completed / success`
  - `Post-Deployment Postman Smoke Tests`: `completed / success`
- **Live `/health` check (post-CD `#48269192378`):**
  ```json
  {"data":{"status":"ok","uptime":158,"timestamp":"2026-12-09T09:23:37.741Z","service":"SupportDesk API"},"error":null,"meta":{}}
  ```
- **Visual / Session Evidence Captured:** GitHub PR #36 & #37 checks, EC2 Security Group diagnosis & fix, green GitHub Actions CD run `#48257184165`, and browser E2E lifecycle recordings (`TCK-2026-0056`).
- **Post-Test Security & Cost Cleanup:** Temporary `0.0.0.0/0` SSH rule removed from `SupportDesk-EC2-SG`; EC2 and RDS (`supportdesk-postgres`) stopped after verification.

---

## Part 2: Week 4 Review Summary (Days 19–24)

| Day | Focus | Key Deliverable & Verified Outcome |
| :--- | :--- | :--- |
| **Day 19** | Manual API Testing (Postman) | 32-case Postman collection (`Authentication`, `Users`, `Tickets`, `Comments`), `64/64` assertions passed |
| **Day 20** | Automated API Testing & Newman | 34 test cases / `136/136` assertions passed, request chaining + cleanup, `htmlextra` HTML report (`PR #32`) |
| **Day 21** | GitHub Actions CI | `.github/workflows/ci.yml` (`api-ci` + `web-ci`), caught & fixed cross-package Zod build failure (`PR #33`) |
| **Day 22** | Docker Containerization | Multi-stage `apps/api/Dockerfile`, `apps/web/Dockerfile`, `.dockerignore`, `docker-compose.yml`, fixed Prisma Alpine OpenSSL (`PR #35`) |
| **Day 23** | AWS Staging Deployment | Deployed to EC2 + AWS RDS PostgreSQL 16 (`ap-south-1`), `136/136` Newman staging assertions passed (`c26f83c`) |
| **Day 24** | Continuous Deployment & Review | `.github/workflows/cd.yml`, `Deploy_to_Staging_SOP.md` (with rollback guide), Week 4 review |

### Unresolved Issues / Pending Follow-ups
1. **HTTPS / TLS:** Blocked without a custom domain/DNS/TLS certificate in the sandbox; staging currently serves over HTTP.
2. **Private S3 Attachments:** `apps/api/src/services/attachment.service.ts` currently stores attachments on local Docker volume `/app/uploads`; S3 + EC2 IAM role integration remains a future enhancement.
3. **EC2 Dynamic IP:** Public IP changes when EC2 is stopped/started unless an Elastic IP is attached (requires updating `EC2_HOST` secret and `CORS_ORIGIN` in `.env.aws`).

