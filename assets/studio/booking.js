(() => {
  'use strict';
  const booking = document.querySelector('#booking');
  if (!booking.showModal) return;
  let initialized = false;
  function setup() {
    /* Cal.com inline embed */
    (function (C, A, L) { let p = function (a, ar) { a.q.push(ar); }; let d = C.document; C.Cal = C.Cal || function () { let cal = C.Cal; let ar = arguments; if (!cal.loaded) { cal.ns = {}; cal.q = cal.q || []; d.head.appendChild(d.createElement("script")).src = A; cal.loaded = true; } if (ar[0] === L) { const api = function () { p(api, arguments); }; const namespace = ar[1]; api.q = api.q || []; if (typeof namespace === "string") { cal.ns[namespace] = cal.ns[namespace] || api; p(cal.ns[namespace], ar); p(cal, ["initNamespace", namespace]); } else p(cal, ar); return; } p(cal, ar); }; })(window, "https://app.cal.com/embed/embed.js", "init");
    Cal("init", "15min", { origin: "https://app.cal.com" });
    Cal.config = Cal.config || {};
    Cal.config.forwardQueryParams = true;
    function calConfig() {
      var c = { layout: "month_view", useSlotsViewOnSmallScreen: "true" };
      if (window.tpPixel) { var m = window.tpPixel.calMetadata({ tp_page: 'home' }); for (var k in m) c[k] = m[k]; }
      return c;
    }
    Cal.ns["15min"]("inline", { elementOrSelector: "#my-cal-inline-15min", config: calConfig(), calLink: "aitor-truji/15min" });

    Cal.ns["15min"]("ui", { theme: "light", hideEventTypeDetails: false, layout: "month_view" });

    /* Meta pixel — conversion events.
       Pixel and event IDs live in /assets/tp-pixel.js; this fires the funnel.
       The Lead/Schedule IDs also travel to Cal.com (metadata above), so the
       server-side copy from /capi/ deduplicates against these browser events. */
    function fbTrack(name, params) {
      if (window.tpPixel) window.tpPixel.track(name, params);
    }

    /* Booking completed — the money event. Cal renders in a cross-origin iframe,
       so the pixel can only see a booking through Cal's own embed events.
       bookingSuccessfulV2 supersedes bookingSuccessful; older embed builds still
       emit the latter, so listen to both and let fbTrack dedupe. */
    ['bookingSuccessfulV2', 'bookingSuccessful'].forEach(function (action) {
      Cal.ns["15min"]('on', {
        action: action,
        callback: function () {
          fbTrack('Schedule', { content_name: '15min intro call' });
          fbTrack('Lead', { content_name: '15min intro call' });
        }
      });
    });

    /* Reached the calendar */
    var calEl = document.getElementById('my-cal-inline-15min');
    if (calEl && 'IntersectionObserver' in window) {
      var co = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          co.unobserve(e.target);
          fbTrack('ViewContent', { content_name: 'booking calendar' });
        });
      }, { threshold: 0.2 });
      co.observe(calEl);
    }

  }
  function openCalendar() {
    if (booking.open) return;
    document.querySelector('dialog[open]')?.close();
    booking.showModal();
    document.querySelectorAll('video').forEach(v => v.pause());
    if (!initialized) {
      initialized = true;
      setup();
    }
  }
  document.addEventListener('click', event => {
    const link = event.target.closest('a.cta[href="https://cal.com/aitor-truji/15min"]');
    if (!link || event.defaultPrevented) return;
    window.tpPixel?.track('InitiateCheckout', { content_name: link.textContent.trim() });
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openCalendar();
  });
  // Retain booking deep links from the previous homepage.
  function deepLink() {
    if (location.hash === '#call' || location.hash === '#book') openCalendar();
  }
  window.addEventListener('hashchange', deepLink);
  deepLink();
})();
