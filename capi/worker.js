/* twopalms — Meta Conversions API relay (Cloudflare Worker).

   Cal.com webhook (BOOKING_CREATED) → this Worker → Meta CAPI (Schedule + Lead).

   Why: the browser pixel misses bookings when an ad blocker or the browser kills it,
   and it never sees the booker's email. Cal.com knows both. This Worker sends the
   same two events server-side, with:
   - event_id = the pixel's eventID, handed to Cal.com by /assets/tp-pixel.js as
     metadata[tp_lead] / metadata[tp_schedule] → Meta deduplicates browser + server.
   - Advanced Matching: email, phone, first/last name (SHA-256), external_id, fbp, fbc,
     user agent.

   Guard rails
   - Only bookings made through the site embed (metadata[tp_lead] present) are sent.
     A booking from a direct Cal link has no browser event to dedupe against, and
     sending it could double count.
   - Consent: metadata[tp_consent] must be 'na' (outside Europe) or 'granted'.
   - Every request must carry a valid X-Cal-Signature-256 (HMAC of the raw body).

   Secrets (never in the repo):   wrangler secret put META_CAPI_TOKEN
                                  wrangler secret put CAL_WEBHOOK_SECRET
   Optional var:  META_TEST_EVENT_CODE  → events go to Events Manager › Test events. */

const PIXEL_ID = '1645505560339533';
const GRAPH_VERSION = 'v27.0';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/health') return json({ ok: true });
    if (request.method !== 'POST' || url.pathname !== '/cal') return json({ error: 'not found' }, 404);
    if (!env.META_CAPI_TOKEN || !env.CAL_WEBHOOK_SECRET) return json({ error: 'worker not configured' }, 500);

    const raw = await request.text();
    const sig = request.headers.get('x-cal-signature-256') || '';
    if (!(await validSignature(raw, sig, env.CAL_WEBHOOK_SECRET))) return json({ error: 'bad signature' }, 401);

    let body;
    try { body = JSON.parse(raw); } catch (e) { return json({ error: 'bad json' }, 400); }
    if (body.triggerEvent === 'PING') return json({ ok: true, ping: true });
    if (body.triggerEvent !== 'BOOKING_CREATED') return json({ ok: true, skipped: 'trigger ' + body.triggerEvent });

    const p = body.payload || {};
    const m = p.metadata || {};
    if (!m.tp_lead || !m.tp_schedule) return json({ ok: true, skipped: 'not booked through the site embed' });
    if (m.tp_consent !== 'na' && m.tp_consent !== 'granted') return json({ ok: true, skipped: 'no consent' });

    const attendee = (p.attendees && p.attendees[0]) || {};
    const responses = p.responses || {};
    const email = attendee.email || (responses.email && responses.email.value) || '';
    const phone = (responses.attendeePhoneNumber && responses.attendeePhoneNumber.value) ||
      (responses.phone && responses.phone.value) || '';
    let first = attendee.firstName || '', last = attendee.lastName || '';
    if (!first && attendee.name) { const parts = attendee.name.trim().split(/\s+/); first = parts.shift() || ''; last = parts.join(' '); }

    const user_data = {};
    if (email) user_data.em = [await sha256(email.trim().toLowerCase())];
    const digits = String(phone).replace(/\D/g, '');
    if (digits.length >= 7) user_data.ph = [await sha256(digits)];
    if (first) user_data.fn = [await sha256(normName(first))];
    if (last) user_data.ln = [await sha256(normName(last))];
    // Same raw value the pixel sends in fbq('init', id, { external_id }).
    if (m.tp_xid) user_data.external_id = [m.tp_xid];
    if (m.tp_fbp) user_data.fbp = m.tp_fbp;
    if (m.tp_fbc) user_data.fbc = m.tp_fbc;
    if (m.tp_ua) user_data.client_user_agent = m.tp_ua;

    const created = Date.parse(body.createdAt || '') || Date.now();
    const event_time = Math.floor(Math.min(created, Date.now()) / 1000);
    const page = m.tp_page || 'site';
    const custom_data = { content_name: page === 'creative' ? 'creative-call' : page === 'more-ads' ? 'creative volume audit' : '15min intro call' };
    if (m.tp_plan) custom_data.content_category = m.tp_plan;
    const value = parseFloat(m.tp_value);
    if (value > 0) { custom_data.value = value; custom_data.currency = 'USD'; }

    const base = {
      event_time,
      action_source: 'website',
      event_source_url: m.tp_url || 'https://twopalms.studio/',
      user_data,
      custom_data
    };
    const payload = {
      data: [
        { ...base, event_name: 'Schedule', event_id: m.tp_schedule },
        { ...base, event_name: 'Lead', event_id: m.tp_lead }
      ]
    };
    if (env.META_TEST_EVENT_CODE) payload.test_event_code = env.META_TEST_EVENT_CODE;

    // META_GRAPH_BASE exists only for local tests (points at a fake Meta). Leave it unset in production.
    const graph = env.META_GRAPH_BASE || 'https://graph.facebook.com';
    const res = await fetch(`${graph}/${GRAPH_VERSION}/${PIXEL_ID}/events?access_token=${encodeURIComponent(env.META_CAPI_TOKEN)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const out = await res.text();
    // Log without personal data: booking uid, event ids and Meta's answer.
    console.log(JSON.stringify({ uid: p.uid, lead: m.tp_lead, status: res.status, meta: out.slice(0, 500) }));
    // 502 makes Cal.com retry if Meta was down.
    return json({ ok: res.ok, meta_status: res.status }, res.ok ? 200 : 502);
  }
};

function normName(s) {
  return s.trim().toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-zÀ-ɏЀ-ӿ]/g, '');
}

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function validSignature(raw, sigHex, secret) {
  if (!sigHex) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw)));
  const expected = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  const got = sigHex.trim().toLowerCase();
  if (got.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });
}
