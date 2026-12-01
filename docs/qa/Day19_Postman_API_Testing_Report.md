# Day 19 — Manual & Newman API Testing Report (SupportDesk)

**Repository:** `https://github.com/SamarthChavanQloax/SupportDesk.git`  
**Branch:** `samarth`  
**Postman Collection:** `postman/SupportDesk_Day19_API_Testing.postman_collection.json`  
**Postman Environment:** `postman/SupportDesk_Local.postman_environment.json`  
**Execution Summary:** 32 test cases (33 HTTP requests including pre-request setup), **64/64 assertions passed**, **0 failed**, avg response time **24 ms**.

---

## 1. API Test Cases Executed (32 Test Cases)

### Authentication (10 Test Cases)
| ID | Method | Endpoint | Scenario | Type | Expected | Actual | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-01 | POST | `/auth/register` | Register new customer with unique email | Positive | 201 | 201 | PASS |
| TC-02 | POST | `/auth/register` | Register with duplicate email | Negative | 409 | 409 | PASS |
| TC-03 | POST | `/auth/register` | Register with invalid email & missing fields | Negative | 400 | 400 | PASS |
| TC-04 | POST | `/auth/login` | Login valid customer (`alice.customer@example.com`) | Positive | 200 | 200 | PASS |
| TC-05 | POST | `/auth/login` | Login with wrong password | Negative | 401 | 401 | PASS |
| TC-06 | POST | `/auth/login` | Login valid agent (`dave.agent@example.com`) | Positive | 200 | 200 | PASS |
| TC-07 | POST | `/auth/login` | Login valid admin (`admin@supportdesk.internal`) | Positive | 200 | 200 | PASS |
| TC-08 | GET | `/auth/me` | Fetch current authenticated user profile | Positive | 200 | 200 | PASS |
| TC-09 | GET | `/auth/me` | Fetch `/auth/me` without Bearer token | Negative | 401 | 401 | PASS |
| TC-10 | PATCH | `/auth/profile` | Update profile with empty name | Negative | 400 | 400 | PASS |

### Users (7 Test Cases)
| ID | Method | Endpoint | Scenario | Type | Expected | Actual | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-11 | GET | `/users/agents` | List staff agents directory as agent | Positive | 200 | 200 | PASS |
| TC-12 | GET | `/users` | Customer attempts to list all users | Negative | 403 | 403 | PASS |
| TC-13 | GET | `/users` | Admin lists all users (no `passwordHash` leaked) | Positive | 200 | 200 | PASS |
| TC-14 | POST | `/users` | Admin creates new agent user | Positive | 201 | 201 | PASS |
| TC-15 | POST | `/users` | Admin creates user with invalid email/password/role | Negative | 400 | 400 | PASS |
| TC-16 | PATCH | `/users/:id` | Admin updates created user role to `customer` | Positive | 200 | 200 | PASS |
| TC-17 | PATCH | `/users/:adminUserId` | Admin attempts self-deactivation (`isActive: false`) | Negative | 400 | 400 | PASS |

### Tickets (9 Test Cases)
| ID | Method | Endpoint | Scenario | Type | Expected | Actual | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-18 | POST | `/tickets` | Customer creates P2 ticket (verifies `reference` & `slaDueTime`) | Positive | 201 | 201 | PASS |
| TC-19 | POST | `/tickets` | Create ticket with short title & invalid priority | Negative | 400 | 400 | PASS |
| TC-20 | GET | `/tickets?page=1&limit=5` | List tickets with pagination metadata | Positive | 200 | 200 | PASS |
| TC-21 | GET | `/tickets?page=-1&sortBy=passwordHash` | Invalid negative page & disallowed `sortBy` field | Negative | 400 | 400 | PASS |
| TC-22 | GET | `/tickets/:id` | Owner fetches ticket by ID | Positive | 200 | 200 | PASS |
| TC-23 | GET | `/tickets/999999` | Fetch non-existent ticket ID | Negative | 404 | 404 | PASS |
| TC-24 | PATCH | `/tickets/:id` | Agent updates ticket status to `in_progress` | Positive | 200 | 200 | PASS |
| TC-25 | DELETE | `/tickets/:id` | Customer attempts to delete ticket (RBAC check) | Negative | 403 | 403 | PASS |
| TC-26 | DELETE | `/tickets/:deleteTicketId` | Agent soft-deletes throwaway ticket | Positive | 200 | 200 | PASS |

### Comments (6 Test Cases)
| ID | Method | Endpoint | Scenario | Type | Expected | Actual | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-27 | POST | `/tickets/:id/comments` | Customer adds public comment (`isInternal: false`) | Positive | 201 | 201 | PASS |
| TC-28 | POST | `/tickets/:id/comments` | Customer attempts internal note (`isInternal: true`) | Negative | 403 | 403 | PASS |
| TC-29 | POST | `/tickets/:id/comments` | Agent adds internal triage note (`isInternal: true`) | Positive | 201 | 201 | PASS |
| TC-30 | POST | `/tickets/:id/comments` | Post whitespace-only comment body | Negative | 400 | 400 | PASS |
| TC-31 | GET | `/tickets/:id/comments` | Customer lists comments (internal notes hidden) | Positive | 200 | 200 | PASS |
| TC-32 | GET | `/tickets/:id/comments` | Agent lists comments (internal notes included) | Positive | 200 | 200 | PASS |

---

## 2. Bugs & Observations Identified

No blocking functional defects were found in the tested endpoints (`64/64` assertions passed). Two minor API contract/UX observations were noted:

1. **Auth response schema inconsistency (`POST /auth/register` vs `POST /auth/login`):**
   - `POST /auth/register` returns `data: { id, name, email, role, ... }` directly (no `user` wrapper and no JWT token).
   - `POST /auth/login` returns `data: { accessToken, user: { ... } }`.
   - *Impact:* API consumers must use `data.accessToken` (not `data.token`) on login and cannot auto-authenticate from the register response without a subsequent login call.
2. **Login rate limiter runs before body validation (`apps/api/src/routes/auth.routes.ts:16`):**
   - `loginRateLimiter` (10 requests / 15 min) is mounted before `validateBody(loginSchema)`, so malformed `400` login payloads also consume rate-limit quota.

---

## 3. Postman Test Execution Screenshots

### Runner Summary & Authentication (`TC-01` – `TC-04`, 64/64 Passed)
![Postman Runner Summary and Authentication](./screenshots/day19-postman-run-summary.png)

### Comments (`TC-29` – `TC-32`, 64/64 Passed)
![Postman Runner Comments](./screenshots/day19-postman-run-comments.png)

---

## 4. EOD Progress Report

- **Tasks completed:** Created Day 19 Postman collection (`SupportDesk_Day19_API_Testing.postman_collection.json`) organized into Authentication, Users, Tickets, and Comments; updated `SupportDesk_Local.postman_environment.json`; executed all 32 test cases via Newman and Postman Desktop Runner against the live SupportDesk API; captured Postman result screenshots and documented findings in this EOD report.
- **APIs tested:**
  - Authentication: `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PATCH /auth/profile`
  - Users: `GET /users/agents`, `GET /users`, `POST /users`, `PATCH /users/:id`
  - Tickets: `POST /tickets`, `GET /tickets`, `GET /tickets/:id`, `PATCH /tickets/:id`, `DELETE /tickets/:id`
  - Comments: `POST /tickets/:id/comments`, `GET /tickets/:id/comments`
- **Total test cases written:** 32 (64 assertions)
- **Test cases passed:** 32 (64/64 assertions passed)
- **Test cases failed:** 0
- **Bugs identified:** 0 blocking bugs; 2 minor observations documented above (register/login payload shape difference; login rate limiter counting `400` validation errors).
- **Challenges faced:** Initial test scripts expected `data.token` on login and a `data.user` wrapper on register; verified actual controller/service payloads and updated assertions accordingly.
- **Pending tasks:** Push branch `samarth` to GitHub (`origin`).

