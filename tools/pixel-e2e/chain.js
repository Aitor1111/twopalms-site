// Browser booking → Cal metadata (parsed like Cal's booker) → signed webhook → wrangler dev Worker → fake Meta.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
// www.facebook.com (where events go) resolves to nowhere: even a hit that slips past the
// in-page hook cannot reach Meta. connect.facebook.net (the library) still loads.
const SAFE = { args: ['--host-resolver-rules=MAP www.facebook.com 0.0.0.0, MAP facebook.com 0.0.0.0'] };
const crypto = require('crypto'), fs = require('fs');
const CAPTURE = process.env.CAPTURE || __dirname + '/captured.jsonl';
const SECRET = 'local-test-secret';
const results = []; const check = (n, ok, d) => results.push({ n, ok: !!ok, d });
const wait = ms => new Promise(r => setTimeout(r, ms));

// Same rule as Cal's booker: URL keys starting with "metadata" → key.substring(9, len-1)
function calMetadataFromIframe(src) {
  const q = new URL(src).searchParams, m = {};
  for (const k of q.keys()) if (k.startsWith('metadata')) m[k.substring(9, k.length - 1)] = q.get(k);
  return m;
}
function webhook(metadata, who) {
  return { triggerEvent: 'BOOKING_CREATED', createdAt: new Date().toISOString(), payload: {
    type: '15min', title: '15 Min Meeting between Aitor and ' + who.name, uid: 'test-' + Date.now(),
    attendees: [{ email: who.email, name: who.name, firstName: who.first, lastName: who.last, timeZone: 'America/New_York', language: { locale: 'en' } }],
    responses: { name: { value: who.name }, email: { value: who.email }, attendeePhoneNumber: who.phone ? { value: who.phone } : { isHidden: true } },
    metadata: { videoCallUrl: 'https://meet.google.com/xxx', ...metadata }, status: 'ACCEPTED' } };
}
async function post(body, sign = true) {
  const raw = JSON.stringify(body);
  const sig = sign ? crypto.createHmac('sha256', SECRET).update(raw).digest('hex') : 'bad';
  const r = await fetch('http://127.0.0.1:8787/cal', { method: 'POST', body: raw, headers: { 'content-type': 'application/json', 'x-cal-signature-256': sig } });
  return [r.status, await r.json()];
}
const captured = () => fs.existsSync(CAPTURE) ? fs.readFileSync(CAPTURE, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [];
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

const HOOK = `(() => {
  window.tpPixelAllowLocal = true; // every hit below is intercepted
  const isTr = u => /facebook\\.com\\/tr/.test(String(u));
  const rec = (url, body) => {
    const send = b => window.__tpRec && window.__tpRec(String(url), b || '');
    if (!body) return send('');
    if (typeof body === 'string') return send(body);
    if (body instanceof URLSearchParams) return send(body.toString());
    if (body instanceof FormData) { const q = new URLSearchParams(); for (const [k, v] of body) q.append(k, String(v)); return send(q.toString()); }
    if (body instanceof Blob) { body.text().then(send); return; }
    send(String(body));
  };
  const beacon = navigator.sendBeacon && navigator.sendBeacon.bind(navigator);
  navigator.sendBeacon = function (u, d) { if (isTr(u)) { rec(u, d); return true; } return beacon(u, d); };
  const f = window.fetch;
  window.fetch = function (u, o) { const url = u && u.url ? u.url : u; if (isTr(url)) { rec(url, o && o.body); return Promise.resolve(new Response('', { status: 200 })); } return f.apply(this, arguments); };
  const open = XMLHttpRequest.prototype.open, xsend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__tr = isTr(u) ? u : null; return open.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function (b) { if (this.__tr) { rec(this.__tr, b); return; } return xsend.apply(this, arguments); };
  const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  Object.defineProperty(HTMLImageElement.prototype, 'src', { set(v) { if (isTr(v)) { rec(v); return; } d.set.call(this, v); }, get() { return d.get.call(this); } });
})();`;

async function browse(tz, consentClick) {
  const b = await chromium.launch(SAFE);
  const pg0 = await b.newPage(); const ua = (await pg0.evaluate(() => navigator.userAgent)).replace('HeadlessChrome', 'Chrome'); await pg0.close();
  const ctx = await b.newContext({ timezoneId: tz, userAgent: ua });
  const events = [];
  await ctx.exposeFunction('__tpRec', (url, body) => { const p = new URLSearchParams(new URL(url).search); for (const [k, v] of new URLSearchParams(body || '')) p.set(k, v); events.push({ ev: p.get('ev'), eid: p.get('eid') }); });
  await ctx.addInitScript(HOOK);
  const leaked = [];
  await ctx.route(/facebook\.com\//, r => { if (/\/tr/.test(r.request().url())) leaked.push(r.request().url()); r.fulfill({ status: 200, body: '' }); });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:8765/creative/?fbclid=CHAIN1', { waitUntil: 'domcontentloaded' }); await wait(1200); await wait(500);
  if (consentClick) { await page.click(consentClick); await wait(800); }
  await page.click('[data-open-booking][data-plan="Launch"]'); await wait(200);
  await page.click('.chips[data-q="spend"] button:nth-child(3)'); await page.click('[data-bk-next]'); await wait(800);
  const src = await page.evaluate(() => document.querySelector('#tp-cal iframe').src);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('CAL:tp:bookingSuccessfulV2', { detail: { data: {} } })));
  await wait(500);
  await b.close();
  return { metadata: calMetadataFromIframe(src), events };
}

(async () => {
  // 1. US visitor
  let { metadata, events } = await browse('America/New_York');
  const lead = events.find(e => e.ev === 'Lead'), sch = events.find(e => e.ev === 'Schedule');
  check('US: browser sent Lead + Schedule', lead && sch, events.map(e => e.ev));
  let [st, out] = await post(webhook(metadata, { email: '  Jane.Doe@Example.com ', name: 'Jane Doe', first: 'Jane', last: 'Doe', phone: '+1 (555) 123-4567' }));
  check('US: worker 200', st === 200 && out.ok, [st, out]);
  let cap = captured().pop();
  const sLead = cap && cap.body.data.find(e => e.event_name === 'Lead'), sSch = cap && cap.body.data.find(e => e.event_name === 'Schedule');
  check('US: server Lead event_id == browser Lead eventID', sLead && lead && sLead.event_id === lead.eid, [sLead && sLead.event_id, lead && lead.eid]);
  check('US: server Schedule event_id == browser Schedule eventID', sSch && sch && sSch.event_id === sch.eid, [sSch && sSch.event_id, sch && sch.eid]);
  check('US: em = sha256(normalized email)', sLead && sLead.user_data.em[0] === sha('jane.doe@example.com'));
  check('US: ph = sha256(digits)', sLead && sLead.user_data.ph[0] === sha('15551234567'));
  check('US: fbc from ad click, fbp, external_id, UA present', sLead && /CHAIN1$/.test(sLead.user_data.fbc) && sLead.user_data.fbp && /^tpx-/.test(sLead.user_data.external_id[0]) && sLead.user_data.client_user_agent && !/Headless/.test(sLead.user_data.client_user_agent), sLead && sLead.user_data);
  check('US: value 4900 USD, plan Grow, url /creative/', sLead && sLead.custom_data.value === 4900 && sLead.custom_data.currency === 'USD' && sLead.custom_data.content_category === 'Grow' && /\/creative\/$/.test(sLead.event_source_url), sLead && [sLead.custom_data, sLead.event_source_url]);
  check('US: action_source website, Graph v27.0, token not logged', sLead && sLead.action_source === 'website' && /\/v27\.0\/1645505560339533\/events\?access_token=<redacted>/.test(cap.url), cap && cap.url);

  // 2. Europe: no banner, same as the US
  ({ metadata, events } = await browse('Europe/Madrid'));
  const lead2 = events.find(e => e.ev === 'Lead');
  [st, out] = await post(webhook(metadata, { email: 'ana@ejemplo.es', name: 'Ana Núñez', first: 'Ana', last: 'Núñez' }));
  cap = captured().pop();
  const l2 = cap.body.data.find(e => e.event_name === 'Lead');
  check('Europe: server sent, ids match', st === 200 && l2.event_id === lead2.eid, [st, l2.event_id, lead2 && lead2.eid]);
  check('Europe: ln normalized (Núñez → nunez)', l2.user_data.ln[0] === sha('nunez'));

  // 3. Worker guard still refuses a booking flagged without consent (defence in depth)
  const n0 = captured().length;
  [st, out] = await post(webhook({ ...metadata, tp_consent: 'denied' }, { email: 'x@y.uk', name: 'X Y', first: 'X', last: 'Y' }));
  check('consent=denied metadata: worker skips', out.skipped === 'no consent' && captured().length === n0, out);

  // 4. Direct cal.com link (no site metadata), bad signature, other triggers, PING
  [st, out] = await post(webhook({}, { email: 'd@d.com', name: 'D D', first: 'D', last: 'D' }));
  check('direct Cal link booking: skipped', out.skipped === 'not booked through the site embed' && captured().length === n0, out);
  [st, out] = await post(webhook(metadata, { email: 'd@d.com', name: 'D', first: 'D', last: '' }), false);
  check('bad signature: 401', st === 401, [st, out]);
  [st, out] = await post({ triggerEvent: 'BOOKING_CANCELLED', payload: {} });
  check('cancellation: ignored', st === 200 && /trigger/.test(out.skipped || ''), out);
  [st, out] = await post({ triggerEvent: 'PING' });
  check('Cal PING: 200', st === 200 && out.ping, out);

  for (const r of results) console.log((r.ok ? 'PASS ' : 'FAIL ') + r.n + (r.ok ? '' : '  → ' + JSON.stringify(r.d)));
  console.log(`\n${results.filter(r => r.ok).length}/${results.length} passed`);
})().catch(e => { console.error(e); process.exit(2); });
