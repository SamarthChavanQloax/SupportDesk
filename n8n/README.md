# SupportDesk — n8n Workflow Automation (Day 25)

Local self-hosted **n8n Community Edition (`v3.7.4`)** setup, sanitized workflow exports, test evidence, and troubleshooting guide for **Week 5 / Day 25**.

---

## 1. Local Setup (Docker Desktop / CLI)

- **Image:** `n8nio/n8n:latest` (n8n Community Edition `3.7.4`)
- **Container Name:** `supportdesk-n8n`
- **Port:** `127.0.0.1:5678:5678` (`http://localhost:5678`)
- **Persistent Volume:** `n8n_data` mounted at `/home/node/.n8n` (retains workflows, execution history, and encrypted credentials across container restarts)
- **Environment Variables:**
  - `N8N_SECURE_COOKIE=false`
  - `WEBHOOK_URL=http://localhost:5678/`

### Equivalent CLI Setup Commands
```powershell
docker volume create n8n_data
docker run -d --name supportdesk-n8n -p 127.0.0.1:5678:5678 -v n8n_data:/home/node/.n8n -e N8N_SECURE_COOKIE=false -e WEBHOOK_URL=http://localhost:5678/ n8nio/n8n:latest
```

---

## 2. Exported Sanitized Workflows (`n8n/workflows/`)

All exported `.json` files contain **zero** plaintext passwords, JWTs, or webhook secrets (credentials are stored in n8n's encrypted credential store inside `n8n_data`).

| Workflow File | Purpose | Nodes |
| :--- | :--- | :--- |
| [`Day25 - Basic Priority Branching.json`](workflows/Day25%20-%20Basic%20Priority%20Branching.json) | Manual trigger + `Edit Fields` expression transform + `If` priority routing (`P1` -> `Urgent Output`, `P3` -> `Standard Output`) | `When clicking ‘Execute workflow’`, `Edit Fields`, `If`, `Urgent Output`, `Standard Output` |
| [`Day25 - SupportDesk Webhook & API Integration.json`](workflows/Day25%20-%20SupportDesk%20Webhook%20%26%20API%20Integration.json) | `POST` webhook + payload validation (`400`) + authenticated `GET http://host.docker.internal:3000/api/tickets?limit=1` + `200` / `502` responses | `Webhook`, `Validate Payload`, `Respond 400 Invalid`, `SupportDesk API Check`, `Respond 200 OK`, `Respond 502 API Failed` |
| [`Day25 - Mock Alert Receiver.json`](workflows/Day25%20-%20Mock%20Alert%20Receiver.json) | Local free mock notification endpoint (`POST /webhook/mock-alert`) | `Webhook` |
| [`Day25 - SupportDesk Ticket Notification.json`](workflows/Day25%20-%20SupportDesk%20Ticket%20Notification.json) | Authenticated `ticket-created` webhook + payload validation + `P1/P2` vs `P3/P4` routing + urgent/standard alert delivery + error handling | `Webhook`, `Validate Ticket`, `Respond 400 Invalid`, `Route Priority`, `Send Urgent Alert`, `Send Standard Alert`, `Respond 200 Alert Sent`, `Respond 502 Downstream Failed` |

### Workflow Screenshots
- **Basic Priority Branching:** ![Basic Priority Branching](screenshots/basic-priority-branching.png)
- **SupportDesk Webhook & API Integration:** ![Webhook & API Integration](screenshots/webhook-api-integration.png)
- **SupportDesk Ticket Notification:** ![Ticket Notification](screenshots/ticket-notification.png)

---

## 3. Live vs. Simulated Integration Boundaries

- **Live SupportDesk API Integration:** `Day25 - SupportDesk Webhook & API Integration` makes a live authenticated HTTP `GET` request to `http://host.docker.internal:3000/api/tickets?limit=1` using an n8n `Header Auth` credential (`Authorization: Bearer <token>`).
- **Simulated Ticket-Created Event:** The SupportDesk Express backend does not currently emit outbound webhooks when a ticket is created. Therefore, `POST /webhook/ticket-created` is triggered using simulated synthetic JSON payloads protected by `Header Auth` (`x-webhook-secret` stored in n8n Credential Storage).
- **Local Mock Notification Channel:** Notifications are posted to the local free mock endpoint `http://localhost:5678/webhook/mock-alert` (`Day25 - Mock Alert Receiver`) instead of paid third-party SaaS channels.

---

## 4. Test Scenarios & Verified Evidence

### Task 2 — Basic Priority Branching
- `priority = "P1"` -> True branch executed (`Urgent Output`, `alertLevel: "URGENT"`).
- `priority = "P3"` -> False branch executed (`Standard Output`, `alertLevel: "STANDARD"`).

### Task 3 — Webhook & SupportDesk API Integration (`POST http://localhost:5678/webhook/supportdesk-ticket-event`)
- **Valid payload (`TCK-2026-0201`, `P1`):** `200 OK` -> `{"status":"ok","message":"Ticket validated and SupportDesk API reachable","ticketId":"TCK-2026-0201","priority":"P1"}`
- **Invalid payload:** `400 Bad Request` -> `{"status":"error","message":"Invalid payload: ticketId, title, and priority (P1-P4) are required."}`

### Task 4 & 5 — Ticket Notification (`POST http://localhost:5678/webhook/ticket-created`, with `x-webhook-secret` header)

| # | Scenario | Payload Summary | Result |
| :--- | :--- | :--- | :--- |
| 1 | **P1 Urgent** | `TCK-2026-0301`, `P1` | `200 OK` -> `{"status":"ok","ticketId":"TCK-2026-0301","priority":"P1","routedTo":"urgent-alerts"}` |
| 2 | **P2 Urgent** | `TCK-2026-0302`, `P2` | `200 OK` -> `{"status":"ok","ticketId":"TCK-2026-0302","priority":"P2","routedTo":"urgent-alerts"}` |
| 3 | **P3 Standard** | `TCK-2026-0303`, `P3` | `200 OK` -> `{"status":"ok","ticketId":"TCK-2026-0303","priority":"P3","routedTo":"standard-alerts"}` |
| 4 | **Invalid Payload** | `ticketId: ""`, `title: ""`, `priority: "P9"` | `400 Bad Request` (`Respond 400 Invalid`) |
| 5 | **Downstream Failure** | `TCK-2026-0305`, `P1` (with `Mock Alert Receiver` unpublished) | `502 Bad Gateway` -> `{"status":"error","message":"Downstream notification endpoint failed","ticketId":"TCK-2026-0305"}` |

---

## 5. Troubleshooting

- **Test URL vs. Production URL:** `/webhook-test/<path>` only listens while `Execute workflow` / `Listen for test event` is active in the editor. `/webhook/<path>` is always active once the workflow is **Published**.
- **If expressions evaluate literally (`{{ $json.body.priority }}`):** Ensure the input field is switched to **Expression** mode (`fx` highlighted), not **Fixed** mode.
- **Calling local SupportDesk API from Dockerized n8n:** Use `http://host.docker.internal:3000/api/...` instead of `localhost:3000` inside the n8n container.
- **Cookie warning on `http://localhost:5678`:** Set `N8N_SECURE_COOKIE=false` when running local HTTP-only Docker development.

---

## 6. Technical Review Questions

1. **What is workflow automation and n8n?** Workflow automation connects apps and APIs to run repeatable multi-step processes without manual work. n8n is a source-available, node-based workflow automation tool you can self-host locally in Docker.
2. **Trigger vs. Action:** A **trigger** starts a workflow in response to an event (e.g., Manual Trigger, Webhook), whereas an **action** performs work after the trigger (e.g., Edit Fields, HTTP Request, Respond to Webhook).
3. **Webhooks and HTTP Request nodes:** A **Webhook** node exposes an HTTP endpoint to *receive* incoming events into n8n; an **HTTP Request** node makes outbound HTTP calls (`GET`/`POST`/etc.) to external or internal APIs.
4. **Expressions and IF nodes:** **Expressions** (`{{ $json.body.title }}`) dynamically read and transform JSON fields; **IF** nodes evaluate boolean/string/regex conditions to route items down `true` or `false` branches.
5. **Saving vs. Publishing:** **Saving** stores draft edits in the editor without exposing production webhooks; **Publishing** activates a specific saved version so its production `/webhook/...` URLs listen continuously.
6. **Troubleshooting failed executions & protecting credentials:** Inspect the **Executions** tab to view node-by-node inputs/outputs/errors, enable **On Error → Continue (using error output)** to handle downstream failures gracefully, and store tokens/secrets in n8n's encrypted **Credentials** store or environment variables (never in workflow JSON).
7. **Automating SupportDesk operations:** n8n can route urgent P1/P2 tickets to on-call alerts, enrich tickets via API lookups, trigger SLA escalation reminders, and sync ticket updates with external tools.
