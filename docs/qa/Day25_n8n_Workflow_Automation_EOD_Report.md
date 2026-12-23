# Day 25 — EOD Report

- **Name:** Samarth Chavan
- **Date:** Wednesday, 23 December 2026
- **Week:** 5 — Workflow Automation & Integrations
- **Branch:** `feat/day25-n8n-automation`

---

## Summary

- **Tasks completed:**
  - **Task 1:** Installed and ran self-hosted **n8n Community Edition (`v3.7.4`)** in Docker Desktop (`supportdesk-n8n`, port `5678`) with persistent volume `n8n_data:/home/node/.n8n`. Explored Workflows, Credentials, and Executions.
  - **Task 2:** Built `Day25 - Basic Priority Branching` (`Manual Trigger -> Edit Fields -> If -> Urgent Output / Standard Output`), verified both `P1` (True) and `P3` (False) branches, and exported sanitized JSON.
  - **Task 3:** Built `Day25 - SupportDesk Webhook & API Integration` with `POST` Webhook, payload validation (`400`), live authenticated `GET http://host.docker.internal:3000/api/tickets?limit=1` via n8n `Header Auth` credential, and `200`/`502` responses; compared `/webhook-test/` vs. `/webhook/` and published.
  - **Task 4:** Built `Day25 - SupportDesk Ticket Notification` (authenticated `x-webhook-secret` webhook, `ticketId`/`title`/`priority` validation, `P1/P2` urgent vs. `P3/P4` standard routing) connected to a free local mock endpoint (`Day25 - Mock Alert Receiver` at `/webhook/mock-alert`).
  - **Task 5:** Verified all 5 scenarios (`P1`, `P2`, `P3`, invalid payload, downstream failure), exported 4 sanitized workflow JSONs with zero secrets, and documented setup/testing/review Q&A in [`n8n/README.md`](../../n8n/README.md).

- **Workflows created (`n8n/workflows/`):**
  - `Day25 - Basic Priority Branching.json`
  - `Day25 - SupportDesk Webhook & API Integration.json`
  - `Day25 - Mock Alert Receiver.json`
  - `Day25 - SupportDesk Ticket Notification.json`

- **Test scenarios passed:**
  1. `P1` Urgent (`TCK-2026-0301`) → `200 OK` (`routedTo: "urgent-alerts"`)
  2. `P2` Urgent (`TCK-2026-0302`) → `200 OK` (`routedTo: "urgent-alerts"`)
  3. `P3` Standard (`TCK-2026-0303`) → `200 OK` (`routedTo: "standard-alerts"`)
  4. Invalid Payload (`ticketId: ""`, `priority: "P9"`) → `400 Bad Request`
  5. Downstream Failure (`Mock Alert Receiver` unpublished) → `502 Bad Gateway` (`Downstream notification endpoint failed`)

- **Topics learned:**
  - Workflow automation, triggers vs. actions, expressions (`{{ $json.body.* }}`), `If` conditional routing, Test vs. Production webhook URLs, Save vs. Publish in n8n `3.7.4`, `On Error: Continue (using error output)`, and encrypted Credential Storage.

- **Challenges/blockers:**
  - SupportDesk backend does not yet emit outbound webhooks on ticket creation, so `ticket-created` events were simulated via authenticated `POST` requests (clearly documented in `n8n/README.md`).
  - Fixed `Fixed` vs. `Expression` mode on `If` node conditions and wired `On Error` dual outputs (`Success` / `Error`).

- **Pending tasks:**
  - Push `feat/day25-n8n-automation` and open GitHub PR.

- **GitHub PR link:** Pending push of `feat/day25-n8n-automation`
- **Completion percentage:** 100% (local implementation, testing & docs complete; PR ready to push)

---

## Workflow Screenshots

### 1. Basic Priority Branching (Task 2)
![Day25 - Basic Priority Branching](../../n8n/screenshots/basic-priority-branching.png)

### 2. SupportDesk Webhook & API Integration (Task 3)
![Day25 - SupportDesk Webhook & API Integration](../../n8n/screenshots/webhook-api-integration.png)

### 3. SupportDesk Ticket Notification (Task 4)
![Day25 - SupportDesk Ticket Notification](../../n8n/screenshots/ticket-notification.png)

