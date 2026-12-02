// Bug report form (report.html) on Cloudflare Pages. Emailed through Resend, never stored.
const AREAS = ['extension', 'website'];
const hits = new Map(); // per visitor, in memory only, to stop spam

const json = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });

export async function onRequestPost({ request, env }) {
  const raw = await request.text();
  if (raw.length > 10000) return json(413, {});
  let b = {};
  try { b = JSON.parse(raw || '{}'); } catch {}
  if (b.website) return json(200, { ok: true }); // hidden field only bots fill in

  const who = request.headers.get('cf-connecting-ip') || 'x';
  const now = Date.now();
  const recent = (hits.get(who) || []).filter(t => now - t < 3600000);
  if (recent.length >= 5) return json(429, { error: "That's a lot of bugs for one hour. Try again later." });

  const area = String(b.area || '');
  const message = String(b.message || '').trim();
  const contact = String(b.contact || '').trim();
  if (!AREAS.includes(area)) return json(400, { error: 'Pick what broke.' });
  if (message.length < 10) return json(400, { error: 'Tell us a bit more. A sentence or two is plenty.' });
  if (message.length > 2000 || contact.length > 120) return json(400, { error: 'That is a bit long. Shorten it and try again.' });

  if (!env.RESEND_API_KEY) return json(500, { error: "Couldn't send it. Try again in a moment." });
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.REPORT_FROM || 'ChitChatBot <reports@chitchatbot.stream>',
      to: [env.REPORT_TO || 'hello@chitchatbot.stream'],
      ...(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) ? { reply_to: contact } : {}),
      subject: `Bug report: ${area}`,
      text: `Where: ${area}\nContact: ${contact || '(none)'}\n\n${message}`
    })
  }).catch(() => null);
  if (!r || !r.ok) return json(500, { error: "Couldn't send it. Try again in a moment." });

  recent.push(now);
  hits.set(who, recent);
  if (hits.size > 2000) hits.clear();
  return json(200, { ok: true });
}
