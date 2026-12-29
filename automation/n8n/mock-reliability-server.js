const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 4002;
const STATE_PATH = path.join(__dirname, 'sla-escalation-state.json');
const NOTIFY_LOG = path.join(__dirname, 'notifications-log.jsonl');
const ERROR_LOG = path.join(__dirname, 'error-alerts-log.jsonl');

function loadState() {
  try {
    if (fs.existsSync(STATE_PATH)) {
      return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
    }
  } catch {}
  return {};
}

function saveState(state) {
  const tmp = `${STATE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, STATE_PATH);
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url.startsWith('/sla-state/')) {
    const key = decodeURIComponent(req.url.slice('/sla-state/'.length));
    const state = loadState();
    const entry = state[key] || { notified: false, commented: false };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ eventKey: key, ...entry }));
  }

  if (req.method !== 'POST') {
    res.writeHead(405, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ error: 'Method not allowed' }));
  }

  let raw = '';
  req.on('data', (c) => (raw += c));
  req.on('end', () => {
    try {
      const body = JSON.parse(raw || '{}');

      if (req.url === '/notify') {
        const { channel, recipient, message, idempotencyKey } = body;
        if (!channel || !recipient || !message) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: 'channel, recipient, and message are required' }));
        }
        const state = loadState();
        if (idempotencyKey && state[`notify:${idempotencyKey}`]) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ status: 'duplicate_skipped', idempotencyKey }));
        }
        const record = {
          timestamp: new Date().toISOString(),
          channel,
          recipient,
          message,
          idempotencyKey: idempotencyKey || null,
        };
        fs.appendFileSync(NOTIFY_LOG, JSON.stringify(record) + '\n', 'utf8');
        if (idempotencyKey) {
          state[`notify:${idempotencyKey}`] = { deliveredAt: record.timestamp };
          saveState(state);
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ status: 'sent', ...record }));
      }

      if (req.url === '/sla-state/claim-notify') {
        const { eventKey } = body;
        if (!eventKey) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: 'eventKey is required' }));
        }
        const state = loadState();
        const entry = state[eventKey] || { notified: false, commented: false };
        if (entry.notified) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ eventKey, claimed: false, alreadyNotified: true, ...entry }));
        }
        state[eventKey] = { ...entry, notified: true, notifiedAt: new Date().toISOString() };
        saveState(state);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ eventKey, claimed: true, alreadyNotified: false, ...state[eventKey] }));
      }

      if (req.url === '/sla-state/mark-commented') {
        const { eventKey } = body;
        if (!eventKey) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: 'eventKey is required' }));
        }
        const state = loadState();
        const entry = state[eventKey] || { notified: false, commented: false };
        state[eventKey] = { ...entry, commented: true, commentedAt: new Date().toISOString() };
        saveState(state);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ eventKey, ...state[eventKey] }));
      }

      if (req.url === '/error-alert') {
        const record = { timestamp: new Date().toISOString(), ...body };
        fs.appendFileSync(ERROR_LOG, JSON.stringify(record) + '\n', 'utf8');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ status: 'error_alert_logged', ...record }));
      }

      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Unknown endpoint' }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Reliability mock server listening on http://0.0.0.0:${PORT}`);
});

