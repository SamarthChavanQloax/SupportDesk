# Day 21 – GitHub Actions CI Pipeline (EOD Report)

**Project:** SupportDesk  
**Date:** Wednesday, 2 December 2026  
**Week:** 4 — Software Testing, QA, CI/CD and Cloud Deployment  
**Repository:** `https://github.com/SamarthChavanQloax/SupportDesk.git`  
**Branch:** `ci/day21-github-actions`

---

## EOD Report

- **Tasks completed:**
  1. Inspected repository structure, monorepo packages (`apps/api`, `apps/web`), lockfiles (`apps/api/package-lock.json`, `apps/web/package-lock.json`), and `.github/workflows/` (previously empty with `.gitkeep` only).
  2. Created `.github/workflows/ci.yml` (`SupportDesk CI`) using GitHub Actions only, without introducing Jest, Supertest, Newman, or any new testing framework.
  3. Configured least-privilege `contents: read` permissions, concurrency cancellation, Node.js `22` setup with `npm` lockfile caching, and separate monorepo jobs (`api-ci` and `web-ci`).
  4. Verified all CI commands locally (`prisma:validate`, `prisma:generate`, `tsc`, and `tsc -b && vite build`).
- **Workflow file(s) created/updated:** `.github/workflows/ci.yml`
- **Workflow triggers:** `push` and `pull_request` targeting `main` and `samarth`.
- **Jobs and steps configured:**
  - **`api-ci` (`working-directory: apps/api`, `runs-on: ubuntu-latest`):**
    1. `actions/checkout@v4`
    2. `actions/setup-node@v4` (`node-version: '22'`, `cache: 'npm'`, `cache-dependency-path: apps/api/package-lock.json`)
    3. `npm ci`
    4. `npm run prisma:validate` (with non-secret placeholder `DATABASE_URL`)
    5. `npm run prisma:generate`
    6. `npm run build` (`tsc`)
  - **`web-ci` (`working-directory: apps/web`, `runs-on: ubuntu-latest`):**
    1. `actions/checkout@v4`
    2. `actions/setup-node@v4` (`node-version: '22'`, `cache: 'npm'`, `cache-dependency-path: apps/web/package-lock.json`)
    3. `npm ci`
    4. `npm run build` (`tsc -b && vite build`)
- **Dependency installation:** Pass (verified lockfiles `apps/api/package-lock.json` and `apps/web/package-lock.json`; `npm ci` configured in CI).
- **Lint / type-check:**
  - **Lint:** Not configured (`eslint` / `prettier` scripts do not exist in `apps/api/package.json` or `apps/web/package.json`).
  - **Type-check:** Pass (`tsc` in `apps/api` and `tsc -b` in `apps/web` both passed locally with exit code `0`).
- **Production build:** Pass (`apps/api` `tsc` compiled cleanly; `apps/web` `vite build` transformed 214 modules and built `dist/` in 2.81s).
- **GitHub Actions run URL:**
  - Passing run (`5c1c0f6`): `https://github.com/SamarthChavanQloax/SupportDesk/actions/runs/46861022373` (**success**)
  - Initial failing run (`b01f5a5`): `https://github.com/SamarthChavanQloax/SupportDesk/actions/runs/46859801697` (`web-ci` failed due to missing `apps/api/node_modules/zod`; fixed in `5c1c0f6`)
- **Branch protection / required checks:** Not yet configured on `main` (requires repository Settings -> Branches -> Branch protection rule on GitHub).
- **Bugs identified:** Cross-package dependency coupling caught by CI: `apps/web/src/features/tickets/schema/ticket-schema.ts` imports `apps/api/src/validations/ticket.validation.ts` directly, so `web-ci` failed on first GitHub Actions run (`TS2307: Cannot find module 'zod'`) when `apps/api/node_modules` was not installed in the `web-ci` runner. Fixed by installing `apps/api` dependencies from `apps/api/package-lock.json` in `web-ci` before building `apps/web`.
- **Challenges / blockers:** `gh` CLI is not installed locally; verified Actions runs and PR status via GitHub UI and REST API.
- **Pending tasks:** Optionally enable **Branch protection -> Require status checks (`API Type-Check, Prisma & Build`, `Web Type-Check & Production Build`)** on `main` in GitHub repository settings.
- **GitHub branch / PR:** `https://github.com/SamarthChavanQloax/SupportDesk.git` — branch: `ci/day21-github-actions`, PR `#33`: `https://github.com/SamarthChavanQloax/SupportDesk/pull/33`.

---

## Technical Review Questions

1. **What is GitHub Actions, and how does a workflow run?**  
   GitHub Actions is GitHub's built-in CI/CD automation platform. When a configured event (like `push` or `pull_request`) occurs, GitHub spins up a clean virtual runner (e.g., `ubuntu-latest`), checks out the code, and executes each job's steps sequentially, reporting pass/fail status back to the commit and PR.
2. **Purpose of `on`, `jobs`, `steps`, and `runs-on`:**
   - `on`: Defines the events/branches that trigger the workflow (`push`, `pull_request`).
   - `jobs`: Top-level units of work (`api-ci`, `web-ci`) that run in parallel by default on separate runners.
   - `runs-on`: Specifies the runner OS environment (`ubuntu-latest`).
   - `steps`: Ordered tasks/commands executed inside a job (`uses:` actions or `run:` shell commands).
3. **`push` vs. `pull_request` triggers:**  
   `push` runs whenever commits are pushed directly to matching branches; `pull_request` runs against the merge commit of a PR targeting a protected branch (and isolates secrets from untrusted fork PRs).
4. **Why install dependencies from the committed lockfile (`npm ci`)?**  
   `npm ci` installs exact versions from `package-lock.json`, fails if `package.json` and the lockfile are out of sync, and guarantees deterministic, repeatable builds across local and CI environments.
5. **Why are linting, type-checking, and production builds useful CI checks?**  
   They catch syntax/style issues, TypeScript contract mismatches (`tsc`), schema errors (`prisma validate`), and bundling failures (`vite build`) automatically before broken code reaches `main`.
6. **How should secrets be stored and accessed in GitHub Actions?**  
   Store sensitive values in **GitHub Repository/Environment Secrets** and reference them via `${{ secrets.SECRET_NAME }}`. Never hardcode credentials in YAML, never echo them in logs, and avoid exposing deployment secrets to untrusted fork PRs.
7. **How does a failed required status check prevent a PR from being merged?**  
   When **Require status checks to pass before merging** is enabled in GitHub Branch Protection rules for `main`, GitHub disables the **Merge** button until every required job (`api-ci`, `web-ci`) finishes with exit code `0`.
8. **How do you inspect and troubleshoot a failed GitHub Actions run?**  
   Open the **Actions** tab (or click **Details** on the failed PR check), select the failed job and red-marked step, read the exact error output/exit code, reproduce the failing command locally in the matching `working-directory`, fix it, and push a new commit to re-trigger CI.

