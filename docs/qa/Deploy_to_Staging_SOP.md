# Deploy to Staging SOP & Rollback Guide — SupportDesk

**Environment:** AWS Staging (`ap-south-1` Mumbai — EC2 + RDS PostgreSQL 16)  
**Workflow:** `.github/workflows/cd.yml` (`SupportDesk CD (Staging)`)  
**Compose File:** `docker-compose.aws.yml`  
**Runtime Env File on EC2:** `~/deployments/SupportDesk/.env.aws` (`chmod 600`, never committed)

---

## 1. Prerequisites & Required GitHub Secrets

Configure these in **GitHub Repository -> Settings -> Environments -> `staging` (or Repository Secrets)**:

| Secret Name | Purpose | Example / Notes |
| :--- | :--- | :--- |
| `EC2_HOST` | Current EC2 Public IPv4 or domain | e.g. `13.207.39.61` (update if EC2 restarts without Elastic IP) |
| `EC2_USER` | SSH username on EC2 | `ubuntu` |
| `EC2_SSH_KEY` | Private SSH `.pem` key for EC2 | Never commit to Git or print in logs |
| `STAGING_TEST_PASSWORD` | Password for seeded staging test accounts | Passed to Newman at runtime only |

**AWS Prerequisites:**
1. RDS instance `supportdesk-postgres` must be **Available**.
2. EC2 instance must be **Running**, with inbound **HTTP `80`** open and **SSH `22`** restricted (or open to GitHub Actions runner during CD).
3. `.env.aws` on EC2 (`~/deployments/SupportDesk/.env.aws`) must have `CORS_ORIGIN=http://<EC2_HOST>`.

---

## 2. Automated Deployment Flow (CD)

1. Merge a reviewed PR into `main` (or trigger **Actions -> SupportDesk CD (Staging) -> Run workflow**).
2. **Job 1 (`verify-docker-build`):** Checks out `main` and verifies both `apps/api/Dockerfile` and `apps/web/Dockerfile.aws` build cleanly.
3. **Job 2 (`deploy-aws-staging`):** SSHes into EC2, updates `~/deployments/SupportDesk` to `origin/main`, runs:
   ```bash
   sudo docker compose -f docker-compose.aws.yml --env-file .env.aws up -d --build --wait
   ```
   and verifies `GET http://127.0.0.1/health` returns `200 OK`.
4. **Job 3 (`post-deploy-smoke-tests`):** Runs Newman against `http://<EC2_HOST>/api` (`34` test cases / `136` assertions) and uploads `staging-smoke-report.html` as a workflow artifact (with `authorization` headers and sensitive data redacted).

---

## 3. Post-Deployment Verification Checklist

- [ ] GitHub Actions `SupportDesk CD (Staging)` shows all 3 jobs green (`verify-docker-build`, `deploy-aws-staging`, `post-deploy-smoke-tests`).
- [ ] Download and inspect `staging-smoke-report` artifact (`136/136` assertions passed, `0` failed).
- [ ] `GET http://<EC2_HOST>/health` returns `{"data":{"status":"ok","service":"SupportDesk API"}}`.
- [ ] `http://<EC2_HOST>/login` loads the React frontend cleanly.

---

## 4. Rollback Procedure

If a deployment introduces a regression or fails post-deploy smoke tests:

### Option A: Git Revert (Recommended — preserves history & triggers CD automatically)
```bash
git checkout main
git pull origin main
# For a normal single-parent commit:
git revert <bad-commit-sha> --no-edit
# For a two-parent PR merge commit into main:
git revert -m 1 <merge-commit-sha> --no-edit
git push origin main
```
GitHub Actions CD automatically redeploys the reverted code and re-runs Newman smoke tests **when `.github/workflows/cd.yml` remains present on `main`**. If the revert itself removes `.github/workflows/cd.yml`, pushing to `main` will not trigger an automatic redeploy — run **Option B** manually on EC2 to restore staging.

### Option B: Direct Emergency Rollback on EC2
> **Concurrency Note:** Direct EC2 rollback does not update `main` or coordinate with GitHub Actions `deploy-staging`. First **cancel or wait for any in-progress `SupportDesk CD (Staging)` runs** in GitHub Actions so an active run cannot overwrite your rollback with its recorded SHA, and hold new merges or manual CD runs until `main` is reverted via Option A.

1. SSH into EC2:
   ```bash
   cd ~/deployments/SupportDesk
   git log -n 5 --oneline
   ```
2. Check out the last known-good commit SHA:
   ```bash
   git checkout --detach <previous-good-sha>
   ```
   > **Nginx BOM Caution (`c26f83c` or earlier):** `apps/web/Dockerfile.aws` copies `apps/web/nginx.aws.conf` into Nginx. Revisions at or before `c26f83c` contain a UTF-8 BOM in `apps/web/nginx.aws.conf` that causes Nginx to fail on startup (`unknown directive "server"`). If rebuilding `c26f83c` or earlier, strip the BOM before rebuilding and restore the tracked file afterward so future CD checkouts stay clean:
   ```bash
   python3 -c "p='apps/web/nginx.aws.conf'; s=open(p,'rb').read().lstrip(b'\xef\xbb\xbf').replace(b'\r\n',b'\n'); open(p,'wb').write(s)"
   sudo docker compose -f docker-compose.aws.yml --env-file .env.aws up -d --build --wait
   git checkout -- apps/web/nginx.aws.conf
   curl -fsS http://127.0.0.1/health
   ```
3. **Database Migration Caution:** Forward Prisma migrations (`npx prisma migrate deploy`) are **not** automatically reversed by rolling back an app container image. Always take an **AWS RDS snapshot** before deploying destructive schema changes, and restore from snapshot only if a schema migration itself broke compatibility.

