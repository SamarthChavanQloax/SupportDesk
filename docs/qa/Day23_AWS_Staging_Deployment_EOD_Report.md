# Day 23 – AWS Staging Deployment (EOD Report)

**Project:** SupportDesk  
**Date:** Friday, 4 December 2026 (verified & finalized 5 December 2026)  
**Week:** 4 — Software Testing, QA, CI/CD and Cloud Deployment  
**Repository:** `https://github.com/SamarthChavanQloax/SupportDesk.git`  
**Deployed Commit SHA:** `c26f83c` (`main`)

---

## EOD report

- **Tasks completed:**
  1. Provisioned and connected AWS RDS PostgreSQL 16 (`supportdesk-postgres`) in `ap-south-1` (Mumbai) to the EC2 Docker host.
  2. Configured `.env.aws` (`chmod 600`, URL-encoded RDS credentials, 64-char `JWT_SECRET`, `CORS_ORIGIN=http://13.207.39.61`) without committing secrets to Git.
  3. Deployed `docker-compose.aws.yml` (`migrate`, `api`, `web`) on EC2; stripped UTF-8 BOM from `apps/web/nginx.aws.conf` so Nginx started cleanly on port `80`.
  4. Applied Prisma migrations (`npx prisma migrate deploy`) and seeded demo data (`node dist/prisma/seed.js`) into RDS.
  5. Validated live staging end-to-end in the browser and via Newman (`35` requests, `136/136` assertions passed) using `postman/SupportDesk_Staging.postman_environment.json`.
- **AWS account / approved sandbox:** Ready (`ap-south-1` Mumbai training account)
- **AWS region:** `ap-south-1` (Asia Pacific — Mumbai)
- **IAM identity and MFA status:** *Verify in AWS Console (IAM / Root MFA status — never share credentials).*
- **Budget alert:** *Verify in AWS Console -> Billing & Cost Management -> Budgets (alert notifies only; does not auto-stop resources).*
- **VPC / subnet configuration:** EC2 (`ip-172-31-18-42`) in VPC public subnet (`172.31.x.x`) with Security Group allowing HTTP `80`; RDS (`supportdesk-postgres`) in private DB subnet group.
- **EC2 instance status and size:** Running (Ubuntu, Docker Engine + Compose, Public IPv4 `13.207.39.61`; stopped overnight to save cost and restarted for testing).
- **RDS status:** Available (`supportdesk-postgres`, PostgreSQL 16, endpoint `supportdesk-postgres.cvacuoo4qrhf.ap-south-1.rds.amazonaws.com:5432`).
- **RDS public accessibility:** *Not verified via CLI — confirm `Publicly accessible = No` and SG `5432` restricted to EC2 SG in AWS Console.*
- **S3 bucket public access block:** *Not configured / Not verified — `apps/api/src/services/attachment.service.ts` currently stores attachments on local disk (`/app/uploads` in `supportdesk_uploads` volume), not S3.*
- **IAM role / S3 access test:** *Not verified — pending S3 bucket + EC2 IAM role setup and `attachment.service.ts` S3 integration.*
- **Docker deployment:** Pass (`supportdesk-migrate-1` `Exited (0)`, `supportdesk-api-1` `Up (healthy)`, `supportdesk-web-1` `Up (healthy)` on `80:80`).
- **HTTPS staging URL:** Blocked — no custom staging domain/DNS/TLS certificate provisioned in sandbox; currently served over HTTP at `http://13.207.39.61`.
- **Postman staging run:** Pass (`35` requests, `136 / 136` assertions passed, `0` failed, `8.7s`, avg `161ms`; HTML report saved at `docs/qa/reports/day23-staging-newman-report.html`).
- **Failed requests / bugs:**
  1. `apps/web/nginx.aws.conf` had a UTF-8 BOM at byte 0 (`nginx: [emerg] unknown directive "server"` on EC2); fixed on EC2 by stripping BOM + CRLF.
  2. `dist/prisma/seed.js` looked for `/app/dist/data/sample-tickets.json` instead of `/app/data`; resolved on EC2 via symlink `ln -sfn /app/data /app/dist/data`.
  3. Unencoded `@` in initial RDS password broke URI parsing until URL-encoded (password subsequently rotated in RDS).
- **CloudWatch / application log findings:** Container logs verified via `docker logs` (`GET /health 200`, `POST /api/auth/login 200`, `prisma migrate deploy` applied); CloudWatch agent not separately configured.
- **Estimated or visible resource cost:** *Verify in AWS Billing / Cost Explorer (EC2 + RDS stopped overnight to minimize usage).*
- **Deployment commit SHA / image tag:** Commit `c26f83c` (`main`); Docker images `supportdesk-api:aws` and `supportdesk-web:aws`.
- **Resources retained for Day 24:** EC2 instance (`13.207.39.61`), RDS PostgreSQL (`supportdesk-postgres`), Docker volumes (`supportdesk_uploads`, `supportdesk_data`), `.env.aws` on EC2.
- **Challenges / blockers:** No custom domain/TLS cert for HTTPS; S3 attachment integration not yet implemented in `attachment.service.ts`; EC2 public IP changes on stop/start unless an Elastic IP is attached.
- **Pending tasks:**
  1. Complete remaining browser smoke testing (Agent/Customer comment visibility cross-check, Admin flow, and resolve 403 login redirect check).
  2. Confirm/capture AWS Console screenshots for RDS `Publicly accessible = No`, Security Group rules, Root/IAM MFA, and AWS Budget alert.
  3. Provision private S3 bucket + EC2 IAM role (if required before Day 24) and/or document HTTPS domain blocker.
  4. Commit & push Day 23 staging environment + EOD report (`docs/qa/Day23_AWS_Staging_Deployment_EOD_Report.md`).
- **GitHub branch / PR:** `https://github.com/SamarthChavanQloax/SupportDesk.git` — `main` (`c26f83c`) / Day 23 EOD branch pending commit.

---

## Target Staging Architecture Diagram

```mermaid
flowchart LR
    User["Tester / Postman / Browser"] -->|HTTP :80| Nginx["EC2: Nginx Reverse Proxy (supportdesk-web:aws)"]
    Nginx -->|Static SPA /| Web["React + Vite Dist"]
    Nginx -->|/api/* , /health , /docs| API["EC2: Express API (supportdesk-api:aws :3000)"]
    API -->|Prisma TLS :5432| RDS[("AWS RDS PostgreSQL 16 (Private Subnet)")]
    API -->|Current: Local Volume| Vol[("Docker Volume: supportdesk_uploads")]
    API -.->|Target: IAM Role| S3[("Private S3 Bucket - Pending")]
```

---

## Rollback Notes
- **Code/Image rollback:** Check out previous known-good commit (`git checkout 3a0f5d9`) on EC2 and run `sudo docker compose -f docker-compose.aws.yml --env-file .env.aws up -d --build`.
- **Database note:** Prisma forward migrations (`prisma migrate deploy`) are not automatically reversed by rolling back an app container image; take an RDS snapshot before destructive schema changes.

---

## Live Staging Dashboard Screenshot

![SupportDesk Live AWS Staging Dashboard](./screenshots/day23-aws-staging-dashboard.png)

---

## Technical Review Questions

1. **IaaS vs. PaaS vs. SaaS:** IaaS (EC2) gives you virtual servers/OS control; PaaS (RDS/Elastic Beanstalk) manages the runtime/DB patching for you; SaaS (GitHub/Postman Cloud) is a fully hosted application.
2. **Region vs. Availability Zone (AZ):** A Region (`ap-south-1` Mumbai) is a geographic area; an AZ is one or more isolated data centers within that Region for fault tolerance.
3. **Why not use the AWS root account daily:** Root has unrestricted privileges over billing, account closure, and all resources; a leaked root credential compromises the entire AWS account.
4. **IAM least privilege & EC2 instance roles:** Least privilege grants only the exact actions/resources required. An EC2 instance role issues temporary, auto-rotated credentials via the instance metadata service—avoiding static access keys on disk.
5. **VPC & public vs. private subnets:** A VPC is your isolated virtual network. Public subnets route to an Internet Gateway (for EC2/load balancers); private subnets have no direct internet route (for RDS).
6. **How Security Groups protect EC2 and RDS:** Security groups act as stateful virtual firewalls—EC2 allows only web traffic (`80`/`443`) and restricted SSH, while RDS (`5432`) allows inbound traffic **only** from the EC2 Security Group ID.
7. **Why RDS must not be publicly accessible:** Exposing port `5432` to the internet invites brute-force attacks and credential stuffing directly against the database.
8. **EC2 vs. RDS:** EC2 is a general-purpose virtual server you manage; RDS is a managed relational database service handling backups, patching, and engine lifecycle.
9. **How EC2 securely accesses a private S3 bucket:** Attach an IAM Instance Profile role with scoped `s3:PutObject` / `s3:GetObject` permissions to EC2, keep S3 Block Public Access enabled, and use short-lived pre-signed URLs if clients need temporary access.
10. **What HTTPS protects & why a valid TLS certificate is required:** HTTPS encrypts traffic in transit (preventing eavesdropping/tampering on tokens and passwords) and proves server identity; self-signed certs fail browser trust and allow MITM warnings.
11. **AWS Budget alert vs. hard spending limit:** A Budget alert only sends an email/SNS notification when a threshold is crossed—it does **not** automatically stop EC2/RDS instances.
12. **How to identify and roll back a failed staging deployment:** Check `docker compose ps -a`, `docker logs`, `/health`, and Postman/Newman assertions; if a release fails, redeploy the previous known-good Git SHA/image tag and verify health checks pass.

