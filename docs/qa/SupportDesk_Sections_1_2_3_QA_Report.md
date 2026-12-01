# SupportDesk — Senior QA E2E Test Report (Sections 1, 2, 3 & Related Features)

**Report ID:** `QA-REP-2026-SECTIONS-1-3`  
**Date:** Friday, 27 November 2026  
**Auditor:** Senior QA Engineer  
**Target Branch:** `samarth`  
**Test Environment:** Express 5.3.0 + PostgreSQL 16 (`supportdesk_test` on `:5433`) + React 19 / Vite 7.3.8  
**Quality Verdict:** **PASS — 100% EXPECTED VS ACTUAL MATCH (233 / 233 TESTS PASSED) ✅**

---

## 1. Executive Summary

An end-to-end Senior QA audit was executed against all newly implemented **Customer (Section 1)**, **Agent (Section 2)**, **Admin (Section 3)**, and **Related Core Features** (Dynamic Role Dashboard, Profile & Password Management, Ticket Assignment, RBAC, and Tenant Isolation).

Realistic dummy data was seeded across 4 personas (`customer1@test.com`, `customer2@test.com`, `agent@test.com`, `admin@test.com`) and executed via Supertest against the live Express application and isolated PostgreSQL test database, alongside the full Jest and Vitest suites.

| Verification Suite | Scope | Executed | Passed | Failed | Verdict |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Sections 1–3 Live DB E2E QA Suite** (`sections-1-3-qa.test.ts`) | Dynamic Dashboard, Profile, Attachments, SLA, CSAT, Unread, Tags, Bulk, AuditLog, Admin Console | 19 | 19 | 0 | **PASS ✅** |
| **Full Backend Jest Suite** (`apps/api`) | Unit, AI Guardrails, Prompt Injection, Integration & E2E | 162 (13 suites) | 162 | 0 | **PASS ✅** |
| **Full Frontend Vitest Suite** (`apps/web`) | UI Components, Hooks, Dashboard, Admin, Ticket Detail, AI Flows | 71 (17 suites) | 71 | 0 | **PASS ✅** |
| **Total Automated Verification** | **Full Stack** | **233** | **233** | **0** | **100% PASS ✅** |

---

## 2. Defects Found & Resolved During QA (RCA Log)

| Defect ID | Severity | Component | Symptom | Root Cause & Fix | Re-Test Verdict |
| :--- | :---: | :--- | :--- | :--- | :---: |
| **BUG-S3-01** | High | `user.controller.ts` / `user.service.ts` | `GET /users?page=1&limit=20` returned HTTP 500 (`Argument take: Expected Int, provided String`). | Express 5 `req.query` is read-only; `validateQuery` stores parsed ints on `res.locals.validatedQuery`. Updated controller to read `res.locals.validatedQuery` and coerced `page`/`limit` in `user.service.ts`. | **FIXED & VERIFIED ✅** |
| **BUG-S2-01** | Medium | `ticket.service.ts` | Mocked unit tests timed out after 5,000 ms on `updateTicket`. | `ticket.service.ts` called `prisma.auditLog.createMany` directly instead of routing through `ticketRepository.createAuditLogs?.()`. Moved to repository so mocked unit tests stay isolated from DB. | **FIXED & VERIFIED ✅** |
| **BUG-S1-01** | Medium | `TicketDetailPage.tsx` | Existing `TicketDetailPage.test.tsx` threw `No QueryClient set`. | Added `useQuery` directly in `TicketDetailPage` without `QueryClientProvider` in unit tests. Replaced with `useEffect` + `fetchAgents()` / `fetchTags()` with graceful error handling. | **FIXED & VERIFIED ✅** |
| **BUG-S3-02** | Low | `users.api.ts` / `admin.routes.ts` | Frontend `tsc -b` failed on `apiClient.put`. | `apiClient` exposes `patch` rather than `put`. Aligned route and client to `PATCH /admin/sla-policy`. | **FIXED & VERIFIED ✅** |

---

## 3. Detailed E2E Test Cases Matrix (Expected vs. Actual)

### Module A: Dynamic Role Dashboard & Profile Management

| Test ID | Feature | Dummy Test Data | Expected Output | Actual Output | Verdict |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **QA-01** | Customer Dashboard | `GET /dashboard/stats` (`customer1@test.com`) | HTTP 200; `role: "customer"`, `waitingOnMeTickets` array present, `admin` omitted. | HTTP 200; exact customer-scoped payload, `admin` undefined. | **PASS ✅** |
| **QA-02** | Agent Dashboard | `GET /dashboard/stats` (`agent@test.com`) | HTTP 200; `role: "agent"`, `assignedToMeCount` & `unassignedCount` numbers present, `admin` omitted. | HTTP 200; operational queue counts returned accurately. | **PASS ✅** |
| **QA-03** | Admin Dashboard | `GET /dashboard/stats` (`admin@test.com`) | HTTP 200; `role: "admin"`, `admin.userStats.totalUsers >= 4`, `agentWorkload`, `recentAuditLogs`. | HTTP 200; full system KPIs, workload, and audit logs returned. | **PASS ✅** |
| **QA-04** | Profile & Password | `PATCH /auth/profile` (`Alice Johnson Updated`), `PATCH /auth/password` (wrong vs valid current pw) | Profile name updates (200); wrong current password rejected (401); valid password update succeeds (200). | Profile updated (200); wrong password rejected (401); valid update succeeded (200). | **PASS ✅** |

### Module B: Section 1 — Customer Self-Service & Clarity

| Test ID | Feature | Dummy Test Data | Expected Output | Actual Output | Verdict |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **QA-05** | SLA Auto-Calculation | `POST /tickets` (`priority: "P2"`, `"QA Dummy P2 Billing Issue"`) | HTTP 201; `slaDueTime` populated ~4 hours ahead of creation time. | HTTP 201; `slaDueTime` set within 3.5h–4.5h window. | **PASS ✅** |
| **QA-06** | Attachments + IDOR + MIME | `POST /tickets/:id/attachments` (`error-screenshot.png`, `image/png`); `bob` download; `malware.exe` | Owner upload (201) & download (200 `image/png`); other customer blocked (404); `.exe` MIME rejected (400). | Upload 201, download 200 `image/png`, IDOR blocked 404, invalid MIME blocked 400. | **PASS ✅** |
| **QA-07** | Customer Resolve & Reopen | `PATCH /tickets/:id` (`in_progress` $\rightarrow$ `resolved` $\rightarrow$ `open`) | `in_progress` rejected (403); `resolved` succeeds (200); reopen to `open` succeeds (200). | `in_progress` 403 Forbidden; `resolved` 200; `open` 200. | **PASS ✅** |
| **QA-08** | CSAT Rating | `POST /tickets/:id/rating` (`rating: 5`, `"Super fast resolution!"`) | Blocked while `open` (400); succeeds once `resolved` (200) and persists on `GET /tickets/:id`. | Blocked 400 while open; 200 once resolved; `csat.rating === 5` returned. | **PASS ✅** |
| **QA-09** | Unread Reply Indicator | Agent posts internal note, then public reply; `GET /tickets` as customer | Internal note leaves `lastAgentReplyAt: null`; public reply sets `lastAgentReplyAt` timestamp. | `lastAgentReplyAt` remained `null` on internal note; populated on public reply. | **PASS ✅** |

### Module C: Section 2 — Agent Productivity

| Test ID | Feature | Dummy Test Data | Expected Output | Actual Output | Verdict |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **QA-10** | Tags CRUD & Filter | `GET /tickets/tags`, `POST/DELETE /tickets/:id/tags`, `GET /tickets?tagId=...` | Customer blocked (403); Agent adds tag (200), filters queue by `tagId` (200), removes tag (200). | Customer 403; Agent add 200, filter matched ticket 200, delete 200. | **PASS ✅** |
| **QA-11** | Queue Quick Filters | `GET /tickets?unassigned=true`, `GET /tickets?overdue=true` | `unassigned=true` returns only `assigneeId: null`; `overdue=true` includes past-SLA active ticket. | Both filters returned exact matching subsets (200). | **PASS ✅** |
| **QA-12** | Bulk Actions | `POST /tickets/bulk` (`assign` & `status: "in_progress"` on 2 tickets) | Customer gets 403; Agent bulk-assigns & updates status returning `updatedCount: 2` (200). | Customer 403; Agent bulk assign & status both returned `updatedCount: 2` (200). | **PASS ✅** |
| **QA-13** | Activity Timeline | Agent changes status to `waiting_on_customer`; `GET /tickets/:id` | `auditLogs` array contains `status_changed` event with actor details. | `auditLogs` returned chronological `status_changed` entry (200). | **PASS ✅** |

### Module D: Section 3 — Admin Governance, Analytics & Control

| Test ID | Feature | Dummy Test Data | Expected Output | Actual Output | Verdict |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **QA-14** | Admin RBAC Isolation | Customer & Agent call `GET /users` and `GET /admin/ai-usage` | Both receive HTTP 403 Forbidden. | Both received HTTP 403 Forbidden. | **PASS ✅** |
| **QA-15** | User Mgmt & PW Reset | `GET /users?page=1&limit=20`, `POST /users`, `POST /users/:id/reset-password`, self-suspend | List 200; create 201; password reset 200 & new user logs in (200); self-suspend blocked (400). | All 4 assertions matched expected status codes & behaviors. | **PASS ✅** |
| **QA-16** | SLA Policy & Tag Mgmt | `PATCH /admin/sla-policy` (`P1: 2`), `POST/DELETE /admin/tags` (`qa-smoke`) | SLA policy updates & persists (200); custom tag created (201) and deleted (200). | Policy updated 200; tag created 201 and deleted 200. | **PASS ✅** |
| **QA-17** | AI Usage & Cost | `GET /admin/ai-usage` | HTTP 200 with `totalRequests`, `totalTokens`, `totalCostUsd`, `recentLogs`. | HTTP 200 with all telemetry fields present. | **PASS ✅** |
| **QA-18** | Soft-Delete Recovery | Agent deletes ticket (`DELETE /tickets/:id`); Admin lists & restores | Deleted ticket appears in `GET /admin/tickets/deleted` (200); `restore` makes it accessible again (200). | Deleted list contained ticket; after restore, `GET /tickets/:id` returned 200. | **PASS ✅** |
| **QA-19** | CSV / JSON Exports | `GET /admin/reports/export` (`tickets` CSV, `agents` JSON, `audit` CSV) | HTTP 200 with `text/csv` / `application/json` headers and valid formatted rows. | All 3 exports returned HTTP 200 with expected headers and CSV/JSON columns. | **PASS ✅** |

