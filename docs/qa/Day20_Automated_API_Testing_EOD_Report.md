# Day 20 – Automated API Testing, Request Chaining & Newman HTML Report (EOD Report)

**Project:** SupportDesk  
**Date:** Tuesday, 1 December 2026  
**Week:** 4 — Software Testing, QA and Automation  
**Repository:** `https://github.com/SamarthChavanQloax/SupportDesk.git`  
**Branch:** `samarth`

---

## EOD Report

- **Tasks completed:**
  1. Reviewed and reused the Day 19 Postman Collection (`postman/SupportDesk_Day19_API_Testing.postman_collection.json`) across Authentication, Users, Tickets, and Comments without duplicating collections.
  2. Added collection-level and request-level JavaScript assertions (status codes, `< 1000ms` response time threshold, JSON structure, data types, error envelopes, RBAC checks, and token validation) totaling **136 assertions** across **34 test cases**.
  3. Parameterized credentials and tokens via environment variables (`SupportDesk_Local.postman_environment.json`) with secrets (`testPassword`, `customerToken`, `agentToken`, `adminToken`) cleared in the exported file.
  4. Implemented end-to-end 7-step API request chaining (Login -> Store Token -> Create Ticket -> Get Ticket -> Update Ticket -> Add & List Comments -> Soft-Delete Cleanup & 404 Verification).
  5. Installed `newman` and `newman-reporter-htmlextra`, executed the collection via Newman, and generated a shareable HTML report with `authorization` headers and sensitive data skipped.
- **APIs automated:**
  - **Authentication:** `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PATCH /auth/profile`
  - **Users:** `GET /users/agents`, `GET /users`, `POST /users`, `PATCH /users/:id`
  - **Tickets:** `POST /tickets`, `GET /tickets`, `GET /tickets/:id`, `PATCH /tickets/:id`, `DELETE /tickets/:id`
  - **Comments:** `POST /tickets/:id/comments`, `GET /tickets/:id/comments`
- **Total assertions written:** 136 (across 34 test cases / 35 HTTP requests including pre-request setup)
- **Assertions passed:** 136 / 136
- **Assertions failed:** 0
- **Postman Collection Runner result:** Passed (`136/136` assertions passed, `0` failed, `0` skipped, `0` errors; duration `3s 925ms`, avg response time `26 ms`). Screenshots saved in `docs/qa/screenshots/day20-postman-run-summary.png` and `docs/qa/screenshots/day20-postman-run-cleanup.jpg`.
- **Newman execution result:** Passed (`35` requests, `136/136` assertions passed, `0` failed, total duration `3.5s`, avg response time `20 ms`, min `2 ms`, max `143 ms`).
- **HTML report location:** `docs/qa/reports/day20-newman-report.html`
- **Bugs identified:** 0 blocking functional bugs; 2 minor contract/rate-limiter observations retained from Day 19 (`POST /auth/register` returns user object directly without token while `POST /auth/login` returns `{ accessToken, user }`; `loginRateLimiter` runs before `validateBody(loginSchema)` so `400` login payloads count toward the 10-attempt limit).
- **Challenges / blockers:**
  1. Global `newman-reporter-htmlextra` was not discovered by the local `newman` package inside `apps/api/node_modules`; resolved by installing `newman-reporter-htmlextra` in `apps/api` devDependencies.
  2. Docker Desktop had to be started so `supportdesk-postgres` (port `5433`) was healthy before running Newman.
- **Pending tasks:** Re-run the updated 136-assertion collection in Postman Desktop Collection Runner (after entering `testPassword` in Current Value), commit Day 20 deliverables, push branch `samarth`, and open/link the PR.
- **GitHub branch / PR:** `https://github.com/SamarthChavanQloax/SupportDesk.git` (branch: `qa/day20-automated-api-testing`; PR pending push).

---

## Postman Collection Runner Screenshots

### 1. Summary & Authentication (`136/136` Passed, `3s 925ms`)
![Day 20 Postman Runner Summary](./screenshots/day20-postman-run-summary.png)

### 2. Chained Comments & Soft-Delete Cleanup (`TC-32` – `TC-34`)
![Day 20 Postman Runner Cleanup](./screenshots/day20-postman-run-cleanup.png)

---

## Automated Test Cases & Assertions (34 Test Cases / 136 Assertions)

| TC ID | Module | Method | Endpoint | Automated Scenario & Chaining | Type | Status | Assertions |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-01 | Authentication | POST | `/auth/register` | Register unique customer via `{{testPassword}}`; verify 201, JSON, `<1000ms`, no `passwordHash` | Positive | 201 | 4/4 PASS |
| TC-02 | Authentication | POST | `/auth/register` | Register duplicate email; verify 409 conflict envelope | Negative | 409 | 4/4 PASS |
| TC-03 | Authentication | POST | `/auth/register` | Register invalid email & missing fields; verify `VALIDATION_ERROR` | Negative | 400 | 4/4 PASS |
| TC-04 | Authentication | POST | `/auth/login` | Login customer (`{{customerEmail}}`); capture `customerToken` | Positive | 200 | 4/4 PASS |
| TC-05 | Authentication | POST | `/auth/login` | Login with `{{wrongPassword}}`; verify 401 unauthorized | Negative | 401 | 4/4 PASS |
| TC-06 | Authentication | POST | `/auth/login` | Login agent (`{{agentEmail}}`); capture `agentToken` | Positive | 200 | 4/4 PASS |
| TC-07 | Authentication | POST | `/auth/login` | Login admin (`{{adminEmail}}`); capture `adminToken` & `adminUserId` | Positive | 200 | 4/4 PASS |
| TC-08 | Authentication | GET | `/auth/me` | Fetch profile with `{{customerToken}}`; verify no `passwordHash` | Positive | 200 | 4/4 PASS |
| TC-09 | Authentication | GET | `/auth/me` | Fetch `/auth/me` without token; verify `UNAUTHORIZED` | Negative | 401 | 4/4 PASS |
| TC-10 | Authentication | PATCH | `/auth/profile` | Update profile with empty name; verify `VALIDATION_ERROR` | Negative | 400 | 4/4 PASS |
| TC-11 | Users | GET | `/users/agents` | List staff agents with `{{agentToken}}`; verify keys | Positive | 200 | 4/4 PASS |
| TC-12 | Users | GET | `/users` | List all users with `{{customerToken}}`; verify `FORBIDDEN` | Negative | 403 | 4/4 PASS |
| TC-13 | Users | GET | `/users` | List all users with `{{adminToken}}`; verify no `passwordHash` | Positive | 200 | 4/4 PASS |
| TC-14 | Users | POST | `/users` | Admin creates agent user; capture `createdUserId` | Positive | 201 | 4/4 PASS |
| TC-15 | Users | POST | `/users` | Admin creates user with invalid email/password/role | Negative | 400 | 4/4 PASS |
| TC-16 | Users | PATCH | `/users/{{createdUserId}}` | Admin updates chained user role to `customer` | Positive | 200 | 4/4 PASS |
| TC-17 | Users | PATCH | `/users/{{adminUserId}}` | Admin self-deactivation guard; verify 400 error | Negative | 400 | 4/4 PASS |
| TC-18 | Tickets | POST | `/tickets` | Customer creates P2 ticket; capture `{{ticketId}}` & `{{ticketRef}}` | Positive | 201 | 4/4 PASS |
| TC-19 | Tickets | POST | `/tickets` | Create ticket with short title & invalid priority | Negative | 400 | 4/4 PASS |
| TC-20 | Tickets | GET | `/tickets?page=1&limit=5` | List paginated tickets; verify `meta.page`, `meta.limit`, `total` | Positive | 200 | 4/4 PASS |
| TC-21 | Tickets | GET | `/tickets?page=-1&sortBy=passwordHash` | Reject negative page & disallowed `sortBy` field | Negative | 400 | 4/4 PASS |
| TC-22 | Tickets | GET | `/tickets/{{ticketId}}` | Retrieve chained ticket using `{{ticketId}}` | Positive | 200 | 4/4 PASS |
| TC-23 | Tickets | GET | `/tickets/999999` | Fetch non-existent ticket; verify `NOT_FOUND` | Negative | 404 | 4/4 PASS |
| TC-24 | Tickets | PATCH | `/tickets/{{ticketId}}` | Agent updates chained ticket status to `in_progress` | Positive | 200 | 4/4 PASS |
| TC-25 | Tickets | DELETE | `/tickets/{{ticketId}}` | Customer attempts delete; verify `FORBIDDEN` | Negative | 403 | 4/4 PASS |
| TC-26 | Tickets | DELETE | `/tickets/{{deleteTicketId}}` | Agent soft-deletes pre-request throwaway ticket | Positive | 200 | 4/4 PASS |
| TC-27 | Comments | POST | `/tickets/{{ticketId}}/comments` | Customer adds public comment on chained ticket | Positive | 201 | 4/4 PASS |
| TC-28 | Comments | POST | `/tickets/{{ticketId}}/comments` | Customer blocked from posting internal note (403) | Negative | 403 | 4/4 PASS |
| TC-29 | Comments | POST | `/tickets/{{ticketId}}/comments` | Agent adds internal note on chained ticket | Positive | 201 | 4/4 PASS |
| TC-30 | Comments | POST | `/tickets/{{ticketId}}/comments` | Reject whitespace-only comment body (400) | Negative | 400 | 4/4 PASS |
| TC-31 | Comments | GET | `/tickets/{{ticketId}}/comments` | Customer lists comments; verify 0 internal notes | Positive | 200 | 4/4 PASS |
| TC-32 | Comments | GET | `/tickets/{{ticketId}}/comments` | Agent lists comments; verify internal notes included | Positive | 200 | 4/4 PASS |
| TC-33 | Comments | DELETE | `/tickets/{{ticketId}}` | Cleanup: Agent soft-deletes chained ticket | Positive | 200 | 4/4 PASS |
| TC-34 | Comments | GET | `/tickets/{{ticketId}}` | Verify deleted chained ticket returns 404 `NOT_FOUND` | Negative | 404 | 4/4 PASS |

---

## Week 4 Review Summary

1. **Manual vs. automated API testing:** Manual testing sends requests one-by-one and verifies responses visually (ideal for exploratory debugging); automated testing uses `pm.test(...)` scripts and Collection Runner/Newman to validate status codes, response times, schemas, and data privacy repeatably in seconds.
2. **Pre-request scripts vs. test scripts:** Pre-request scripts run *before* sending a request (e.g., generating unique `Date.now()` emails in `TC-01`/`TC-14` or creating a throwaway ticket in `TC-26`); test scripts run *after* receiving the response to assert behavior and store chained variables (`pm.environment.set`).
3. **JavaScript assertions & response validation:** Assertions check status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`), response time (`< 1000ms`), JSON format (`pm.response.to.be.json`), envelope structure (`data`, `error`, `meta`), field types, and security invariants (no `passwordHash`, no internal notes leaked to customers).
4. **Environment variables & dynamic values:** Static/secret config (`baseUrl`, `customerEmail`, `testPassword`) and runtime tokens/IDs (`customerToken`, `agentToken`, `adminToken`, `ticketId`, `createdUserId`) live in `SupportDesk Local`, with secrets left blank in the committed JSON.
5. **API request chaining:** `TC-04`/`06`/`07` (Login -> save tokens) -> `TC-18` (Create ticket -> save `ticketId`) -> `TC-22` (`GET /tickets/{{ticketId}}`) -> `TC-24` (`PATCH /tickets/{{ticketId}}`) -> `TC-27`–`TC-32` (Add & list comments on `{{ticketId}}`) -> `TC-33`/`TC-34` (Soft-delete cleanup & verify `404`).
6. **Collection Runner vs. Newman:** Collection Runner executes inside the Postman Desktop GUI for interactive inspection; Newman is the CLI runner used for headless execution, CI/CD pipelines, and generating shareable `htmlextra` reports.
7. **Investigating a failed test vs. reporting a defect:** Inspect the failed assertion's actual HTTP status and response body first—check whether the environment variable/server/DB state was misconfigured, whether the test script expected the wrong field name (e.g., `data.token` vs. `data.accessToken`), or whether the backend itself violated the API contract (genuine defect).

