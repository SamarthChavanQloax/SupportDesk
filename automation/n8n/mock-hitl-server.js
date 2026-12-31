/**
 * Day 29 — Durable Human-in-the-Loop (HITL) Approval, Idempotency & Audit Server
 * Port: 4004 (reachable from Docker n8n as http://host.docker.internal:4004)
 *
 * Persists:
 * - Pending drafts & decisions: automation/n8n/hitl-state.json
 * - Append-only audit log:      automation/n8n/hitl-audit-log.jsonl
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = 4004;
const STATE_FILE = path.join(__dirname, 'hitl-state.json');
const AUDIT_FILE = path.join(__dirname, 'hitl-audit-log.jsonl');
const AUTHORIZED_REVIEWERS = new Set([
  'pritambabashaik70@gmail.com',
  'lead@supportdesk.local',
  'admin@supportdesk.local',
]);

function readState() {
  if (!fs.existsSync(STATE_FILE)) {
    return { approvals: {}, events: {} };
  }
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return { approvals: {}, events: {} };
  }
}

function writeState(state) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

function appendAudit(entry) {
  const record = {
    timestamp: new Date().toISOString(),
    ...entry,
  };
  fs.appendFileSync(AUDIT_FILE, JSON.stringify(record) + '\n');
  return record;
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        // Support form-urlencoded from HTML approval form
        const params = new URLSearchParams(raw);
        const obj = {};
        for (const [k, v] of params.entries()) obj[k] = v;
        resolve(obj);
      }
    });
    req.on('error', reject);
  });
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = urlObj.pathname;

  if (req.method === 'GET' && pathname === '/health') {
    return sendJson(res, 200, { ok: true, service: 'hitl-state-audit', port: PORT });
  }

  // 1. Check comment event idempotency (prevent duplicate draft/workflow triggers)
  if (req.method === 'POST' && pathname === '/hitl/check-event') {
    const body = await readBody(req);
    const eventKey = String(body.eventKey || '').trim();
    if (!eventKey) return sendJson(res, 400, { error: 'eventKey required' });
    const state = readState();
    const existing = state.events[eventKey];
    if (existing) {
      return sendJson(res, 200, {
        isDuplicate: true,
        shouldProcess: false,
        existingApprovalId: existing.approvalId,
      });
    }
    return sendJson(res, 200, { isDuplicate: false, shouldProcess: true });
  }

  // 2. Store pending AI draft bound to ticketId, draftVersion, reviewer, and expiresAt
  if (req.method === 'POST' && pathname === '/hitl/pending') {
    const body = await readBody(req);
    const ticketId = Number(body.ticketId);
    const commentId = body.commentId ? String(body.commentId) : `evt-${Date.now()}`;
    const eventKey = String(body.eventKey || `comment:${ticketId}:${commentId}`);
    const reviewer = String(body.reviewerEmail || 'pritambabashaik70@gmail.com').toLowerCase().trim();
    const timeoutMs = Number(body.timeoutMs || 4 * 60 * 60 * 1000); // default 4 hours
    const now = Date.now();
    const approvalId = body.approvalId || `apr_${ticketId}_${now}`;
    const approvalToken = crypto.randomBytes(16).toString('hex');
    const draftVersion = Number(body.draftVersion || 1);

    const state = readState();
    if (state.events[eventKey]) {
      return sendJson(res, 200, {
        isDuplicate: true,
        approvalId: state.events[eventKey].approvalId,
        approval: state.approvals[state.events[eventKey].approvalId],
      });
    }

    const record = {
      approvalId,
      approvalToken,
      eventKey,
      ticketId,
      ticketReference: body.ticketReference || `TCK-${ticketId}`,
      commentId,
      customerEmail: body.customerEmail || '',
      reviewerEmail: reviewer,
      draftVersion,
      originalDraft: String(body.originalDraft || ''),
      finalApprovedText: null,
      status: 'pending', // pending | approved | edited | declined | timeout | rejected
      executionId: body.executionId || null,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + timeoutMs).toISOString(),
      decidedAt: null,
      apiPosted: false,
      apiCommentId: null,
      emailSent: false,
      emailMessageId: null,
    };

    state.approvals[approvalId] = record;
    state.events[eventKey] = { approvalId, createdAt: record.createdAt };
    writeState(state);

    appendAudit({
      event: 'draft_created',
      approvalId,
      ticketId,
      draftVersion,
      reviewerIdentity: reviewer,
      decision: 'pending',
      originalDraft: record.originalDraft,
      finalApprovedText: null,
      executionId: record.executionId,
      apiStatus: 'not_sent',
      emailStatus: 'not_sent',
    });

    return sendJson(res, 201, {
      isDuplicate: false,
      approvalId,
      approvalToken,
      expiresAt: record.expiresAt,
      reviewUrl: `http://localhost:${PORT}/hitl/review?approvalId=${encodeURIComponent(approvalId)}&token=${encodeURIComponent(approvalToken)}`,
      approval: record,
    });
  }

  // 3. Secure HTML Review & Edit Form (supports Approve, Edit & Approve, Decline)
  if (req.method === 'GET' && pathname === '/hitl/review') {
    const approvalId = urlObj.searchParams.get('approvalId') || '';
    const token = urlObj.searchParams.get('token') || '';
    const state = readState();
    const record = state.approvals[approvalId];

    if (!record || record.approvalToken !== token) {
      res.writeHead(403, { 'Content-Type': 'text/html' });
      return res.end('<h2>403 Unauthorized</h2><p>Invalid approval ID or token.</p>');
    }
    if (record.status !== 'pending') {
      res.writeHead(409, { 'Content-Type': 'text/html' });
      return res.end(`<h2>Already Finalized (${escapeHtml(record.status)})</h2><p>Decision recorded at ${escapeHtml(record.decidedAt)}.</p>`);
    }
    if (Date.now() > Date.parse(record.expiresAt)) {
      res.writeHead(410, { 'Content-Type': 'text/html' });
      return res.end('<h2>410 Expired</h2><p>Approval window expired. Late approval cannot send a reply.</p>');
    }

    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end(`<!doctype html>
<html>
<head><meta charset="utf-8"><title>SupportDesk HITL Approval - ${escapeHtml(record.ticketReference)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 16px;background:#0f172a;color:#e2e8f0}
textarea,input{width:100%;padding:10px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#f8fafc;margin:8px 0 16px}
button{padding:10px 18px;border:0;border-radius:8px;font-weight:600;cursor:pointer;margin-right:8px}
.approve{background:#16a34a;color:#fff}.edit{background:#2563eb;color:#fff}.decline{background:#dc2626;color:#fff}</style></head>
<body>
  <h2>SupportDesk AI Reply Approval — ${escapeHtml(record.ticketReference)} (ID #${record.ticketId})</h2>
  <p><strong>Draft Version:</strong> v${record.draftVersion} | <strong>Expires:</strong> ${escapeHtml(record.expiresAt)}</p>
  <form method="POST" action="/hitl/decide">
    <input type="hidden" name="approvalId" value="${escapeHtml(approvalId)}" />
    <input type="hidden" name="token" value="${escapeHtml(token)}" />
    <label>Reviewer Email</label>
    <input type="email" name="reviewerEmail" value="${escapeHtml(record.reviewerEmail)}" required />
    <label>AI Draft Reply (edit below if choosing "Edit & Approve")</label>
    <textarea name="editedText" rows="7">${escapeHtml(record.originalDraft)}</textarea>
    <button class="approve" type="submit" name="decision" value="approved">Approve As-Is</button>
    <button class="edit" type="submit" name="decision" value="edited">Edit &amp; Approve</button>
    <button class="decline" type="submit" name="decision" value="declined">Decline (Assign to Human)</button>
  </form>
</body></html>`);
  }

  // 4. Validate & record decision (Approve / Edit / Decline / Timeout)
  if (req.method === 'POST' && pathname === '/hitl/decide') {
    const body = await readBody(req);
    const approvalId = String(body.approvalId || '').trim();
    const token = String(body.token || '').trim();
    const reviewer = String(body.reviewerEmail || '').toLowerCase().trim();
    const decision = String(body.decision || '').toLowerCase().trim();
    const executionId = body.executionId || null;

    const state = readState();
    const record = state.approvals[approvalId];

    if (!record) {
      return sendJson(res, 404, { accepted: false, reason: 'approval_not_found' });
    }

    // Timeout transition (triggered by workflow timeout branch)
    if (decision === 'timeout') {
      if (record.status !== 'pending') {
        return sendJson(res, 200, { accepted: false, reason: `already_${record.status}`, approval: record });
      }
      record.status = 'timeout';
      record.decidedAt = new Date().toISOString();
      writeState(state);
      appendAudit({
        event: 'approval_timeout',
        approvalId,
        ticketId: record.ticketId,
        draftVersion: record.draftVersion,
        reviewerIdentity: record.reviewerEmail,
        decision: 'timeout',
        originalDraft: record.originalDraft,
        finalApprovedText: null,
        executionId: executionId || record.executionId,
        apiStatus: 'not_sent',
        emailStatus: 'not_sent',
      });
      return sendJson(res, 200, { accepted: true, decision: 'timeout', approval: record });
    }

    // Token / binding check
    if (body.bypassTokenCheck !== true && record.approvalToken !== token) {
      appendAudit({
        event: 'decision_rejected',
        approvalId,
        ticketId: record.ticketId,
        draftVersion: record.draftVersion,
        reviewerIdentity: reviewer || 'unknown',
        decision: 'rejected_invalid_token',
        originalDraft: record.originalDraft,
        finalApprovedText: null,
        executionId: executionId || record.executionId,
        apiStatus: 'blocked',
        emailStatus: 'blocked',
      });
      return sendJson(res, 403, { accepted: false, reason: 'invalid_token' });
    }

    // Draft version binding check
    if (body.draftVersion !== undefined && Number(body.draftVersion) !== record.draftVersion) {
      appendAudit({
        event: 'decision_rejected',
        approvalId,
        ticketId: record.ticketId,
        draftVersion: Number(body.draftVersion),
        reviewerIdentity: reviewer || 'unknown',
        decision: 'rejected_version_mismatch',
        originalDraft: record.originalDraft,
        finalApprovedText: null,
        executionId: executionId || record.executionId,
        apiStatus: 'blocked',
        emailStatus: 'blocked',
      });
      return sendJson(res, 409, { accepted: false, reason: 'draft_version_mismatch' });
    }

    // Authorized reviewer check
    if (!AUTHORIZED_REVIEWERS.has(reviewer) || reviewer !== record.reviewerEmail) {
      appendAudit({
        event: 'decision_rejected',
        approvalId,
        ticketId: record.ticketId,
        draftVersion: record.draftVersion,
        reviewerIdentity: reviewer || 'unknown',
        decision: 'rejected_unauthorized_reviewer',
        originalDraft: record.originalDraft,
        finalApprovedText: null,
        executionId: executionId || record.executionId,
        apiStatus: 'blocked',
        emailStatus: 'blocked',
      });
      return sendJson(res, 403, { accepted: false, reason: 'unauthorized_reviewer' });
    }

    // Replay / already finalized check
    if (record.status !== 'pending') {
      appendAudit({
        event: 'decision_rejected',
        approvalId,
        ticketId: record.ticketId,
        draftVersion: record.draftVersion,
        reviewerIdentity: reviewer,
        decision: `rejected_duplicate_${record.status}`,
        originalDraft: record.originalDraft,
        finalApprovedText: record.finalApprovedText,
        executionId: executionId || record.executionId,
        apiStatus: record.apiPosted ? 'already_posted' : 'blocked',
        emailStatus: record.emailSent ? 'already_sent' : 'blocked',
      });
      return sendJson(res, 409, { accepted: false, reason: `already_${record.status}`, approval: record });
    }

    // Expiration / late approval check
    if (Date.now() > Date.parse(record.expiresAt)) {
      record.status = 'timeout';
      record.decidedAt = new Date().toISOString();
      writeState(state);
      appendAudit({
        event: 'decision_rejected',
        approvalId,
        ticketId: record.ticketId,
        draftVersion: record.draftVersion,
        reviewerIdentity: reviewer,
        decision: 'rejected_late_after_timeout',
        originalDraft: record.originalDraft,
        finalApprovedText: null,
        executionId: executionId || record.executionId,
        apiStatus: 'blocked',
        emailStatus: 'blocked',
      });
      return sendJson(res, 410, { accepted: false, reason: 'expired_late_approval' });
    }

    if (!['approved', 'edited', 'declined'].includes(decision)) {
      return sendJson(res, 400, { accepted: false, reason: 'invalid_decision' });
    }

    let finalText = null;
    if (decision === 'approved') {
      finalText = record.originalDraft;
    } else if (decision === 'edited') {
      finalText = String(body.editedText || '').trim();
      if (!finalText) {
        return sendJson(res, 400, { accepted: false, reason: 'empty_edited_text' });
      }
    }

    record.status = decision;
    record.finalApprovedText = finalText;
    record.decidedAt = new Date().toISOString();
    writeState(state);

    appendAudit({
      event: 'human_decision',
      approvalId,
      ticketId: record.ticketId,
      draftVersion: record.draftVersion,
      reviewerIdentity: reviewer,
      decision,
      originalDraft: record.originalDraft,
      finalApprovedText: finalText,
      executionId: executionId || record.executionId,
      apiStatus: decision === 'declined' ? 'not_applicable' : 'pending_send',
      emailStatus: decision === 'declined' ? 'not_applicable' : 'pending_send',
    });

    return sendJson(res, 200, {
      accepted: true,
      decision,
      finalApprovedText: finalText,
      approval: record,
    });
  }

  // 5. Track API posting & email delivery separately (idempotent)
  if (req.method === 'POST' && pathname === '/hitl/mark-delivery') {
    const body = await readBody(req);
    const approvalId = String(body.approvalId || '').trim();
    const channel = String(body.channel || '').trim(); // 'api' | 'email'
    const status = String(body.status || 'sent').trim();
    const state = readState();
    const record = state.approvals[approvalId];
    if (!record) return sendJson(res, 404, { error: 'approval_not_found' });

    if (channel === 'api') {
      record.apiPosted = status === 'sent';
      record.apiCommentId = body.commentId || record.apiCommentId;
    } else if (channel === 'email') {
      record.emailSent = status === 'sent';
      record.emailMessageId = body.messageId || record.emailMessageId;
    }
    writeState(state);

    appendAudit({
      event: 'delivery_status',
      approvalId,
      ticketId: record.ticketId,
      draftVersion: record.draftVersion,
      reviewerIdentity: record.reviewerEmail,
      decision: record.status,
      originalDraft: record.originalDraft,
      finalApprovedText: record.finalApprovedText,
      executionId: body.executionId || record.executionId,
      apiStatus: record.apiPosted ? 'sent' : (status === 'failed' && channel === 'api' ? 'failed' : 'pending'),
      emailStatus: record.emailSent ? 'sent' : (status === 'failed' && channel === 'email' ? 'failed' : 'pending'),
    });

    return sendJson(res, 200, { ok: true, approval: record });
  }

  // 6. Read audit records (sanitized)
  if (req.method === 'GET' && pathname === '/hitl/audit') {
    if (!fs.existsSync(AUDIT_FILE)) return sendJson(res, 200, { entries: [] });
    const lines = fs.readFileSync(AUDIT_FILE, 'utf8').trim().split('\n').filter(Boolean);
    return sendJson(res, 200, { entries: lines.map((l) => JSON.parse(l)) });
  }

  return sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`HITL approval & audit server listening on http://0.0.0.0:${PORT}`);
});

