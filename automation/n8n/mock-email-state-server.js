const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 4003;
const STATE_PATH = path.join(__dirname, 'email-ticket-state.json');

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
  if (req.method !== 'POST') {
    res.writeHead(405, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ error: 'Method not allowed' }));
  }

  let raw = '';
  req.on('data', (c) => (raw += c));
  req.on('end', () => {
    try {
      const body = JSON.parse(raw || '{}');
      const messageId = String(body.messageId || '').trim();
      if (!messageId) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'messageId is required' }));
      }

      const state = loadState();
      const entry = state[messageId] || {
        ticketCreated: false,
        ticketId: null,
        ticketReference: null,
        acknowledged: false,
      };

      if (req.url === '/email-state/claim-ticket') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(
          JSON.stringify({
            messageId,
            shouldCreateTicket: !entry.ticketCreated,
            alreadyCreated: Boolean(entry.ticketCreated),
            ticketId: entry.ticketId,
            ticketReference: entry.ticketReference,
            acknowledged: Boolean(entry.acknowledged),
          })
        );
      }

      if (req.url === '/email-state/save-ticket') {
        state[messageId] = {
          ...entry,
          ticketCreated: true,
          ticketId: body.ticketId,
          ticketReference: body.ticketReference,
          createdAt: new Date().toISOString(),
        };
        saveState(state);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ messageId, ...state[messageId] }));
      }

      if (req.url === '/email-state/mark-acked') {
        state[messageId] = {
          ...entry,
          acknowledged: true,
          acknowledgedAt: new Date().toISOString(),
        };
        saveState(state);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ messageId, ...state[messageId] }));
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
  console.log(`Email-to-ticket state server listening on http://0.0.0.0:${PORT}`);
});

