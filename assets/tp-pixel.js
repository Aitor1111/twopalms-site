/* twopalms — Meta pixel and funnel events. One file for every public page.

   Load it once, synchronously, in <head>:  <script src="/assets/tp-pixel.js"></script>
   It replaces the inline Meta snippet. Never paste the snippet in a page as well,
   or PageView fires twice.

   - The pixel loads on every visit, everywhere (no consent banner: Tor's decision, 7-dic-2026).
   - tpPixel.track(name, params, custom) fires each event at most once per pageview.
   - Every event carries an eventID. The IDs are created on load, so the page can hand
     the Lead/Schedule IDs to Cal.com before the booking happens; the Cloudflare
     Worker in /capi/ sends the same IDs server-side and Meta deduplicates them.
   - tpPixel.calMetadata() returns the Cal.com config keys (metadata[...]) that carry
     those IDs plus fbp, fbc, external_id, user agent and URL to the booking webhook.
   - Local hosts (localhost, 127.0.0.1, *.local, *.test) never send anything to Meta,
     unless an automated test that intercepts every hit sets window.tpPixelAllowLocal. */
(function () {
  'use strict';
  if (window.tpPixel) return; // loaded twice by mistake: keep the first instance

  var PIXEL_ID = '1645505560339533';
  var XID_KEY = 'tp_xid';
  var FBCLID_KEY = 'tp_fbclid';

  function store(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function sread(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function swrite(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  function rand(n) { var s = ''; while (s.length < n) s += Math.random().toString(36).slice(2); return s.slice(0, n); }
  function newId() { return 'tp-' + Date.now().toString(36) + '-' + rand(8); }
  function cookie(name) {
    var m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : '';
  }
  function setCookie(name, value, days) {
    var domain = /(^|\.)twopalms\.studio$/.test(location.hostname) ? '; domain=.twopalms.studio' : '';
    document.cookie = name + '=' + encodeURIComponent(value) + '; max-age=' + (days * 86400) +
      '; path=/' + domain + '; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
  }

  /* ---------- fbclid survives in-site navigation ---------- */
  var fbclid = '';
  try { fbclid = new URLSearchParams(location.search).get('fbclid') || ''; } catch (e) {}
  if (fbclid) swrite(FBCLID_KEY, fbclid); else fbclid = sread(FBCLID_KEY) || '';

  /* ---------- Meta stub (official snippet, script tag injected below) ---------- */
  (function (f) {
    if (f.fbq) return;
    var n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!f._fbq) f._fbq = n;
    n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
  })(window);
  // The pages use #anchors (#call, #book). Without this the pixel fires an extra
  // automatic PageView on every hash/history change.
  window.fbq.disablePushState = true;

  /* ---------- identifiers ---------- */
  var xid = read(XID_KEY);
  if (!xid) { xid = 'tpx-' + rand(20); store(XID_KEY, xid); }
  // Seed _fbp/_fbc in Meta's own format so the page and Cal.com can read them
  // before fbevents.js finishes loading. The pixel reuses existing cookies.
  if (!cookie('_fbp')) setCookie('_fbp', 'fb.1.' + Date.now() + '.' + Math.floor(Math.random() * 1e10), 90);
  if (fbclid) {
    var cur = cookie('_fbc');
    if (!cur || cur.split('.').slice(3).join('.') !== fbclid) setCookie('_fbc', 'fb.1.' + Date.now() + '.' + fbclid, 90);
  }

  /* ---------- library ---------- */
  // Local development never talks to Meta (test bookings from localhost polluted the pixel
  // on 7-dic-2026). Automated tests that intercept every hit set window.tpPixelAllowLocal.
  var LOCAL_HOST = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/.test(location.hostname) || /\.(local|test|localhost)$/.test(location.hostname);
  if (LOCAL_HOST && !window.tpPixelAllowLocal) {
    console.info('[tp-pixel] ' + location.hostname + ': local host, events are queued but never sent to Meta');
  } else {
    var t = document.createElement('script');
    t.async = true;
    t.src = 'https://connect.facebook.net/en_US/fbevents.js';
    var s = document.getElementsByTagName('script')[0];
    s.parentNode.insertBefore(t, s);
  }

  /* ---------- event IDs, fixed per pageview ---------- */
  var ids = {};
  function eid(name) { return ids[name] || (ids[name] = newId()); }
  ['PageView', 'Schedule', 'Lead'].forEach(eid);

  window.fbq('init', PIXEL_ID, { external_id: xid });
  window.fbq('track', 'PageView', {}, { eventID: eid('PageView') });

  var fired = {};
  function track(name, params, custom) {
    if (fired[name]) return false;
    fired[name] = true;
    window.fbq(custom ? 'trackCustom' : 'track', name, params || {}, { eventID: eid(name) });
    if (window.tpPixelDebug) console.info('[tp-pixel]', name, params || {}, eid(name));
    return true;
  }

  /* ---------- Cal.com hand-off ---------- */
  function calMetadata(extra) {
    var m = {
      'metadata[tp_lead]': eid('Lead'),
      'metadata[tp_schedule]': eid('Schedule'),
      'metadata[tp_consent]': 'na', // read by /capi/ (no banner: always allowed)
      'metadata[tp_url]': (location.origin + location.pathname).slice(0, 300),
      'metadata[tp_ua]': (navigator.userAgent || '').slice(0, 400),
      'metadata[tp_xid]': xid
    };
    if (cookie('_fbp')) m['metadata[tp_fbp]'] = cookie('_fbp');
    if (cookie('_fbc')) m['metadata[tp_fbc]'] = cookie('_fbc');
    if (extra) for (var k in extra) if (extra[k] !== undefined && extra[k] !== null && extra[k] !== '') m['metadata[' + k + ']'] = String(extra[k]);
    return m;
  }

  window.tpPixel = { id: PIXEL_ID, track: track, eid: eid, calMetadata: calMetadata };
})();
