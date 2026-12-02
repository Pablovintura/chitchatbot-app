// ChitChatBot website: the plain files in /public, plus the bug report form.
// No database, no sign-in, no dependencies.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const PORT = Number(process.env.PORT) || 3000;
const ROOT = path.join(process.cwd(), 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json'
};
// Old bot pages and links go home.
const GONE = /^\/(dashboard|admin|api\/(kick|twitch|admin))(\/|$)/;

function send(res, status, body, type = 'application/json', extra = {}) {
  res.writeHead(status, { 'Content-Type': type, ...extra });
  res.end(body);
}

// ---------- Bug reports (emailed through Resend, never stored) ----------
const AREAS = ['extension', 'website'];
const hits = new Map(); // per visitor, in memory only, to stop spam

async function report(req, res) {
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 10000) return send(res, 413, '{}'); }
  let b = {};
  try { b = JSON.parse(raw || '{}'); } catch {}
  const reply = (status, obj) => send(res, status, JSON.stringify(obj));
  if (b.website) return reply(200, { ok: true }); // hidden field only bots fill in

  const who = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'x').split(',')[0].trim();
  const now = Date.now();
  const recent = (hits.get(who) || []).filter(t => now - t < 3600000);
  if (recent.length >= 5) return reply(429, { error: "That's a lot of bugs for one hour. Try again later." });

  const area = String(b.area || '');
  const message = String(b.message || '').trim();
  const contact = String(b.contact || '').trim();
  if (!AREAS.includes(area)) return reply(400, { error: 'Pick what broke.' });
  if (message.length < 10) return reply(400, { error: 'Tell us a bit more. A sentence or two is plenty.' });
  if (message.length > 2000 || contact.length > 120) return reply(400, { error: 'That is a bit long. Shorten it and try again.' });

  const key = process.env.RESEND_API_KEY;
  if (!key) return reply(500, { error: "Couldn't send it. Try again in a moment." });
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.REPORT_FROM || 'ChitChatBot <reports@chitchatbot.stream>',
      to: [process.env.REPORT_TO || 'hello@chitchatbot.stream'],
      ...(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) ? { reply_to: contact } : {}),
      subject: `Bug report: ${area}`,
      text: `Where: ${area}\nContact: ${contact || '(none)'}\n\n${message}`
    }),
    signal: AbortSignal.timeout(10000)
  }).catch(() => null);
  if (!r || !r.ok) return reply(500, { error: "Couldn't send it. Try again in a moment." });

  recent.push(now);
  hits.set(who, recent);
  if (hits.size > 2000) hits.clear();
  return reply(200, { ok: true });
}

// ---------- Files ----------
async function file(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return send(res, 400, 'Bad request', 'text/plain'); }
  if (rel === '/' || rel === '') rel = '/index.html';
  const full = path.join(ROOT, path.normalize(rel));
  if (!full.startsWith(ROOT + path.sep)) return send(res, 404, 'Not found', 'text/plain');
  try {
    const data = await readFile(full);
    const ext = path.extname(full).toLowerCase();
    const cache = ext === '.html' ? 'no-cache' : 'public, max-age=86400';
    send(res, 200, req.method === 'HEAD' ? '' : data, TYPES[ext] || 'application/octet-stream', { 'Cache-Control': cache });
  } catch {
    send(res, 302, '', 'text/plain', { Location: '/' });
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://x');
    if (pathname === '/api/report' && req.method === 'POST') return await report(req, res);
    if (GONE.test(pathname) || pathname.startsWith('/api/')) return send(res, 302, '', 'text/plain', { Location: '/', 'X-Robots-Tag': 'noindex' });
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, '', 'text/plain');
    return await file(req, res, pathname);
  } catch {
    if (!res.headersSent) send(res, 500, 'Something broke', 'text/plain');
  }
});
server.listen(PORT, () => console.log(`ChitChatBot site on port ${PORT}`));
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => server.close(() => process.exit(0)));
