const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 4001;
const CSV_PATH = path.join(__dirname, 'daily-digest-report.csv');
const EMAIL_PATH = path.join(__dirname, 'last-digest-email.txt');

const CSV_HEADER =
  'runId,reportDate,generatedAt,totalTickets,open,in_progress,waiting_on_customer,resolved,closed,P1,P2,P3,P4,oldestOpenId,oldestOpenRef,oldestOpenAgeHours\n';

function csvEscape(val) {
  const s = val === null || val === undefined ? '' : String(val);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const server = http.createServer((req, res) => {
  if (req.method !== 'POST') {
    res.writeHead(405, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ error: 'Method not allowed' }));
  }

  let raw = '';
  req.on('data', (chunk) => (raw += chunk));
  req.on('end', () => {
    try {
      const payload = JSON.parse(raw || '{}');

      if (req.url === '/csv-report') {
        if (!fs.existsSync(CSV_PATH)) {
          fs.writeFileSync(CSV_PATH, CSV_HEADER, 'utf8');
        }
        const existing = fs.readFileSync(CSV_PATH, 'utf8');
        const runId = String(payload.runId || '');
        const alreadyExists = existing
          .split(/\r?\n/)
          .some((line) => line.startsWith(`${runId},`));

        if (alreadyExists) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ status: 'duplicate_skipped', runId }));
        }

        const s = payload.statusCounts || {};
        const p = payload.priorityCounts || {};
        const o = payload.oldestOpenTicket || {};
        const row =
          [
            runId,
            payload.reportDate,
            payload.generatedAt,
            payload.totalTickets ?? 0,
            s.open ?? 0,
            s.in_progress ?? 0,
            s.waiting_on_customer ?? 0,
            s.resolved ?? 0,
            s.closed ?? 0,
            p.P1 ?? 0,
            p.P2 ?? 0,
            p.P3 ?? 0,
            p.P4 ?? 0,
            o.id ?? '',
            o.reference ?? '',
            o.ageHours ?? '',
          ]
            .map(csvEscape)
            .join(',') + '\n';

        fs.appendFileSync(CSV_PATH, row, 'utf8');
        res.writeHead(201, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ status: 'appended', runId, file: CSV_PATH }));
      }

      if (req.url === '/mock-email') {
        const record = [
          `To: ${payload.to || 'qa-lead@supportdesk.local'}`,
          `Subject: ${payload.subject || 'SupportDesk Daily Digest'}`,
          `Timestamp: ${new Date().toISOString()}`,
          '---',
          payload.body || '',
          '',
        ].join('\n');
        fs.writeFileSync(EMAIL_PATH, record, 'utf8');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ status: 'mock_email_saved', file: EMAIL_PATH }));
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
  console.log(`Mock digest receiver listening on http://0.0.0.0:${PORT}`);
});

