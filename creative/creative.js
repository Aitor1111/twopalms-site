/* twopalms — /creative/ paid landing.
   Marquees, scroll reveals, spots, video lightbox and the booking popup
   (our questions → Cal.com inline embed). Meta pixel events fire once per pageview. */
(function () {
  'use strict';
  document.documentElement.classList.add('js');

  var CAL_LINK = 'aitor-truji/15min';
  var THANKS_URL = '/creative/thanks/';
  var VIDEO_DIR = '/creative/assets/video/';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- Meta pixel ----------
     Pixel and event IDs live in /assets/tp-pixel.js. Each event fires
     once per pageview; Lead/Schedule IDs are also handed to Cal.com (metadata)
     so the server-side copy from /capi/ deduplicates against them. */
  var fired = {};
  function fbTrack(name, params, custom) {
    if (fired[name]) return;
    fired[name] = true;
    if (window.tpPixel) window.tpPixel.track(name, params, custom);
  }

  /* ---------- spots (body[data-spots], 0–10) ---------- */
  var spots = parseInt(document.body.dataset.spots, 10);
  spots = isNaN(spots) ? 0 : Math.max(0, Math.min(10, spots));
  var open = spots > 0;
  $$('[data-spots-label]').forEach(function (el) {
    el.textContent = open ? '10 brands at a time · ' + spots + (spots === 1 ? ' spot' : ' spots') + ' open' : '10 brands at a time · Waitlist open';
  });
  $$('[data-spots-close]').forEach(function (el) {
    el.textContent = open ? spots + (spots === 1 ? ' spot' : ' spots') + ' open this month' : 'Full this month · Waitlist open';
  });
  $$('[data-spots-short]').forEach(function (el) {
    el.textContent = open ? spots + (spots === 1 ? ' spot' : ' spots') + ' open' : 'Waitlist open';
  });
  var meter = $('[data-meter]');
  if (meter) for (var i = 0; i < 10; i++) {
    var bar = document.createElement('i');
    if (i >= 10 - spots) bar.className = 'open';
    meter.appendChild(bar);
  }

  /* ---------- marquees: duplicate track, set speed, pause off-screen ---------- */
  $$('[data-marquee]').forEach(function (m) {
    var track = $('.track', m);
    if (!track) return;
    $$(':scope > *', track).forEach(function (child) {
      var c = child.cloneNode(true);
      c.setAttribute('aria-hidden', 'true');
      c.setAttribute('tabindex', '-1');
      track.appendChild(c);
    });
    var speed = parseFloat(m.dataset.speed || '55'); // px per second
    var setDur = function () { track.style.setProperty('--dur', (track.scrollWidth / 2 / speed).toFixed(1) + 's'); };
    setDur();
    window.addEventListener('load', setDur);
  });
  if ('IntersectionObserver' in window) {
    var mqObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.target.classList.toggle('paused', !e.isIntersecting); });
    });
    $$('[data-marquee]').forEach(function (m) { mqObs.observe(m); });
  }

  /* ---------- reveals + GIF loops ---------- */
  if ('IntersectionObserver' in window && !reduce) {
    var rv = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); rv.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    $$('.reveal').forEach(function (el) { rv.observe(el); });
  } else {
    $$('.reveal').forEach(function (el) { el.classList.add('in'); });
  }
  if ('IntersectionObserver' in window) {
    var lo = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var v = e.target;
        if (e.isIntersecting && !reduce) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
        else v.pause();
      });
    }, { threshold: 0.25 });
    $$('video[data-loop]').forEach(function (v) { lo.observe(v); });
  }

  /* ---------- sticky mobile CTA: after the hero, hidden near the closing ---------- */
  var sticky = $('.sticky-cta'), hero = $('.hero'), closing = $('.closing');
  if (sticky && hero && 'IntersectionObserver' in window) {
    var heroVisible = true, closingVisible = false;
    var upd = function () { sticky.classList.toggle('show', !heroVisible && !closingVisible); };
    new IntersectionObserver(function (e) { heroVisible = e[0].isIntersecting; upd(); }).observe(hero);
    if (closing) new IntersectionObserver(function (e) { closingVisible = e[0].isIntersecting; upd(); }).observe(closing);
  }

  /* ---------- lightbox ---------- */
  var lb = $('[data-lightbox]'), lbv = $('[data-lb-video]');
  function openVideo(name, poster) {
    lbv.poster = poster || '';
    lbv.src = VIDEO_DIR + name + '.mp4';
    lb.hidden = false;
    document.body.classList.add('lock');
    var p = lbv.play(); if (p && p.catch) p.catch(function () {});
    $('[data-lb-close]', lb).focus();
  }
  function closeVideo() {
    if (lb.hidden) return;
    lbv.pause(); lbv.removeAttribute('src'); lbv.load();
    lb.hidden = true;
    document.body.classList.remove('lock');
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-video-src]');
    if (t) { var img = $('img', t); openVideo(t.dataset.videoSrc, img && img.currentSrc); }
  });
  lb.addEventListener('click', function (e) { if (e.target === lb || e.target.closest('[data-lb-close]')) closeVideo(); });

  /* ---------- booking ---------- */
  var PLANS = {
    Launch: { ads: 100, value: 2900, price: '$2,900/mo', legend: '36 videos · 64 statics · + 12 GIFs free' },
    Grow: { ads: 200, value: 4900, price: '$4,900/mo', legend: '72 videos · 128 statics · + 24 GIFs free' },
    Scale: { ads: 300, value: 6900, price: '$6,900/mo', legend: '108 videos · 192 statics · + 36 GIFs free' }
  };
  /* Pixel params for a plan: monthly price as value (USD). Without a plan, no value. */
  function planParams(contentName, plan) {
    var p = { content_name: contentName, content_category: plan || 'none' };
    if (plan && PLANS[plan]) { p.value = PLANS[plan].value; p.currency = 'USD'; }
    return p;
  }
  function suggestPlan(spend) {
    if (spend === '$80k+') return 'Scale';
    if (spend === '$30–80k') return 'Grow';
    return 'Launch';
  }
  var bk = $('[data-booking]'), ans = {}, clickedPlan = null, calMounted = false, lastFocus = null;
  var next = $('[data-bk-next]', bk);

  function setStep(n) {
    $$('.bk-step', bk).forEach(function (s) { s.hidden = s.dataset.step !== String(n); });
    $('[data-bk-step]', bk).textContent = n;
    bk.classList.toggle('s2', n === 2);
    $('.bk-modal', bk).scrollTop = 0;
  }
  function openBooking(plan) {
    lastFocus = document.activeElement;
    clickedPlan = plan || null;
    bk.hidden = false;
    document.body.classList.add('lock');
    setStep(1);
    fbTrack('InitiateCheckout', planParams('creative-call', PLANS[clickedPlan] ? clickedPlan : null));
    var first = $('.chips button', bk); if (first) first.focus({ preventScroll: true });
  }
  function closeBooking() {
    if (bk.hidden) return;
    bk.hidden = true;
    document.body.classList.remove('lock');
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-open-booking]');
    if (t) { e.preventDefault(); openBooking(t.dataset.plan); }
  });
  $$('[data-bk-close]', bk).forEach(function (b) { b.addEventListener('click', closeBooking); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    closeVideo(); closeBooking();
  });

  $$('.chips', bk).forEach(function (group) {
    group.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      e.preventDefault();
      $$('button', group).forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      ans[group.dataset.q] = b.textContent.trim();
      if (group.dataset.q === 'spend') { next.disabled = false; $('[data-bk-hint]', bk).hidden = true; }
    });
    $$('button', group).forEach(function (b) { b.type = 'button'; b.setAttribute('aria-pressed', 'false'); });
  });

  function fillPlan(name) {
    var p = PLANS[name];
    $('[data-plan-name]', bk).textContent = name;
    $('[data-plan-ads]', bk).textContent = p.ads;
    $('[data-plan-price]', bk).textContent = p.price;
    $('[data-plan-legend]', bk).textContent = p.legend;
  }

  next.addEventListener('click', function () {
    if (!ans.spend) return;
    ans.site = ($('[data-q-site]', bk).value || '').trim();
    var plan = suggestPlan(ans.spend);
    fillPlan(plan);
    setStep(2);
    fbTrack('ViewContent', planParams('creative-calendar', plan));
    mountCal(plan);
  });
  $('[data-bk-back]', bk).addEventListener('click', function () { setStep(1); });

  function notes(plan) {
    return 'Spend: ' + (ans.spend || '-') + ' · Site: ' + (ans.site || '-') + ' · Role: ' + (ans.role || '-') +
      ' · Holding back: ' + (ans.block || '-') + ' · Suggested: ' + plan + (clickedPlan ? ' · Clicked: ' + clickedPlan : '') +
      ' · Source: /creative/';
  }

  /* Cal config: our answers in the notes + the tracking hand-off for /capi/ (metadata[...]). */
  function calConfig(plan) {
    var c = { layout: 'month_view', theme: 'light', notes: notes(plan) };
    var meta = window.tpPixel ? window.tpPixel.calMetadata({
      tp_page: 'creative', tp_plan: plan, tp_value: PLANS[plan] && PLANS[plan].value, tp_spend: ans.spend
    }) : {};
    for (var k in meta) c[k] = meta[k];
    return c;
  }
  function fallbackHref(plan) {
    var u = 'https://cal.com/' + CAL_LINK, q = [], c = calConfig(plan);
    for (var k in c) if (k.indexOf('metadata[') === 0 || k === 'notes') q.push(encodeURIComponent(k) + '=' + encodeURIComponent(c[k]));
    return u + '?' + q.join('&');
  }

  function mountCal(plan) {
    var fbLink = $('[data-cal-fallback] a', bk);
    if (fbLink) fbLink.href = fallbackHref(plan);
    if (calMounted) {
      // Already rendered: re-render so the notes carry the new answers.
      $('#tp-cal').innerHTML = '';
      try { window.Cal.ns.tp('inline', { elementOrSelector: '#tp-cal', calLink: CAL_LINK, config: calConfig(plan) }); } catch (e) {}
      return;
    }
    calMounted = true;
    var fallback = $('[data-cal-fallback]', bk);
    var calReady = false;
    // Cal inserts its iframe immediately, so "has an iframe" says nothing: only linkReady does.
    var timer = setTimeout(function () { if (!calReady) fallback.hidden = false; }, 8000);
    /* Cal.com embed loader (official snippet) */
    (function (C, A, L) { var p = function (a, ar) { a.q.push(ar); }; var d = C.document; C.Cal = C.Cal || function () { var cal = C.Cal; var ar = arguments; if (!cal.loaded) { cal.ns = {}; cal.q = cal.q || []; d.head.appendChild(d.createElement('script')).src = A; cal.loaded = true; } if (ar[0] === L) { var api = function () { p(api, arguments); }; var namespace = ar[1]; api.q = api.q || []; if (typeof namespace === 'string') { cal.ns[namespace] = cal.ns[namespace] || api; p(cal.ns[namespace], ar); p(cal, ['initNamespace', namespace]); } else p(cal, ar); return; } p(cal, ar); }; })(window, 'https://app.cal.com/embed/embed.js', 'init');
    var Cal = window.Cal;
    Cal('init', 'tp', { origin: 'https://app.cal.com' });
    Cal.ns.tp('inline', { elementOrSelector: '#tp-cal', calLink: CAL_LINK, config: calConfig(plan) });
    Cal.ns.tp('ui', { theme: 'light', cssVarsPerTheme: { light: { 'cal-brand': '#0A0A0A' } }, hideEventTypeDetails: true, layout: 'month_view' });
    Cal.ns.tp('on', { action: 'linkReady', callback: function () { calReady = true; clearTimeout(timer); fallback.hidden = true; } });
    Cal.ns.tp('on', { action: 'linkFailed', callback: function () { fallback.hidden = false; } });
    /* Booking = the conversion. Cal is a cross-origin iframe, so this callback is the only
       signal. V2 supersedes the old event; older embeds still emit the legacy one. */
    ['bookingSuccessfulV2', 'bookingSuccessful'].forEach(function (action) {
      Cal.ns.tp('on', {
        action: action,
        callback: function () {
          if (fired.Lead) return;
          var plan2 = suggestPlan(ans.spend);
          fbTrack('Schedule', planParams('creative-call', plan2));
          fbTrack('Lead', planParams('creative-call', plan2));
          setTimeout(function () { window.location.href = THANKS_URL; }, 700);
        }
      });
    });
  }

  // expose for debugging in the console
  window.tpCreative = { openBooking: openBooking, closeBooking: closeBooking, suggestPlan: suggestPlan };
})();
