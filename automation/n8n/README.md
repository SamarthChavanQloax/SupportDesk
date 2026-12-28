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
