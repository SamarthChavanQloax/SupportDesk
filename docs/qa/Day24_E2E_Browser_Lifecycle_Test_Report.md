# SupportDesk E2E Browser Lifecycle Test Report

**Environment:** AWS Staging (`http://16.4.44.231`)  
**Date:** 9 December 2026  
**Ticket Tested:** `TCK-2026-0056` (`http://16.4.44.231/tickets/56`)  
**Overall Result:** **PASS (End-to-End Lifecycle Complete)** — 2 UI/session bugs & 1 minor role-label glitch identified for fix.

---

## Test Case Summary

| ID | Role | Scenario | Expected Outcome | Actual Result | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-E2E-01** | Customer (`alice.customer@example.com`) | Sign in & view ticket list | Redirect to `/tickets`, list loads without errors | `POST /api/auth/login` -> `200`; `/tickets` loaded (`18 tickets`), zero console/network errors | **PASS** |
| **TC-E2E-02** | Customer (`alice.customer@example.com`) | Raise new ticket (`E2E Browser Lifecycle Test - Login Timeout`, `P2 - High`) | `POST /api/tickets` -> `201`, ticket created with `Open` status | Created `TCK-2026-0056` (ID `56`), Status `Open`, Priority `P2 - High`, SLA `Expected response in ~4h` | **PASS** |
| **TC-E2E-03** | Agent (`dave.agent@example.com`) | Assign ticket, move to `In Progress`, post Internal Note + Public Reply, mark `Resolved` | Ticket assigned, internal note saved, public reply visible to customer, status -> `Resolved` | Assigned (`Dave Wilson`), `In Progress`, Internal Note (`201`, hit UI stale-thread bug until re-open), Public Reply (`201`, updated `Activity & Comments (2)`), `Resolved` (`SLA Met`) | **PASS (with UI bug)** |
| **TC-E2E-04** | Admin (`admin@supportdesk.internal`) | Review dashboard KPIs, verify Internal Note + Public Reply, close ticket (`Closed`) | Dashboard stats load; Admin sees both comments; ticket closes cleanly | `/dashboard` loaded (`52` total, `28` active, `35%` resolution rate); both comments visible; `Close Ticket` modal -> `PATCH /api/tickets/56` `200`, Status `Closed` | **PASS** |
| **TC-E2E-05** | Customer (`alice.customer@example.com`) | Verify resolution message & internal note privacy | Status `Closed`, Dave's public reply visible, Dave's internal note hidden | Status `Closed`, `SLA Met`, `Activity & Comments (1)` shows Dave's public reply; internal note is **not** visible | **PASS** |

---

## Bugs & Issues Identified

1. **Bug 1 (Major UX): Session Lost on Hard Page Reload (`401 Unauthorized`)**
   - Reloading `/tickets/56` cleared in-memory auth state, causing `GET /api/users/agents`, `GET /api/tickets/tags`, and `GET /api/tickets/56` to return `401 Unauthorized` and redirect to `/login`.
2. **Bug 2 (Major UX): Comment Thread Stale After First Comment Post**
   - Posting the first comment (`POST /api/tickets/56/comments` -> `201`) on a ticket with `0` comments left `Activity & Comments (0)` in the UI until navigating away and back. Posting a second comment updated the UI immediately.
3. **Bug 3 (Minor): Role Badge Glitch (`(user)` vs `(agent)`)**
   - Newly loaded/posted agent comments temporarily displayed `(user)` instead of `(agent)` until a ticket `PATCH` refresh.
4. **Console Hint (Minor):**
   - Browser DevTools reported missing `id`/`name` attributes on some form fields (`count: 21`).

