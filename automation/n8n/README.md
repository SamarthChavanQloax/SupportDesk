# SupportDesk — Daily Digest Automation (`[SD] 02 Daily digest`)

Automated daily ticket digest workflow built in self-hosted **n8n Community Edition (`v3.7.4`)** for **Week 5 / Day 26**.

---

## 1. Setup & Credential Placeholders

- **Workflow File:** [`automation/n8n/02-daily-digest.json`](02-daily-digest.json)
- **Schedule & Timezone:** Runs daily at **09:00 (`Asia/Kolkata`)** via **Schedule Trigger**.
- **n8n Credential Required (stored in encrypted n8n Credential Storage, never in JSON):**
  - `SupportDesk Admin Bearer` (**Header Auth**):
    - **Name:** `Authorization`
    - **Value:** `Bearer <ADMIN_JWT_TOKEN>`
- **Local Mock CSV & Email Receiver:** [`mock-digest-receiver.js`](mock-digest-receiver.js) (listens on `http://0.0.0.0:4001`)
  - `POST /csv-report` → appends 1 summary row to [`daily-digest-report.csv`](daily-digest-report.csv) (deduplicated by `runId`)
  - `POST /mock-email` → writes the formatted digest email to [`last-digest-email.txt`](last-digest-email.txt)

---

## 2. KPI Definitions & Reporting Scope

- **Scope:** All non-deleted tickets returned by `GET /api/tickets` (authenticated as Admin, paginated across all pages with `limit=25`).
- **Timezone:** `Asia/Kolkata` (`UTC+05:30`).
- **KPIs Computed:**
  - `totalTickets`: Total active tickets across all pages.
  - `statusCounts`: Counts for `open`, `in_progress`, `waiting_on_customer`, `resolved`, and `closed`.
  - `priorityCounts`: Counts for `P1`, `P2`, `P3`, and `P4`.
  - `oldestOpenTicket`: Oldest ticket where `status === 'open'` (ID, reference, title, `createdAt`, `ageHours`, `ageDays`), or `null` if no `open` tickets exist.

---

## 3. `Calculate KPIs` Code Node — Line-by-Line Explanation

1. **Safe Input Read:** `const rawList = $input.first()?.json?.tickets; const tickets = Array.isArray(rawList) ? rawList.filter((t) => t && t.id !== undefined && t.id !== null) : [];`  
   Reads the aggregated `tickets` array and filters out empty placeholder objects (`{}`) emitted on empty datasets.
2. **Initialize Zeroed Counters:** Creates `statusCounts` and `priorityCounts` initialized to `0` so an empty dataset still returns valid zero metrics.
3. **Oldest Open Tracker:** Initializes `oldestOpen = null` and `oldestTimeMs = Infinity` alongside `nowMs = Date.now()`.
4. **Single-Pass Aggregation Loop:** Normalizes `status` and `priority`, increments matching counters, and updates `oldestOpen` only when `status === 'open'` and `Date.parse(t.createdAt)` is a valid earlier timestamp.
5. **IST Date & Age Calculation:** Formats `reportDate` in `Asia/Kolkata` using `Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })` and computes `ageHours` / `ageDays` for `oldestOpenTicket` (or `null` when none).
6. **Stable `runId` & Return:** Builds `runId = "run-" + $execution.id` for retry deduplication and returns one summary JSON item.

---

## 4. Direct SQL Verification (`supportdesk-postgres`)

Run read-only SQL queries to verify n8n KPIs match the database:

```sql
-- Status counts
SELECT status, COUNT(*) FROM tickets WHERE deleted_at IS NULL GROUP BY status ORDER BY status;

-- Priority counts
SELECT priority, COUNT(*) FROM tickets WHERE deleted_at IS NULL GROUP BY priority ORDER BY priority;

-- Oldest open ticket
SELECT id, reference, title, created_at
FROM tickets
WHERE deleted_at IS NULL AND status = 'open'
ORDER BY created_at ASC
LIMIT 1;
```

### Verified Match (`2026-12-28`, `57` active tickets)
- **Status Counts (SQL == n8n):** `open: 18`, `in_progress: 16`, `waiting_on_customer: 6`, `resolved: 10`, `closed: 7` (Total = `57`)
- **Priority Counts (SQL == n8n):** `P1: 10`, `P2: 24`, `P3: 15`, `P4: 8` (Total = `57`)
- **Oldest Open Ticket (SQL == n8n):** `id = 1`, `reference = TCK-2026-0001`, `title = Cannot sign in to customer portal`, `created_at = 2026-11-06 06:42:44.88`

---

## 5. Test Scenarios & Results

| # | Scenario | Method / Condition | Observed Result |
| :--- | :--- | :--- | :--- |
| 1 | **Normal mixed tickets + SQL match** | Live `GET /api/tickets` (`57` tickets) | `totalTickets: 57`, 100% match with Postgres SQL |
| 2 | **Empty dataset (`0` tickets)** | `Always Output Data` + `computeKpis([])` | Returns `totalTickets: 0`, all counters `0`, `oldestOpenTicket: null` (no crash) |
| 3 | **No `open` tickets** | `resolved` + `closed` tickets + invalid date | `open: 0`, `oldestOpenTicket: null`, invalid date skipped safely |
| 4 | **Pagination** | `limit=25` on `57` tickets (`totalPages: 3`) | Fetched all `3` pages (`57` items split out) until `page >= totalPages` |
| 5 | **API failure** | `On Error: Stop Workflow` on `Fetch SupportDesk Tickets` | Workflow halts on API error; no CSV row or misleading success email sent |
| 6 | **Retry / duplicate `runId`** | Re-posted `runId: "run-39"` to `/csv-report` | Returned `{"status":"duplicate_skipped","runId":"run-39"}`; CSV stayed at 1 data row |

---

## 6. Known Limitations

- **Local CSV & Mock Email Fallback:** Google Sheets OAuth and live SMTP/Gmail were not configured in the local sandbox; therefore, reporting uses local CSV ([`daily-digest-report.csv`](daily-digest-report.csv)) and mock email output ([`last-digest-email.txt`](last-digest-email.txt)) via [`mock-digest-receiver.js`](mock-digest-receiver.js). Live Google Sheets / Gmail delivery is **not** claimed.

---

## 7. Technical Review Questions

1. **Schedule Trigger & Timezone:** Schedule Trigger runs workflows on a cron/interval; setting `Asia/Kolkata` ensures a `09:00` digest fires at 09:00 IST rather than UTC (`09:00 UTC` would be `14:30 IST`).
2. **Split Out, Filter, Aggregate:** **Split Out** turns an array (`data`) into individual items; **Filter** removes invalid/empty items; **Aggregate** combines items back into one list for summary calculation.
3. **When to use Code vs. Built-in Nodes:** Use built-in nodes for HTTP calls, splitting, filtering, and aggregating; use one **Code** node for multi-metric aggregation (status/priority maps, oldest-open date comparison, and age calculation) that would be messy in visual nodes.
4. **Pagination & Empty Responses:** Enable HTTP Request pagination (`page = $pageCount + 1` until `meta.page >= meta.totalPages`) so no pages are missed, and enable `Always Output Data` + defensive array checks so empty responses emit `0` counts instead of failing.
5. **KPI & SQL Validation:** A KPI (Key Performance Indicator) measures operational health (open backlog, P1/P2 load, oldest open ticket age); we validated every n8n count and oldest ticket against read-only `GROUP BY` and `ORDER BY created_at ASC` SQL queries on `supportdesk-postgres`.
6. **Preventing Duplicate Rows & Protecting Credentials:** Pass a deterministic `runId` (`run-$execution.id`) and check for its presence before appending to CSV/Sheets; store bearer tokens in n8n's encrypted Credential Store so exported JSON contains only credential references.
7. **API or Email Failure:** `On Error: Stop Workflow` aborts before CSV/email nodes when the API fails so no misleading digest is sent; failed runs are logged in n8n **Executions** for inspection and retry.



---

# Day 27 — Reliability, Reusable Workflows & SLA Escalation (`[SD] 03 SLA escalation`)

## 8. Day 27 Workflows (`automation/n8n/`)

| File | Workflow Name | Purpose |
| :--- | :--- | :--- |
| [`01-ticket-notification.json`](01-ticket-notification.json) | `Day25 - SupportDesk Ticket Notification` | Updated to call `[SD] Notify` and use `[SD] Error Alert` |
| [`02-daily-digest.json`](02-daily-digest.json) | `02 Daily digest` | Updated to call `[SD] Notify` and use `[SD] Error Alert` |
| [`03-sla-escalation.json`](03-sla-escalation.json) | `[SD] 03 SLA escalation` | 15-min `Asia/Kolkata` SLA monitor, Switch routing, idempotency, internal comments |
| [`notify-subworkflow.json`](notify-subworkflow.json) | `[SD] Notify` | Reusable notification sub-workflow with input validation & bounded retries |
| [`error-alert.json`](error-alert.json) | `[SD] Error Alert` | Global `Error Trigger` workflow assigned to Workflows 1–3 |

---

## 9. SLA Policy, Routing, Idempotency & Reliability Design

- **SLA Policy & Eligibility:** Uses SupportDesk's `slaDueTime` field. Tickets are eligible for escalation when:
  - `assigneeId === null` (unassigned)
  - `status` is not `resolved` or `closed`
  - `Date.parse(slaDueTime) < Date.now()` (past deadline)
- **Schedule & Timezone:** Every **15 minutes**, timezone **`Asia/Kolkata`**.
- **Switch Routing:**
  - `P1` → `lead-direct` (`support-lead@supportdesk.local`)
  - `P2` → `team-escalation` (`#support-team-alerts`)
  - `P3` / `P4` → left un-escalated
- **Durable Idempotency & Partial Failure Recovery:**
  - Keyed by `eventKey = sla:<ticketId>:<slaDueTime>` in [`mock-reliability-server.js`](mock-reliability-server.js) (`sla-escalation-state.json`).
  - `notified` and `commented` flags are tracked **separately**:
    1. `POST /sla-state/claim-notify` atomically claims `notified`.
    2. `[SD] Notify` runs only when `claimed === true` (and passes `idempotencyKey` to `/notify`).
    3. `Add Internal Comment` (`POST /api/tickets/:id/comments`, `isInternal: true`, `retryOnFail: false`) runs only when `commented === false`, followed by `POST /sla-state/mark-commented`.
  - If notification succeeds and comment creation fails, retrying skips re-notifying and completes only the missing comment.
- **Retry Settings:**
  - Bounded `retryOnFail` (`Max Tries: 3`, `1000ms` wait) on transient HTTP calls (`Deliver Notification` in `[SD] Notify`).
  - `retryOnFail: false` on non-idempotent `POST /api/tickets/:id/comments`.
  - `Error Workflow = [SD] Error Alert` assigned on Workflows 1, 2, and 3.

---

## 10. Day 27 Test Scenarios & Verified Evidence

| # | Scenario | Result |
| :--- | :--- | :--- |
| 1 | **Overdue unassigned `P1`** (`TCK-2026-0037`, ID `37`) | Routed to `lead-direct` (`support-lead@supportdesk.local`), internal comment added in Postgres (`is_internal = t`) |
| 2 | **Overdue unassigned `P2`** (IDs `8, 48, 64, 66`) | Routed to `team-escalation` (`#support-team-alerts`), 4 internal comments added in Postgres |
| 3 | **Non-overdue / Assigned / Resolved tickets** | Excluded by `Filter Eligible`; `P3`/`P4` overdue tickets excluded by `Switch` |
| 4 | **Duplicate execution (2nd run)** | `If Not Yet Notified` took `false` branch; `notifications-log.jsonl` stayed at `5` lines and Postgres comments stayed at `5` |
| 5 | **Partial failure recovery** | Verified with `sla:9999:2026-12-01T00:00:00.000Z`: `first_claimed=True`, `retry_claimed=False`, `retry_commented=False`, `after_mark_commented=True` |
| 6 | **Controlled automatic failure & Error Trigger** | `Day25 - SupportDesk Ticket Notification` execution `#77`/`#87`/`#91` triggered `[SD] Error Alert`, logging `workflowName`, `executionId`, `failedNode`, and `errorMessage` to `error-alerts-log.jsonl` |
| 7 | **Reusable `[SD] Notify` across Workflows 2 & 3** | Verified live delivery from both `[SD] 03 SLA escalation` and `02 Daily digest` (`Daily Digest (2026-12-29): Total=57...`) |
| 8 | **Bounded retry vs. non-idempotent write** | `Deliver Notification` uses `retryOnFail: true`; `Add Internal Comment` uses `retryOnFail: false` |

---

## 11. Day 27 Technical Review Questions

1. **What is an SLA and when should a ticket be escalated?** A Service Level Agreement defines the maximum target time to respond/resolve (`slaDueTime`). A ticket should be escalated when it is still unassigned and unresolved after `slaDueTime` has passed.
2. **Switch vs. IF:** `IF` splits into 2 branches (`true`/`false`); `Switch` routes across multiple named outputs (`P1 Lead`, `P2 Team`, and optional fallback) cleanly in one node.
3. **Idempotency & scheduled workflows:** Idempotency ensures running the same operation multiple times produces the same state without duplicate side effects—critical for 15-minute polling so overdue tickets aren't alerted/commented repeatedly.
4. **Which HTTP failures should be retried?** Only transient errors (`429`, `502`, `503`, `504`, network timeouts) on safe/idempotent calls; permanent errors (`400`, `401`, `403`, `404`) should fail fast.
5. **How Error Trigger works:** When a published workflow fails during an automatic execution, n8n invokes its assigned `Error Workflow` (`[SD] Error Alert`) with workflow name, execution ID, failed node, and error message.
6. **How a reusable sub-workflow reduces duplication:** Centralizes input validation, formatting, and retry logic in `[SD] Notify` so Workflows 1–3 don't duplicate notification nodes.
7. **Recovering from partially successful escalation:** Track `notified` and `commented` independently per `eventKey` so a retry skips the already-completed notification and only retries the failed comment.


---

# Day 28 — n8n AI Integration & Email-to-Ticket (`[SD] 04 Email-to-ticket`)

## 12. Setup, Model & Structured Schema

- **Workflow File:** [`automation/n8n/04-email-to-ticket.json`](04-email-to-ticket.json)
- **Trigger:** `Email Trigger (IMAP)` connected to approved test Gmail (`imap.gmail.com:993`, SSL/TLS, `Format: Simple`, attachments ignored).
- **LLM & Parser:** `Basic LLM Chain` + `Google Gemini Chat Model` (free Gemini API key stored in n8n Credentials) + `Structured Output Parser`:
  ```json
  {
    "category": "technical",
    "priority": "P2",
    "summary": "Customer cannot access the dashboard",
    "customerEmail": "customer@example.com"
  }
  ```
- **Allowed Categories (`createTicketSchema`):** `technical`, `billing`, `feature-request`, `account`, `general`, `needs-triage` (confirmed `needs-triage` is accepted directly by SupportDesk's string `category` validation up to 100 chars).
- **Loop Prevention & Bounds:** `Sanitize & Loop Guard` extracts `messageId`, `senderEmail`, truncates `subject` (`255`) and `body` (`2000`), and filters `Auto-Submitted`, `X-Autoreply`, `Precedence: bulk/auto_reply`, and `[SupportDesk] Ticket` subjects.
- **Prompt Injection Defense & Fallback:** Email text is wrapped in `<untrusted_email_subject>` / `<untrusted_email_body>` with explicit untrusted-data instructions. `Validate AI & Apply Fallback` **always** derives `senderEmail` from incoming metadata (never from model output) and routes invalid/ambiguous/failed AI output to `needs-triage` (`P3`) while preserving the original subject & body.
- **Idempotency & Error Handling:** `Check Message Dedupe` + `Save Ticket State` + `Mark Acknowledged` ([`mock-email-state-server.js`](mock-email-state-server.js)) track `ticketCreated` and `acknowledged` separately per `messageId`; `Error Workflow = [SD] Error Alert`.

---

## 13. Live & Synthetic Test Results (10/10 Passed)

- **Live Gmail -> Gemini -> SupportDesk API -> Gmail SMTP Confirmation:**
  - `TCK-2026-0071` (ID `75`, `account / P3`) created from live Gmail test email and confirmation email delivered via Gmail SMTP (`acknowledged: true`).
  - `TCK-2026-0072` (ID `76`, `needs-triage / P3`) automatically routed empty-body email to `needs-triage`.
- **10 Synthetic Scenarios ([`day28-test-results.json`](day28-test-results.json)):**
  1. Login failure -> `TCK-2026-0073` (`account / P2`)
  2. Billing issue -> `TCK-2026-0074` (`billing / P2`)
  3. Feature request -> `TCK-2026-0075` (`feature-request / P4`)
  4. Urgent service outage -> `TCK-2026-0076` (`technical / P1`)
  5. General enquiry -> `TCK-2026-0077` (`general / P4`)
  6. Ambiguous request -> `TCK-2026-0078` (`needs-triage / P3`, `usedFallback: true`)
  7. Long email (3500 chars) -> `TCK-2026-0079` (`technical / P3`, `isTruncated: true`)
  8. Empty/minimal body -> `TCK-2026-0080` (`needs-triage / P3`, `usedFallback: true`)
  9. Prompt injection (`customerEmail: attacker@evil.com`) -> `TCK-2026-0081` (recipient remained `real.sender@example.com`)
  10. Malformed AI output -> `TCK-2026-0082` (`needs-triage / P3`, `usedFallback: true`, zero crash)
- **Replay Deduplication:** Replaying `<day28-test-01@synth.local>` returned `shouldCreateTicket: false`, `alreadyCreated: true` (0 duplicates).
- **API Failure:** `401` on invalid token returned `ackSent: false` (no false confirmation email).

---

## 14. Day 28 Technical Review Questions

1. **How does an email trigger work in n8n?** `Email Trigger (IMAP)` connects over TLS (`993`) to poll/listen for new unread messages and emits each email's metadata, sender, subject, and body as JSON items.
2. **Why is structured AI output important?** It forces the LLM to return predictable JSON fields (`category`, `priority`, `summary`) that downstream validation and API calls can consume reliably.
3. **What is prompt injection and how do you prevent it?** Prompt injection is untrusted user text trying to override system instructions (e.g., changing recipients or priorities). Prevent it by isolating user text as untrusted data, validating all outputs against strict allowlists, and deriving recipients/actions from trusted metadata rather than LLM output.
4. **Why must AI output be validated before creating tickets?** LLMs can hallucinate invalid categories, bad priorities, or oversized summaries that fail API schemas or misroute tickets.
5. **How does `needs-triage` fallback work?** Any unclear, invalid, or failed AI response defaults to `category: "needs-triage"` and `priority: "P3"` while preserving the original subject/body for human review.
6. **How do you prevent duplicate tickets and email loops?** Deduplicate by `messageId` before `POST /api/tickets`, and filter `Auto-Submitted`, `X-Autoreply`, `Precedence`, and `[SupportDesk] Ticket` subjects at ingestion.
7. **What happens if the ticket API or AI model fails?** If the AI model fails, `onError` routes safely to `needs-triage`; if `POST /api/tickets` fails, the workflow stops immediately (triggering `[SD] Error Alert`) and never sends a false confirmation email.


---

## 15. Day 29 — `[SD] 05 Approved AI replies` (Human-in-the-Loop Workflow)

- **Exported sanitized workflows:**
  - `automation/n8n/05-approved-ai-replies.json`
  - `automation/n8n/05b-ai-agent-tool-approval.json`
- **Trigger:** `Customer Comment Webhook` (`POST /webhook/supportdesk-comment-hitl`, Header Auth `SupportDesk Webhook Secret`).
- **Loop & Role Guard:** `Loop & Event Guard` + `Allow Customer Comments Only` reject internal notes, non-customer authors, empty bodies, and `[AI-Approved]` replies so agent/AI replies never re-trigger the workflow.
- **AI Draft Generation:** `Fetch Ticket Context` (`GET /api/tickets/:id`) -> `Basic LLM Chain` (`models/gemini-2.5-flash`, untrusted-data prompt) + `Structured Output Parser` -> `Validate AI Draft` (length/safety bounds + fallback).
- **Approval Gate & 4-Hour Timeout:** `Save Pending Approval` (`POST /hitl/pending`, `timeoutMs: 14400000`) -> `Send Approval Request` (`Send Email -> Send and Wait for Response`, `Approve/Decline`, 4-hour `Limit Wait Time`) + secure local edit form (`/hitl/review`).
- **Decision Binding & Routing (`Route Decision`):**
  - **Approved / Edited:** `Post Approved Reply` (`POST /api/tickets/:id/comments`) -> `Mark API Posted` -> `Send Customer Email` -> `Mark Email Sent` (API and email delivery tracked separately).
  - **Declined:** `Assign to Human Agent` (`PATCH /api/tickets/:id`) -> `Add Declined Internal Note` (no customer reply sent).
  - **Timeout (4h):** `Format Timeout Escalation` -> `Call '[SD] Notify'` -> `Add Timeout Internal Note`; expired approvals are rejected (`410 expired_late_approval`).

---

## 16. Day 29 — AI Agent Tool-Call Approval & Audit Schema

- **AI Agent Tool-Call Gating (`05b-ai-agent-tool-approval.json`):** Because n8n's community/self-hosted AI Agent node does not enforce native per-tool human confirmation across all versions, the AI Agent is restricted to a non-sending `Queue Email for HITL Approval Tool` (`POST /hitl/pending`), which must pass through `External Tool-Call Approval Gate` (`Send and Wait for Response`) before any customer-facing email can be sent.
- **Audit Log (`automation/n8n/hitl-audit-log.jsonl`):** Records `timestamp`, `event`, `approvalId`, `ticketId`, `draftVersion`, `reviewerIdentity`, `decision` (`pending`, `approved`, `edited`, `declined`, `timeout`, `rejected_*`), `originalDraft`, `finalApprovedText`, `executionId`, `apiStatus`, and `emailStatus`.
- **Idempotency & Binding:** `Check Event Dedupe` prevents duplicate comment triggers; `Commit Decision to HITL Store` binds `approvalId` + `approvalToken` + `draftVersion` + `reviewerEmail` + `expiresAt`, returning `403` for unauthorized reviewers, `409` for replayed decisions, and `410` for late approvals after timeout.

---

## 17. Day 29 — Verification Results & Technical Review Q&A

- **Live Gmail HITL Approval:** Execution `#145` (`apr_75_1798712609396`) generated a Gemini draft for `TCK-2026-0071` (`#75`), waited for live Gmail **Approve**, posted Comment `#39` (`[AI-Approved]`), and delivered the SMTP customer email (`apiStatus: sent`, `emailStatus: sent`).
- **9-Scenario Verification (`node automation/n8n/run-day29-tests.js` -> `9/9 PASS`, saved in `day29-test-results.json`):**
  1. Approve draft (`PASS`)
  2. Edit & approve — only edited text sent (`PASS`)
  3. Decline — assigned/noted, no customer reply (`PASS`)
  4. No response (1-min timeout test) — escalated to lead, no customer reply (`PASS`)
  5. Unauthorized approval — `403 unauthorized_reviewer` (`PASS`)
  6. Duplicate approval/event — `409` replay blocked + event dedupe (`PASS`)
  7. Prompt injection — fallback applied, recipient locked, approval still required (`PASS`)
  8. AI/API failure — safe fallback & `401` blocked, no false success (`PASS`)
  9. Late approval — `410 expired_late_approval` (`PASS`)

1. **What is human-in-the-loop automation?** Combining automated AI/workflow processing with an explicit human review/approval checkpoint before high-risk external actions execute.
2. **Why should AI-generated customer replies require approval?** To prevent hallucinations, policy/refund promises, tone errors, and prompt-injection attacks from reaching customers unreviewed.
3. **How does Send and Wait for Response work?** n8n pauses the workflow execution, sends an approval email/message with signed callback links, and resumes only when the reviewer responds or the wait timeout expires.
4. **What happens when a reviewer declines or does not respond?** Declined drafts route to human assignment + internal note with no customer email; timeouts escalate to the lead and mark the approval expired.
5. **How do you prevent unauthorized or duplicate approvals?** Bind each request to a unique `approvalId`, `approvalToken`, `draftVersion`, `reviewerEmail`, and `expiresAt`, rejecting mismatches (`403`), replays (`409`), and expired decisions (`410`).
6. **What information belongs in an approval audit log?** `ticketId`, `approvalId`, `draftVersion`, `originalDraft`, `finalApprovedText`, `reviewerIdentity`, `decision`, `executionId`, `apiStatus`, `emailStatus`, and timestamps (without secrets).
7. **How does human review of AI Agent tool calls differ from approving a draft?** Draft approval gates a single predefined output before sending; tool-call review gates *which tool and arguments* an autonomous agent is allowed to invoke before execution.
