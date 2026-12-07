// End-to-end pixel test for twopalms-site. Requests to facebook.com/tr are intercepted
// (answered locally with 200), so nothing reaches Meta. Usage: node funnel.js
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
// www.facebook.com (where events go) resolves to nowhere: even a hit that slips past the
// in-page hook cannot reach Meta. connect.facebook.net (the library) still loads.
const SAFE = { args: ['--host-resolver-rules=MAP www.facebook.com 0.0.0.0, MAP facebook.com 0.0.0.0'] };
const BASE = 'http://127.0.0.1:8765';
const results = [];
function check(name, ok, detail) { results.push({ name, ok: !!ok, detail }); if (process.env.VERBOSE) console.log((ok ? "pass " : "FAIL ") + name); }

function parseEvent(url, body) {
  const u = new URL(url, 'https://www.facebook.com');
  const p = new URLSearchParams(u.search);
  if (body) for (const [k, v] of new URLSearchParams(body)) p.set(k, v);
  return { ev: p.get('ev'), eid: p.get('eid'), value: p.get('cd[value]'), currency: p.get('cd[currency]'),
    cat: p.get('cd[content_category]'), cname: p.get('cd[content_name]'), fbc: p.get('fbc'), dl: p.get('dl') };
}

// Runs in every page before its scripts: records each pixel hit and swallows it, whatever the transport.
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

async function session(tz, fn, viewport) {
  const browser = await chromium.launch(SAFE);
  // Meta's pixel silently drops 'HeadlessChrome/' user agents (bot filter), so present a normal Chrome UA.
  const ua = (await browser.newPage().then(async pg => { const u = await pg.evaluate(() => navigator.userAgent); await pg.close(); return u; })).replace('HeadlessChrome', 'Chrome');
  const ctx = await browser.newContext({ timezoneId: tz, viewport: viewport || { width: 1280, height: 900 }, userAgent: ua });
  const events = [], leaked = [];
  await ctx.exposeFunction('__tpRec', (url, body) => { events.push(parseEvent(url, body)); });
  await ctx.addInitScript(HOOK);
  // Safety net: anything that still reaches the network is answered locally and reported.
  await ctx.route(/facebook\.com\/tr/, route => { leaked.push(route.request().url().slice(0, 80)); route.fulfill({ status: 200, body: '' }); });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const own = () => events.filter(e => !/^(SubscribedButtonClick|Microdata)$/.test(e.ev));
  try { await fn({ page, ctx, events, own, errors }); } finally { await browser.close(); }
  if (leaked.length) check('no pixel hit bypassed the hook (' + tz + ')', false, leaked);
  return { events, errors };
}
const names = list => list.map(e => e.ev).join(',');
const wait = ms => new Promise(r => setTimeout(r, ms));
async function calSrc(page, sel) {
  for (let i = 0; i < 40; i++) {
    const src = await page.evaluate(s => { const f = document.querySelector(s + ' iframe'); return f ? decodeURIComponent(f.src) : null; }, sel);
    if (src) return src;
    await wait(250);
  }
  return '';
}
function meta(src, key) { const m = src.match(new RegExp('metadata\\[' + key + '\\]=([^&]*)')); return m ? m[1].replace(/\+/g, ' ') : null; }
async function fireBooking(page, ns, legacyToo = true) {
  await page.evaluate(([ns, legacy]) => {
    const fire = t => window.dispatchEvent(new CustomEvent('CAL:' + ns + ':' + t, { detail: { type: t, namespace: ns, fullType: 'CAL:' + ns + ':' + t, data: {} } }));
    fire('bookingSuccessfulV2'); if (legacy) fire('bookingSuccessful');
  }, [ns, legacyToo]);
}

(async () => {
  /* ---------------- 1. /creative/ outside the EU ---------------- */
  await session('America/New_York', async ({ page, own, errors }) => {
    await page.goto(BASE + '/creative/?fbclid=AD123', { waitUntil: 'domcontentloaded' }); await wait(1200);
    await wait(800);
    check('creative US: no banner', !(await page.$('.tp-consent')));
    check('creative US: 1 PageView on load', names(own()) === 'PageView', names(own()));
    // open from hero (no plan), close, reopen from the Grow card
    await page.click('.hero [data-open-booking]');
    await wait(300);
    await page.click('.bk-x');
    await page.click('[data-open-booking][data-plan="Grow"]');
    await wait(300);
    const ic = own().filter(e => e.ev === 'InitiateCheckout');
    check('creative: InitiateCheckout once after open/close/reopen', ic.length === 1, ic);
    check('creative: IC without plan has no value', ic[0] && ic[0].value === null && ic[0].cat === 'none', ic[0]);
    // spend $10–30k → Launch, next, back, change to $80k+ → Scale, next
    await page.click('.chips[data-q="spend"] button:nth-child(2)');
    await page.click('[data-bk-next]');
    await wait(500);
    await page.click('[data-bk-back]');
    await page.click('.chips[data-q="spend"] button:nth-child(4)');
    await page.click('[data-bk-next]');
    await wait(500);
    const vc = own().filter(e => e.ev === 'ViewContent');
    check('creative: ViewContent once after back + next', vc.length === 1, vc);
    check('creative: ViewContent value 2900 USD (Launch, first plan shown)', vc[0] && vc[0].value === '2900' && vc[0].currency === 'USD' && vc[0].cat === 'Launch', vc[0]);
    const src = await calSrc(page, '#tp-cal');
    const ids = await page.evaluate(() => ({ lead: tpPixel.eid('Lead'), sch: tpPixel.eid('Schedule') }));
    check('creative: Cal iframe carries Lead/Schedule IDs', meta(src, 'tp_lead') === ids.lead && meta(src, 'tp_schedule') === ids.sch, { src: src.slice(0, 120), ids });
    check('creative: Cal metadata plan Scale / 6900 / consent na', meta(src, 'tp_plan') === 'Scale' && meta(src, 'tp_value') === '6900' && meta(src, 'tp_consent') === 'na', [meta(src, 'tp_plan'), meta(src, 'tp_value'), meta(src, 'tp_consent')]);
    check('creative: Cal metadata has fbp, fbc (from fbclid), xid', !!meta(src, 'tp_fbp') && /AD123$/.test(meta(src, 'tp_fbc') || '') && /^tpx-/.test(meta(src, 'tp_xid') || ''), [meta(src, 'tp_fbp'), meta(src, 'tp_fbc'), meta(src, 'tp_xid')]);
    const order = names(own());
    check('creative: order PageView → IC → VC before booking', order === 'PageView,InitiateCheckout,ViewContent', order);
    await fireBooking(page, 'tp');
    await wait(400);
    const lead = own().filter(e => e.ev === 'Lead'), sch = own().filter(e => e.ev === 'Schedule');
    check('creative: booking → 1 Schedule + 1 Lead (V2 + legacy)', lead.length === 1 && sch.length === 1, names(own()));
    check('creative: Lead/Schedule eid = Cal metadata IDs', lead[0] && lead[0].eid === ids.lead && sch[0].eid === ids.sch, { lead: lead[0], sch: sch[0] });
    check('creative: Lead value 6900 USD Scale', lead[0] && lead[0].value === '6900' && lead[0].currency === 'USD' && lead[0].cat === 'Scale', lead[0]);
    check('creative: fbc sent with events', lead[0] && /AD123$/.test(lead[0].fbc || ''), lead[0] && lead[0].fbc);
    await page.waitForURL('**/creative/thanks/', { timeout: 8000, waitUntil: 'domcontentloaded' });
    await wait(800);
    const after = own().slice(own().findIndex(e => e.ev === 'Lead') + 1);
    check('creative thanks: only PageView', names(after) === 'PageView', names(after));
    check('creative: no JS errors', errors.length === 0, errors);
  });

  /* ---------------- 2. reload gives a fresh pageview, not duplicates ---------------- */
  await session('America/New_York', async ({ page, own }) => {
    await page.goto(BASE + '/creative/', { waitUntil: 'domcontentloaded' }); await wait(1200);
    await page.click('.hero [data-open-booking]'); await wait(300);
    await page.reload({ waitUntil: 'domcontentloaded' }); await wait(1200); await wait(500);
    const pv = own().filter(e => e.ev === 'PageView');
    check('reload: 2 PageViews with different eids', pv.length === 2 && pv[0].eid !== pv[1].eid, pv.map(e => e.eid));
    check('reload: IC not re-fired by reload alone', own().filter(e => e.ev === 'InitiateCheckout').length === 1, names(own()));
  });

  /* ---------------- 3. home ---------------- */
  await session('America/New_York', async ({ page, own, errors }) => {
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' }); await wait(1200);
    await wait(800);
    check('home: 1 PageView', names(own()) === 'PageView', names(own()));
    await page.click('a[href="#call"] >> nth=0');
    await wait(1500);
    await page.click('a[href="#call"] >> nth=1').catch(() => {});
    await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; const el = document.getElementById('my-cal-inline-15min'); window.scrollTo(0, scrollY + el.getBoundingClientRect().top - 100); });
    await wait(1500);
    const counts = names(own());
    check('home: no extra PageView on #anchor', own().filter(e => e.ev === 'PageView').length === 1, counts);
    check('home: IC once', own().filter(e => e.ev === 'InitiateCheckout').length === 1, counts);
    check('home: ViewContent once when calendar visible', own().filter(e => e.ev === 'ViewContent').length === 1, counts);
    const src = await calSrc(page, '#my-cal-inline-15min');
    const ids = await page.evaluate(() => ({ lead: tpPixel.eid('Lead'), sch: tpPixel.eid('Schedule') }));
    check('home: Cal metadata IDs + page=home', meta(src, 'tp_lead') === ids.lead && meta(src, 'tp_page') === 'home', [meta(src, 'tp_lead'), ids.lead]);
    await fireBooking(page, '15min'); await wait(400);
    const l = own().filter(e => e.ev === 'Lead'), s = own().filter(e => e.ev === 'Schedule');
    check('home: booking → 1 Schedule + 1 Lead, matching IDs', l.length === 1 && s.length === 1 && l[0].eid === ids.lead && s[0].eid === ids.sch, names(own()));
    check('home: order', names(own()) === 'PageView,InitiateCheckout,ViewContent,Schedule,Lead', names(own()));
    check('home: no JS errors', errors.length === 0, errors);
  });

  /* ---------------- 4. /more-ads/ ---------------- */
  for (const path of ['/more-ads/', '/more-ads/short/']) {
    await session('America/New_York', async ({ page, own, errors }) => {
      await page.goto(BASE + path, { waitUntil: 'domcontentloaded' }); await wait(1200);
      await wait(600);
      await page.click('[data-act="openQual"] >> nth=0'); await wait(300);
      await page.click('[data-pick="spend"][data-value="Under $10k"]'); await wait(300);
      check(path + ': AuditDisqualified on Under $10k', own().filter(e => e.ev === 'AuditDisqualified').length === 1, names(own()));
      check(path + ': no ViewContent when disqualified', own().filter(e => e.ev === 'ViewContent').length === 0, names(own()));
      await page.click('[data-act="backToQ1"]'); await wait(200);
      await page.click('[data-pick="spend"]:not([data-value="Under $10k"]) >> nth=1'); await wait(200);
      await page.click('[data-pick="vertical"] >> nth=0'); await wait(200);
      await page.click('[data-pick="role"] >> nth=0'); await wait(500);
      // close and reopen → IC must not fire again
      await page.click('[data-act="close"]'); await wait(200);
      await page.click('[data-act="openQual"] >> nth=0'); await wait(200);
      await page.click('[data-pick="spend"]:not([data-value="Under $10k"]) >> nth=1'); await wait(200);
      await page.click('[data-pick="vertical"] >> nth=0'); await wait(200);
      await page.click('[data-pick="role"] >> nth=0'); await wait(500);
      const c = names(own());
      check(path + ': IC once, VC once after close/reopen', own().filter(e => e.ev === 'InitiateCheckout').length === 1 && own().filter(e => e.ev === 'ViewContent').length === 1, c);
      const src = await calSrc(page, '#cal-qual');
      const ids = await page.evaluate(() => ({ lead: tpPixel.eid('Lead'), sch: tpPixel.eid('Schedule'), ns: Object.keys(Cal.ns) }));
      check(path + ': Cal metadata IDs + page=more-ads', meta(src, 'tp_lead') === ids.lead && meta(src, 'tp_page') === 'more-ads', [meta(src, 'tp_lead'), ids]);
      // only the live embed (the last one mounted) can emit a booking
      await fireBooking(page, ids.ns[ids.ns.length - 1]);
      await wait(400);
      const l = own().filter(e => e.ev === 'Lead'), s = own().filter(e => e.ev === 'Schedule');
      check(path + ': booking → 1 Schedule + 1 Lead, matching IDs', l.length === 1 && s.length === 1 && l[0].eid === ids.lead && s[0].eid === ids.sch, names(own()));
      await page.waitForURL('**/more-ads/thanks/', { timeout: 8000, waitUntil: 'domcontentloaded' }); await wait(2500);
      const after = own().slice(own().findIndex(e => e.ev === 'Lead') + 1);
      check(path + ' thanks: only PageView', names(after) === 'PageView', names(after));
      check(path + ': no JS errors', errors.length === 0, errors);
    });
  }

  /* ---------------- 5. privacy ---------------- */
  await session('America/New_York', async ({ page, own }) => {
    await page.goto(BASE + '/privacy/', { waitUntil: 'domcontentloaded' }); await wait(1200); await wait(600);
    check('privacy: 1 PageView', names(own()) === 'PageView', names(own()));
  });

  /* ---------------- 6. Europe: no banner, tracked exactly like the US ---------------- */
  for (const tz of ['Europe/Madrid', 'Europe/London']) {
    await session(tz, async ({ page, own }) => {
      await page.goto(BASE + '/creative/?fbclid=EU1', { waitUntil: 'domcontentloaded' }); await wait(1200); await wait(800);
      check(tz + ': no banner', !(await page.$('.tp-consent')));
      check(tz + ': PageView sent at once, with fbc', names(own()) === 'PageView' && /EU1$/.test(own()[0].fbc || ''), own());
      await page.click('[data-open-booking][data-plan="Scale"]'); await wait(200);
      await page.click('.chips[data-q="spend"] button:nth-child(2)'); await page.click('[data-bk-next]'); await wait(500);
      const src = await calSrc(page, '#tp-cal');
      const ids = await page.evaluate(() => ({ lead: tpPixel.eid('Lead') }));
      check(tz + ': Cal metadata consent=na + fbp + xid', meta(src, 'tp_consent') === 'na' && !!meta(src, 'tp_fbp') && /^tpx-/.test(meta(src, 'tp_xid') || ''), [meta(src, 'tp_consent'), meta(src, 'tp_fbp')]);
      await fireBooking(page, 'tp'); await wait(400);
      const l = own().filter(e => e.ev === 'Lead');
      check(tz + ': full funnel, Lead once with Cal ID, value 2900', names(own()) === 'PageView,InitiateCheckout,ViewContent,Schedule,Lead' && l[0].eid === ids.lead && l[0].value === '2900', names(own()));
    });
  }

  /* ---------------- 7. Phone: every booking step and the sticky CTA clickable ---------------- */
  const phone = { width: 375, height: 667 };
  await session('Europe/Berlin', async ({ page }) => {
    await page.goto(BASE + '/creative/', { waitUntil: 'domcontentloaded' }); await wait(1200); await wait(500);
    let ok = true, err = '';
    try {
      await page.click('.hero [data-open-booking]', { timeout: 3000 });
      await page.click('.chips[data-q="spend"] button:nth-child(4)', { timeout: 3000 });
      await page.click('[data-bk-next]', { timeout: 3000 });
      await page.click('[data-bk-back]', { timeout: 3000 });
      await page.click('[data-bk-next]', { timeout: 3000 });
      await page.click('.bk-x', { timeout: 3000 });
      await page.mouse.wheel(0, 1500); await wait(600);
      await page.click('.sticky-cta [data-open-booking], .sticky-cta button', { timeout: 3000 });
    } catch (e) { ok = false; err = String(e).split('\n')[0]; }
    check('phone: /creative/ popup + sticky CTA fully clickable', ok, err);
  }, phone);

  const failed = results.filter(r => !r.ok);
  for (const r of results) console.log((r.ok ? 'PASS ' : 'FAIL ') + r.name + (r.ok ? '' : '  → ' + JSON.stringify(r.detail)));
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
