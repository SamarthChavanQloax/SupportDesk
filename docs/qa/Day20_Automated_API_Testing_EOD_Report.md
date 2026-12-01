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
- **Postman Collection Runner result:** Day 19 baseline passed 64/64 assertions in Postman Desktop Runner (`3s 921ms`, avg `28 ms`); Day 20 updated collection (136 assertions, `TC-01`–`TC-34` with `{{testPassword}}` set in Current Value) is ready to re-run in Postman Collection Runner.
- **Newman execution result:** Passed (`35` requests, `136/136` assertions passed, `0` failed, total duration `3.5s`, avg response time `20 ms`, min `2 ms`, max `143 ms`).
- **HTML report location:** `docs/qa/reports/day20-newman-report.html`
- **Bugs identified:** 0 blocking functional bugs; 2 minor contract/rate-limiter observations retained from Day 19 (`POST /auth/register` returns user object directly without token while `POST /auth/login` returns `{ accessToken, user }`; `loginRateLimiter` runs before `validateBody(loginSchema)` so `400` login payloads count toward the 10-attempt limit).
- **Challenges / blockers:**
  1. Global `newman-reporter-htmlextra` was not discovered by the local `newman` package inside `apps/api/node_modules`; resolved by installing `newman-reporter-htmlextra` in `apps/api` devDependencies.
  2. Docker Desktop had to be started so `supportdesk-postgres` (port `5433`) was healthy before running Newman.
- **Pending tasks:** Re-run the updated 136-assertion collection in Postman Desktop Collection Runner (after entering `testPassword` in Current Value), commit Day 20 deliverables, push branch `samarth`, and open/link the PR.
- **GitHub branch / PR:** `https://github.com/SamarthChavanQloax/SupportDesk.git` (branch: `samarth`; PR pending push).

---

## Week 4 Review Summary

1. **Manual vs. automated API testing:** Manual testing sends requests one-by-one and verifies responses visually (ideal for exploratory debugging); automated testing uses `pm.test(...)` scripts and Collection Runner/Newman to validate status codes, response times, schemas, and data privacy repeatably in seconds.
2. **Pre-request scripts vs. test scripts:** Pre-request scripts run *before* sending a request (e.g., generating unique `Date.now()` emails in `TC-01`/`TC-14` or creating a throwaway ticket in `TC-26`); test scripts run *after* receiving the response to assert behavior and store chained variables (`pm.environment.set`).
3. **JavaScript assertions & response validation:** Assertions check status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`), response time (`< 1000ms`), JSON format (`pm.response.to.be.json`), envelope structure (`data`, `error`, `meta`), field types, and security invariants (no `passwordHash`, no internal notes leaked to customers).
4. **Environment variables & dynamic values:** Static/secret config (`baseUrl`, `customerEmail`, `testPassword`) and runtime tokens/IDs (`customerToken`, `agentToken`, `adminToken`, `ticketId`, `createdUserId`) live in `SupportDesk Local`, with secrets left blank in the committed JSON.
5. **API request chaining:** `TC-04`/`06`/`07` (Login -> save tokens) -> `TC-18` (Create ticket -> save `ticketId`) -> `TC-22` (`GET /tickets/{{ticketId}}`) -> `TC-24` (`PATCH /tickets/{{ticketId}}`) -> `TC-27`–`TC-32` (Add & list comments on `{{ticketId}}`) -> `TC-33`/`TC-34` (Soft-delete cleanup & verify `404`).
6. **Collection Runner vs. Newman:** Collection Runner executes inside the Postman Desktop GUI for interactive inspection; Newman is the CLI runner used for headless execution, CI/CD pipelines, and generating shareable `htmlextra` reports.
7. **Investigating a failed test vs. reporting a defect:** Inspect the failed assertion's actual HTTP status and response body first—check whether the environment variable/server/DB state was misconfigured, whether the test script expected the wrong field name (e.g., `data.token` vs. `data.accessToken`), or whether the backend itself violated the API contract (genuine defect).

