(function () {
  'use strict';
  var S = window.STATICS;
  if (!S) return;

  var root = document.documentElement;
  function $(sel, scope) { return (scope || document).querySelector(sel); }
  function $$(sel, scope) { return Array.prototype.slice.call((scope || document).querySelectorAll(sel)); }
  var state = S.state || { plan: '25', a: '', v: 'A' };
  var heroPlan = state.plan;
  var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function off() { return root.getAttribute('data-motion') === 'off'; }
  function calm() { return mqReduce.matches || off(); }
  var EASE_OUT = 'cubic-bezier(0.23,1,0.32,1)';
  var query; try { query = new URLSearchParams(location.search); } catch (e) { query = null; }

  function track(name, params, custom) {
    try { if (window.tpPixel && typeof window.tpPixel.track === 'function') window.tpPixel.track(name, params || {}, !!custom); } catch (e) {}
  }

  function fadeImgs(scope) {
    $$('img[loading="lazy"]', scope).forEach(function (img) {
      if (img.classList.contains('is-in')) return;
      var done = function () { img.classList.add('is-in'); };
      if (img.complete) { img.classList.add('is-cached'); done(); } else { img.addEventListener('load', done, { once: true }); img.addEventListener('error', done, { once: true }); }
    });
  }
  fadeImgs(document);

  function swapText(el, text) {
    if (!el || el.textContent === text) { if (el) el._next = text; return; }
    if (calm() || !el.hasAttribute('data-swap') || !el.offsetParent) { el.textContent = text; return; }
    el._next = text;
    if (el._busy) return;
    el._busy = true;
    el.setAttribute('data-swapping', '');
    setTimeout(function () { el.textContent = el._next; el.removeAttribute('data-swapping'); el._busy = false; }, 80);
  }

  function money(n) { return '$' + n.toLocaleString('en-US'); }
  function setPlan(plan, source) {
    plan = String(plan);
    var p = S.PLANS[plan]; if (!p) return;
    var changed = state.plan !== plan;

    state.plan = plan;
    if (changed) S.renderHero(plan);
    if (S.refreshGallery) S.refreshGallery();
    $$('[data-concepts]').forEach(el => { el.textContent = p.concepts; });
    $$('[data-unit]').forEach(el => { el.textContent = '$' + (p.price / p.n).toFixed(2); });
    $$('[data-n]').forEach(function (el) { if (!el.closest('.hero')) el.textContent = p.n; });
    $$('[data-price]').forEach(function (el) { swapText(el, money(p.price)); });
    $$('[data-plan-name]').forEach(function (el) { swapText(el, p.name); });
    $$('a[data-buy]').forEach(function (a) {
      var own = a.getAttribute('data-plan') || plan;
      a.href = 'mailto:tor@twopalms.studio?subject=Statics%20' + own;
    });
    $$('input[name="planpick"], input[name="plan"]').forEach(function (r) { r.checked = r.value === plan; });
    $$('.seg').forEach(syncSeg);
    renderSheet();
    renderDates();
    if (changed && source === 'pricing') swapIn();
    if (changed && source) track('PlanSelect', { plan: plan, source: source }, true);
  }
  function syncSeg(seg) {
    var inputs = $$('input', seg);
    inputs.forEach(function (r, i) { if (r.checked) seg.style.setProperty('--idx', i); });
  }

  function renderDates() {
    const marker = $('[data-guarantee-open]');
    if (marker) {
      marker.textContent = 'Claim after delivery, before the day-7 charge.';
      marker.hidden = false;
    }
  }
  var dlg = $('#sheet');
  var form = $('[data-sheet-form]');
  var canDialog = !!(dlg && typeof dlg.showModal === 'function' && form);
  var lastFocus = null, closing = false;
  var sheetBody = dlg ? $('.sheet-body', dlg) : null;
  const fields = $('[data-brief-fields]', form);
  const review = $('[data-review-fields]', form);
  const done = $('[data-complete]', form);
  let draftToken = '', saving = false, order = null, leaving = false;
  const consent = form ? form.elements.consent : null;
  const requestTerms = form ? $('[data-sheet="terms"]', form).innerHTML : '';
  const spendPlan = { new:'25', under30:'25', mid:'50', high:'100', scale:'100' };
  function syncMore() {
    if (sheetBody && form) form.classList.toggle('has-more', sheetBody.scrollHeight - sheetBody.scrollTop - sheetBody.clientHeight > 12);
  }
  function renderSheet() {
    if (!form || form.dataset.mode !== 'review') return;
    const p = S.PLANS[state.plan], price = money(p.price);
    function set(key, text) { swapText($('[data-sheet="' + key + '"]', form), text); }
    set('today', price + ' for week 1');
    set('items', p.n + ' ads · ' + (p.n * 2) + ' image files, plus copy.');
    set('first', 'First delivery within 48 hours');
    set('due', 'The clock starts when payment is confirmed.');
    set('time', 'Day 7 · ' + money(p.price * 3) + ' for weeks 2–4');
    set('then', 'From day 28, ' + money(p.price * 4) + ' every 28 days. Cancel before any charge to stop it.');
    const band = form.elements.spend_band.value;
    const target = spendPlan[band];
    const other = S.PLANS[target];
    const rec = $('[data-rec]',form);
    const switchBtn = $('[data-switch-pack]',form);
    $$('label.pack', form).forEach(label => {
      label.toggleAttribute('data-recommended',label.htmlFor === 'sp-' + target && band !== 'new');
    });
    rec.hidden = !other || target === state.plan && band !== 'new';
    switchBtn.hidden = target === state.plan || band === 'new';
    if (other) {
      $('[data-rec-message]', form).textContent = band === 'new'
        ? 'Statics is designed for brands already running Meta ads. The first-week guarantee requires active ads.'
        : 'For your monthly spend, we recommend ' + other.n + ' ads (' + other.concepts + ' concepts) a week.';
      switchBtn.textContent = 'Switch to ' + other.n + ' ads · ' + money(other.price) + '/week';
    }
    renderOrder();
    if (dlg && dlg.open) syncMore();
  }
  function renderOrder() {
    const o = order && order.plans[state.plan], box = $('[data-sheet="terms"]', form), pay = $('.btn-pay', form);
    $$('[data-request-only]', form).forEach(el => { el.hidden = !!o; });
    $$('[data-pay-only]', form).forEach(el => { el.hidden = !o; });
    consent.disabled = !o;
    if (consent.dataset.plan !== state.plan) { consent.checked = false; consent.dataset.plan = state.plan; }
    if (o) {
      box.replaceChildren(...o.terms.split('\n\n').map(text => {
        const el = document.createElement('p');
        el.textContent = text;
        return el;
      }));
      $('[data-consent-text]', form).textContent = o.consent;
      pay.textContent = leaving ? 'Opening checkout…' : o.button;
    } else {
      box.innerHTML = requestTerms;
      pay.textContent = 'Request ' + S.PLANS[state.plan].n + ' ads a week';
    }
    pay.disabled = saving || leaving || form.dataset.mode !== 'review' || !!o && !consent.checked;
  }
  function tracking() {
    const out = {};
    let kept = {};
    try { kept = JSON.parse(sessionStorage.getItem('statics_trk') || '{}') || {}; } catch {}
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid'].forEach(k => {
      const v = query && query.get(k) || kept[k];
      if (typeof v === 'string' && v) out[k] = v.slice(0, 300);
    });
    try { sessionStorage.setItem('statics_trk', JSON.stringify(out)); } catch {}
    try { const x = localStorage.getItem('tp_xid'); if (x) out.xid = x.slice(0, 80); } catch {}
    return out;
  }
  function checkout() {
    const p = S.PLANS[state.plan], o = order.plans[state.plan];
    const post = document.createElement('form');
    post.method = 'post';
    post.action = order.action;
    post.hidden = true;
    let tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch {}
    const values = Object.assign(tracking(), { lead_token: draftToken, plan: state.plan, a: state.a || '', tz: tz,
      consent: '1', terms_version: order.terms_version, terms_text: o.terms });
    Object.keys(values).forEach(k => {
      const i = document.createElement('input');
      i.type = 'hidden'; i.name = k; i.value = values[k];
      post.append(i);
    });
    document.body.append(post);
    leaving = true;
    renderOrder();
    track('InitiateCheckout', { value: p.price, currency: 'USD', content_ids: [p.id], content_type: 'product' });
    post.submit();
  }
  function sheetMode(mode) {
    const isBrief = mode === 'brief', isReview = mode === 'review';
    form.dataset.mode = mode;
    $('.pack-terms', form).open = false;
    $('#sheet-title').textContent = isBrief ? 'Your brief' : isReview ? 'Choose your pack' : 'Brief received';
    $('[data-sheet-count]').textContent = isBrief ? '1 / 2' : isReview ? '2 / 2' : '';
    fields.hidden = fields.disabled = !isBrief;
    review.hidden = review.disabled = !isReview;
    done.hidden = isBrief || isReview;
    $('[data-brief-foot]').hidden = !isBrief;
    $('[data-review-foot]').hidden = !isReview;
    $('[data-save-brief]', form).disabled = !isBrief;
    $$('[role="alert"]',form).forEach(el => { el.hidden = true; });
    if (isReview) {
      $('[data-recap-product]').textContent = form.elements.product.value.trim();
      $('[data-recap-store]').textContent = form.elements.site_url.value.trim() + ' · ' + form.elements.email.value.trim();
    }
    if (dlg.open) $('#sheet-title').focus({ preventScroll:true });
    form.scrollTop = sheetBody.scrollTop = 0;
    renderSheet();
    if (dlg.open) syncMore();
  }
  var closeT = 0;
  function openSheet(plan, position, instant) {
    if (!canDialog) return;
    if (!dlg.open || closing) {
      if (form.dataset.mode === 'done') { form.reset(); draftToken = ''; order = null; sheetMode('brief'); }
      else sheetMode(form.dataset.mode);
    }
    if (closing) {
      closing = false; clearTimeout(closeT); dlg.removeEventListener('transitionend', onClosed);
      if (plan) setPlan(plan, position === 'card' ? 'card' : null);
      dlg.classList.add('is-open'); return;
    }
    if (dlg.open) return;
    if (plan) setPlan(plan, position === 'card' ? 'card' : null);
    lastFocus = document.activeElement;
    dlg.classList.toggle('no-anim', !!instant || off());
    dlg.showModal();
    root.classList.add('sheet-open');
    if (sheetBody) sheetBody.scrollTop = 0;
    syncMore();
    if (instant || off()) dlg.classList.add('is-open');
    else requestAnimationFrame(function () { requestAnimationFrame(function () { dlg.classList.add('is-open'); }); });
    syncBar();
    track('SheetOpen', { position: position || '', plan: state.plan }, true);
  }
  function finishClose() {
    if (!closing) return;
    closing = false; clearTimeout(closeT); dlg.removeEventListener('transitionend', onClosed);
    dlg.close();
    dlg.classList.remove('no-anim');
    root.classList.remove('sheet-open');
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus({ preventScroll: true }); } catch (e) {} }
    syncBar();
  }
  function onClosed(e) { if (e.target === form) finishClose(); }
  function closeSheet(reason) {
    if (!canDialog || !dlg.open || closing) return;
    closing = true;
    var quick = off() || dlg.classList.contains('no-anim');
    dlg.classList.remove('is-open');
    if (quick) finishClose();
    else { dlg.addEventListener('transitionend', onClosed); closeT = setTimeout(finishClose, 300); }
    track('SheetClose', { reason: reason || '', plan: state.plan }, true);
  }

  function initSheet() {
    if (!form) return;
    const back = query && query.get('sheet') === '1';
    var endMark = $('[data-sheet-end]', form);
    if (endMark && sheetBody && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { if (dlg.open) form.classList.toggle('has-more', !es[es.length - 1].isIntersecting); }, { root: sheetBody }).observe(endMark);
    }

    $$('input[name="plan"]', form).forEach(function (r) {
      r.addEventListener('change', function () { setPlan(r.value, 'sheet'); track('SheetPlanChange', { plan: r.value }, true); });
    });

    $('[data-edit-brief]').addEventListener('click', () => sheetMode('brief'));
    $('[data-switch-pack]', form).addEventListener('click', () => {
      const target = spendPlan[form.elements.spend_band.value];
      if (target) {
        setPlan(target, 'sheet');
        $('#sp-' + target).focus({ preventScroll: true });
      }
    });
    consent.addEventListener('change', renderOrder);
    window.addEventListener('pageshow', () => { if (leaving) { leaving = false; renderOrder(); } });
    tracking();
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (saving || leaving || form.dataset.mode === 'done') return;
      if (form.dataset.mode === 'review' && order) { if (consent.checked) checkout(); return; }
      const first = form.dataset.mode === 'brief';
      const data = new URLSearchParams();
      for (const field of ['email','site_url','product','assets_url','notes','spend_band']) {
        data.set(field, form.elements[field].value.trim());
      }
      data.set('plan', state.plan);
      data.set('a', state.a || '');
      Object.entries(tracking()).forEach(([k, v]) => data.set(k, v));
      if (draftToken) data.set('lead_token', draftToken);
      if (!first) data.set('request_pack', '1');
      try { data.set('tz', Intl.DateTimeFormat().resolvedOptions().timeZone); } catch {}
      const error = $(first ? '[data-brief-error]' : '[data-review-error]', form);
      const button = $(first ? '[data-save-brief]' : '.btn-pay', form);
      const area = first ? fields : review;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      error.hidden = true;
      saving = button.disabled = area.disabled = true;
      button.setAttribute('aria-busy','true');
      try {
        const response = await fetch(S.LEADS_URL, {
          method: 'POST', body: data, credentials: 'omit', referrerPolicy: 'origin',
          signal: controller.signal, cache: 'no-store'
        });
        const result = await response.json();
        if (!response.ok || !result.lead_token) {
          if (result.field === 'lead_token') { draftToken = ''; sheetMode('brief'); }
          const target = form.dataset.mode === 'brief' ? $('[data-brief-error]',form) : error;
          target.textContent = result.error || 'Please check your details and try again.';
          target.hidden = false;
          return;
        }
        draftToken = result.lead_token;
        order = result.order && result.order.plans && result.order.plans[state.plan] ? result.order : null;
        if (first) {
          sheetMode('review');
        } else {
          $('[data-address]',done).textContent = data.get('email');
          $('[data-result-pack]',done).textContent = data.get('plan') + ' ads a week';
          track('BriefRequested', { plan: data.get('plan') }, true);
          sheetMode('done');
        }
      } catch {
        error.replaceChildren('We couldn’t save that. Try again or email ');
        const a = document.createElement('a');
        a.className = 'link';
        a.href = 'mailto:tor@twopalms.studio';
        a.textContent = 'tor@twopalms.studio';
        error.append(a, '.');
        error.hidden = false;
      } finally {
        clearTimeout(timeout);
        button.removeAttribute('aria-busy');
        area.disabled = area.hidden;
        button.disabled = area.hidden;
        saving = false;
        renderOrder();
      }
    });
    if (!canDialog) return;
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); closeSheet('esc'); });
    $$('[data-close]', dlg).forEach(function (el) { el.addEventListener('click', function () { closeSheet(el.classList.contains('scrim') ? 'scrim' : 'x'); }); });

    document.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('a[data-buy]') : null;
      if (!a) return;
      var plan = a.getAttribute('data-plan') || state.plan;
      var pos = a.getAttribute('data-buy');
      track('ClickOrder', { position: pos, plan: plan }, true);
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
      e.preventDefault();
      openSheet(plan, pos);
    });

    if (back) openSheet(state.plan, 'link', true);
    initSheetDrag();
  }

  var bar = $('[data-bar]');
  var heroGone = false, hiders = [], barFirst = true;
  function syncBar() {
    if (!bar) return;
    var on = heroGone && hiders.length === 0 && !(dlg && dlg.open && !closing);
    if (on && barFirst && window.performance && performance.now() < 1500) bar.classList.add('is-late');
    if (on) barFirst = false; else bar.classList.remove('is-late');
    bar.classList.toggle('is-on', on);
    bar.setAttribute('aria-hidden', on ? 'false' : 'true');
    $$('a', bar).forEach(function (a) { a.tabIndex = on ? 0 : -1; });
  }
  function initBar() {
    if (!bar || !('IntersectionObserver' in window)) return;
    if (!S.DOCK) root.setAttribute('data-dock', 'off');
    var cta = $('.hero .btn-buy');
    if (cta) new IntersectionObserver(function (es) {
      es.forEach(function (en) { heroGone = !en.isIntersecting; });
      syncBar();
    }).observe(cta);
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        var i = hiders.indexOf(en.target);
        if (en.isIntersecting && i < 0) hiders.push(en.target);
        if (!en.isIntersecting && i >= 0) hiders.splice(i, 1);
      });
      syncBar();
    }, { rootMargin: '0px 0px -96px 0px' });
    $$('[data-hide-bar]').forEach(function (el) { io.observe(el); });
  }

  const asset = (id, suffix = '') => 'assets/work/' + id + suffix + '.webp';
  const wrap = (n, length) => (n % length + length) % length;
  const pad = n => String(n).padStart(2, '0');
  const batch = S.DROP.flatMap((group, c) =>
    group.v.map(([id, textKey], v) => ({ id, textKey, idea: group.name, c, v })));
  let selected = 0;

  function showAd(index) {
    selected = wrap(index, batch.length);
    const {id, textKey, idea, c, v} = batch[selected];
    $('[data-version]').textContent = 'HiStrips · Idea ' + (c+1) + ' · Version ' + (v+1);
    $('[data-idea]').textContent = idea;
    $('[data-index]').textContent = pad(selected+1) + ' / ' + batch.length;
    $$('.tile').forEach((tile, i) => {
      if (i === selected) tile.setAttribute('aria-current', 'true');
      else tile.removeAttribute('aria-current');
    });
    $$('[data-zoom]').forEach(button => {
      const story = button.dataset.zoom === 'story';
      const image = $('img', button);
      if (!story) image.style.backgroundImage = 'url("' + asset(id, '-sm') + '")';
      image.src = asset(id, story ? '-story' : '');
      image.alt = idea + ', version ' + (v+1);
      button.setAttribute('aria-label', 'Enlarge ' + (story ? 'Stories' : 'Feed') + ' ad. ' + image.alt);
    });
    $('.expand-copy').setAttribute('aria-expanded', 'false');
    $('.expand-copy').textContent = 'Read full text';
    $$('[data-copytext]').forEach(el => { el.textContent = S.TEXTS[textKey][el.dataset.copytext]; });
    $$('[data-copy]').forEach(b => {
      clearTimeout(b._timer);
      b.removeAttribute('data-copied');
      swapText($('[data-swap]', b), 'Copy');
    });
  }

  function initWeek() {
    const delivery = $('#sample'), fan = $('.fan'), folder = $('.folder');
    const panes = $$('[data-pane]', delivery), album = $('#album');
    const close = $('[data-close-folder]'), all = $('[data-all]');
    const tiles = batch.map(({id, idea, c, v}, i) => {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'tile';
      tile.setAttribute('aria-label', 'Idea ' + (c+1) + ', ' + idea + ', version ' + (v+1));
      const thumb = new Image();
      thumb.alt = '';
      thumb.decoding = 'async';
      thumb.fetchPriority = 'low';
      thumb.addEventListener('error', () => { thumb.src = asset(id); }, {once:true});
      tile.append(thumb);
      tile.addEventListener('click', e => {
        showAd(i);
        change('proof', all, e);
        track('DropOpen', {concept:c+1, version:v+1}, true);
      });
      fan.append(tile);
      return tile;
    });

    let warmed = false;
    function warmAlbum() {
      if (warmed) return;
      warmed = true;
      tiles.forEach((tile, i) => { tile.firstChild.src = asset(batch[i].id, '-sm'); });
    }
    if ('IntersectionObserver' in window) {
      const nearby = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          nearby.disconnect();
          warmAlbum();
        }
      }, {rootMargin:'650px 0px'});
      nearby.observe(delivery);
    } else warmAlbum();

    let motion = [];
    function move(el, frames, duration, delay = 0) {
      const animation = el.animate(frames, {duration, easing:EASE_OUT, delay, fill:el.closest('.leaving') ? 'both' : 'backwards'});
      motion.push(animation);
      return animation;
    }
    const centre = el => {
      const rect = el.getBoundingClientRect();
      return {x:rect.left + rect.width/2, y:rect.top + rect.height/2, width:rect.width};
    };
    function change(view, focus, event) {
      const from = delivery.dataset.view;
      const animate = !calm() && event.detail > 0 && !!delivery.animate;
      motion.forEach(a => { a.onfinish = null; a.cancel(); });
      motion = [];
      const previous = panes.find(p => p.dataset.pane === from);
      const next = panes.find(p => p.dataset.pane === view);
      const opening = next === album;
      if (opening) warmAlbum();
      delivery.dataset.view = view;
      panes.forEach(pane => {
        pane.classList.remove('leaving');
        pane.hidden = pane !== next;
        pane.inert = pane.hidden;
      });
      if (animate) {
        previous.classList.add('leaving');
        previous.hidden = false;
        const target = view === 'closed' || from === 'closed' ? folder : tiles[selected];
        const pivot = centre(target);
        const points = tiles.map(centre);
        const feed = $('[data-zoom="feed"] img');
        const end = view === 'proof' && centre(feed);
        tiles.forEach((tile, i) => {
          if (view === 'proof' && i === selected) {

            move(tile, [{opacity:1},{opacity:0}], 100);
            move(feed, [
              {transform:'translate('+(pivot.x-end.x)+'px,'+(pivot.y-end.y)+'px) scale('+(pivot.width/end.width)+')'},
              {transform:'none'}
            ], 320);
            return;
          }
          const dx = pivot.x - points[i].x, dy = pivot.y - points[i].y;
          const tilt = (i % 5 - 2) * 9;
          const gather = {transform:'translate('+dx+'px,'+dy+'px) rotate('+tilt+'deg) scale(.92)', opacity:0};
          const spread = {transform:'translate('+dx*.45+'px,'+dy*.5+'px) rotate('+tilt+'deg)', opacity:1};
          const rest = {transform:'translate(0,0) rotate(0deg)', opacity:1};
          const row = Math.floor(i / 5);
          if (opening) move(tile, [gather, spread, rest], 460, 30*row);
          else move(tile, [rest, gather], 230, 10*(4-row));
        });
        move($('.album-intro'), opening ? [{opacity:0},{opacity:1}] : [{opacity:1},{opacity:0}], 160, opening ? 120 : 0);
        const fade = [{opacity:0, transform:'translateY(9px) scale(.97)'}, {opacity:1, transform:'none'}];
        const exit = opening
          ? move(previous, fade.reverse(), 180)
          : move(previous, [{opacity:1},{opacity:0}], 220, 70);
        if (view === 'proof') {
          move($('[data-zoom="story"]'), fade, 250, 60);
          move($('.proof-tools'), fade, 200, 70);
          move($('[data-zoom="feed"] span'), fade, 160, 90);
          move($('.proof-copy header'), fade, 200, 90);
          $$('.copyblock').forEach((block, i) => move(block, fade, 250, 120 + i*50));
        } else if (!opening) move(next, fade, 250, 50);
        exit.onfinish = () => {
          if (delivery.dataset.view !== view) return;
          previous.hidden = true;
          previous.classList.remove('leaving');
        };
      }
      focus.focus({preventScroll:true});
      const box = delivery.getBoundingClientRect();
      if (box.top < 0 || box.bottom > innerHeight) {
        delivery.scrollIntoView({block:box.height < innerHeight ? 'center' : 'start', behavior:animate ? 'smooth' : 'instant'});
      }
    }
    folder.addEventListener('click', e => change('album', close, e));
    close.addEventListener('click', e => change('closed', folder, e));
    all.addEventListener('click', e => change('album', tiles[selected], e));
    $$('[data-move]').forEach(b => b.addEventListener('click', () => showAd(selected + Number(b.dataset.move))));
    delivery.addEventListener('keydown', e => {
      const view = delivery.dataset.view;
      if (e.key === 'Escape' && view !== 'closed') {
        e.preventDefault();
        if (view === 'album') change('closed', folder, e);
        else change('album', tiles[selected], e);
      }
      if (view === 'album' && e.target.matches('.tile')) {
        const delta = { ArrowLeft:-1, ArrowRight:1, ArrowUp:-5, ArrowDown:5 }[e.key];
        if (!delta) return;
        e.preventDefault();
        tiles[wrap(tiles.indexOf(e.target) + delta, tiles.length)].focus();
      }
      if (view === 'proof' && ['ArrowLeft','ArrowRight'].includes(e.key)) {
        e.preventDefault();
        showAd(selected + (e.key === 'ArrowRight' ? 1 : -1));
      }
    });
    $$('[data-copy]').forEach(b => {
      const label = $('[data-swap]', b);
      b.insertAdjacentHTML('beforeend', '<svg class="ck" width="16" height="16" aria-hidden="true"><use href="#i-check"/></svg>');
      b.addEventListener('click', async () => {
        const src = $('[data-copytext="' + b.dataset.copy + '"]');
        try {
          await navigator.clipboard.writeText(src.textContent);
          b.setAttribute('data-copied', '');
          swapText(label, 'Copied');
        } catch {
          if (b.dataset.copy === 'primary') {
            $('.expand-copy').setAttribute('aria-expanded', 'true');
            $('.expand-copy').textContent = 'Show less';
          }
          const range = document.createRange();
          range.selectNodeContents(src);
          window.getSelection().removeAllRanges();
          window.getSelection().addRange(range);
          swapText(label, 'Select & copy');
        }
        clearTimeout(b._timer);
        b._timer = setTimeout(() => {
          b.removeAttribute('data-copied');
          swapText(label, 'Copy');
        }, 1800);
      });
    });
    const more = $('.expand-copy');
    more.addEventListener('click', () => {
      const expand = more.getAttribute('aria-expanded') === 'false';
      more.setAttribute('aria-expanded', expand);
      more.textContent = expand ? 'Show less' : 'Read full text';
    });
  }

  function initGallery() {
    const shelf = $('.shelf');
    const [back, forward] = $$('.browse button');
    if ('IntersectionObserver' in window) {
      const edges = new IntersectionObserver(entries => {
        for (const entry of entries) {
          const btn = entry.target === shelf.firstElementChild ? back : forward;
          btn.hidden = entry.intersectionRatio > .97;
        }
      }, {root: shelf, threshold: [0, .98, 1]});
      edges.observe(shelf.firstElementChild);
      edges.observe(shelf.lastElementChild);
    } else back.hidden = false;
    [back, forward].forEach(btn => btn.addEventListener('click', () => {
      shelf.scrollBy({left: btn.dataset.step * shelf.clientWidth * .72, behavior: calm() ? 'instant' : 'smooth'});
    }));
    const stage = $('.stage'), prints = $('.prints'), alt = $('.hero-alt');
    const viewer = $('#viewer'), video = $('video', viewer), photo = $('.viewer-body img', viewer);
    let shownVariant;
    let page = 0, index = 0, mode = '', ignoreClick = false;
    const changePage = step => {
      const count = S.WORK.length / 3;
      page = wrap(page + step, count);
      $$('.print', prints).forEach((button, i) => {
        const next = page * 3 + i, [id, name] = S.WORK[next];
        button.dataset.work = next;
        button.setAttribute('aria-label', 'Enlarge ' + name);
        const image = $('img', button);
        image.src = asset(id);
        if (!calm()) image.animate([{opacity:.35}, {opacity:1}], {duration:230});
      });
      $('.position').textContent = pad(page+1) + ' / ' + pad(count);

    };
    S.refreshGallery = () => {
      if (shownVariant === state.v) return;
      shownVariant = state.v;
      alt.replaceChildren();
      if (state.v === 'A') {
        prints.hidden = false;
        alt.hidden = true;
        return;
      }
      prints.hidden = true;
      alt.hidden = false;
      if (state.v === 'B') {
        const grid = document.createElement('div');
        grid.className = 'grid25';
        S.DROP.forEach((g, c) => g.v.forEach(([id], v) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.dataset.example = c * 5 + v;
          const im = new Image();
          im.src = asset(id, '-sm');
          im.alt = g.name + ', version ' + (v + 1);
          b.append(im);
          grid.append(b);
        }));
        alt.append(grid);
      } else {
        alt.append($$('.print', prints)[1].cloneNode(true));
      }
    };
    function pageBy(delta) {
      if (alt.hidden === false) { alt.hidden = true; prints.hidden = false; }
      changePage(delta);
    }
    $$('.showcase [data-step]').forEach(btn => btn.addEventListener('click', () => pageBy(+btn.dataset.step)));
    const render = () => {
      const isMovie = mode === 'reel' || mode === 'glow';
      video.toggleAttribute('data-client-video', mode === 'glow');
      photo.hidden = isMovie;
      video.hidden = !isMovie;
      $('.paging', viewer).hidden = isMovie || mode === 'daily';
      if (isMovie) return;
      let src, caption;
      if (mode === 'daily') {
        src = 'assets/daily.webp';
        caption = 'Daily Bio Labs · Lost Cherry';
      } else if (mode === 'work') {
        index = wrap(index, S.WORK.length);
        const [id, name] = S.WORK[index];
        src = asset(id);
        caption = name;
      } else {
        index = wrap(index, batch.length);
        const ad = batch[index];
        src = asset(ad.id, mode === 'story' ? '-story' : '');
        caption = ad.idea + ' · ' + (ad.v + 1) + '/5';
      }
      photo.src = src;
      photo.alt = caption;
      $('.paging p', viewer).textContent = caption;
    };
    function open(kind, i) {
      mode = kind;
      index = i;
      render();
      viewer.showModal();
    }
    const move = step => {
      if (!['story','feed','work'].includes(mode)) return;
      index += step;
      render();
    };
    $('.hero').addEventListener('click', event => {
      if (ignoreClick) return;
      const btn = event.target.closest('[data-work],[data-example]');
      if (!btn) return;
      if (btn.hasAttribute('data-work')) open('work', +btn.dataset.work);
      else open('feed', +btn.dataset.example);
    });
    $$('[data-zoom]').forEach(b => b.addEventListener('click', () => {
      if (!ignoreClick) open(b.dataset.zoom, selected);
    }));
    $('[data-client="daily"]').addEventListener('click', () => open('daily', 0));
    $('[data-client="glow"]').addEventListener('click', () => {
      open('glow', 0);
      video.setAttribute('aria-label','GlowDrop · Summer sale');
      video.muted = true;
      video.poster = 'assets/glowdrop.webp';
      video.src = 'assets/glowdrop.mp4';
      video.play().catch(() => {});
    });
    $('[data-reel]').addEventListener('click', e => {
      e.preventDefault();
      open('reel', 0);
      video.setAttribute('aria-label','Selected static ads, with instrumental music');
      video.removeAttribute('poster');
      video.muted = false;
      video.src = e.currentTarget.href;
      video.play().catch(() => {  });
    });
    viewer.addEventListener('close', () => {
      if ((mode === 'feed' || mode === 'story') && $('#sample').dataset.view === 'proof' && index !== selected) showAd(index);
      if (mode === 'reel' || mode === 'glow') {
        video.pause();
        video.removeAttribute('src');
        video.removeAttribute('poster');
        video.load();
      }
    });
    viewer.addEventListener('click', e => {
      if (e.target === viewer || e.target.closest('.exit')) viewer.close();
      const btn = e.target.closest('[data-step]');
      if (btn) move(+btn.dataset.step);
    });
    function keys(el, next) {
      el.addEventListener('keydown', e => {
        if (e.target === video) return;
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          next(e.key === 'ArrowRight' ? 1 : -1);
        }
      });
    }
    keys(viewer, move);
    keys($('.showcase'), pageBy);
    function swipe(el, next) {
      let start;
      el.addEventListener('pointerdown', e => {
        if (!e.isPrimary) { start = null; return; }
        start = [e.clientX, e.clientY];
        ignoreClick = false;
      });
      el.addEventListener('pointercancel', () => { start = null; });
      el.addEventListener('pointerup', e => {
        if (!start) return;
        const dx = e.clientX - start[0], dy = e.clientY - start[1];
        start = null;
        if (Math.abs(dx) < 32 || Math.abs(dx) < Math.abs(dy)) return;
        ignoreClick = true;
        setTimeout(() => { ignoreClick = false; }, 320);
        next(dx < 0 ? 1 : -1);
      });
    }
    swipe(stage, pageBy);
    swipe(photo, move);
    swipe($('.proof-pair'), step => showAd(selected + step));
  }

  function initMatrix() {
    $$('.vm').forEach(function (vm) {
      var cols = parseInt(getComputedStyle(vm).getPropertyValue('--cols'), 10) || 5, html = '';
      for (var c = 0; c < cols; c++) html += '<b style="--c:' + c + '"><i></i><i></i><i></i><i></i><i></i></b>';
      vm.innerHTML = html; vm.classList.add('is-built');
    });
  }
  function initNotes() {
    var lis = $$('.notes li'), pts = $$('.pt');
    var on = function (n) {
      lis.forEach(function (li) { li.classList.toggle('is-on', li.getAttribute('data-note') === n); });
      pts.forEach(function (p) { p.classList.toggle('is-on', p.getAttribute('data-pt') === n); });
    };
    pts.forEach(function (b) { b.addEventListener('click', function () { on(b.getAttribute('data-pt')); }); });
    lis.forEach(function (li) { li.addEventListener('click', function () { if (window.innerWidth < 1100) on(li.getAttribute('data-note')); }); });
  }
  function initLinks() {

    $$('[data-call]').forEach(function (a) { a.href = S.CALL_URL; });
    $$('[data-proof]').forEach(function (el) { if (S.PROOF) { el.textContent = S.PROOF; el.hidden = false; } else el.hidden = true; });
    if (S.RENEWAL_ANCHOR !== 'first_drop') $$('[data-d11]').forEach(function (el) { el.hidden = true; });
    $$('[data-track]').forEach(function (a) { a.addEventListener('click', function () { track(a.getAttribute('data-track'), {}, true); }); });
    $$('input[name="planpick"]').forEach(function (r) { r.addEventListener('change', function () { setPlan(r.value, 'pricing'); }); });

    $$('.seg').forEach(function (seg) {
      seg.addEventListener('keydown', function () { seg.setAttribute('data-kbd', ''); });
      seg.addEventListener('pointerdown', function () { seg.removeAttribute('data-kbd'); });
      seg.addEventListener('change', function () { syncSeg(seg); });
    });
  }

  function initReveals() {
    const elements = $$('[data-reveal]');
    if (calm() || !('IntersectionObserver' in window)) {
      elements.forEach(el => el.dataset.in = 'instant');
    } else {
      const io = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          entry.target.dataset.in = entry.boundingClientRect.top < 0 ? 'instant' : 'play';
          io.unobserve(entry.target);
        });
      }, { threshold: .15 });
      elements.forEach(el => io.observe(el));
    }
    S.motionReady = true;
  }

  var plansEl = null;
  function swapIn() {
    plansEl = plansEl || $('[data-plans]');
    if (!plansEl || off() || (window.matchMedia && window.matchMedia('(min-width:960px)').matches)) return;
    plansEl.removeAttribute('data-swap-in'); void plansEl.offsetWidth; plansEl.setAttribute('data-swap-in', '');
    clearTimeout(plansEl._t); plansEl._t = setTimeout(function () { plansEl.removeAttribute('data-swap-in'); }, 500);
  }

  function initFaq() {
    $$('details.faq, details.faq-more').forEach(function (d) {
      var sum = $('summary', d), body = sum.nextElementSibling, aH = null, aO = null;
      d.addEventListener('toggle', function () { if (d.open) track('FaqOpen', { q: d.getAttribute('data-q') || 'more' }, true); });
      if (!body || !body.animate) return;
      sum.addEventListener('click', function (e) {
        if (e.detail === 0 || calm()) return;
        e.preventDefault();
        var from = d.open ? body.getBoundingClientRect().height : 0;
        var op = d.open ? +getComputedStyle(body).opacity : 0;
        var opening = !d.open || d._closing;
        if (aH) { aH.onfinish = null; aH.cancel(); aO.cancel(); }
        d.open = true; d._closing = !opening;
        body.style.overflow = 'hidden';
        var to = opening ? body.scrollHeight : 0;
        aH = body.animate({ height: [from + 'px', to + 'px'] }, { duration: opening ? 220 : 160, easing: EASE_OUT });
        aO = body.animate({ opacity: [op, opening ? 1 : 0] }, { duration: 160, easing: EASE_OUT, fill: 'forwards' });
        aH.onfinish = function () { if (d._closing) d.open = false; d._closing = false; body.style.overflow = ''; aO.cancel(); aH = aO = null; };
      });
    });
  }

  function initSheetDrag() {
    var head = $('[data-drag]', dlg), sheet = form, scrim = $('.scrim', dlg);
    if (!head || !window.PointerEvent || !window.DOMMatrixReadOnly) return;
    var id = null, grab = 0, y = 0, h = 1, ly = 0, lt = 0, v = 0;
    var rubber = function (o) { return o * 120 * 0.55 / (120 + 0.55 * o); };
    var put = function () { sheet.style.transform = 'translate3d(0,' + y + 'px,0)'; scrim.style.opacity = String(1 - Math.max(0, y) / h); };
    head.addEventListener('pointerdown', function (e) {
      if (id !== null || closing || e.target.closest('button') || window.innerWidth >= 600 || calm()) return;
      var cur = new DOMMatrixReadOnly(getComputedStyle(sheet).transform).m42;
      id = e.pointerId; head.setPointerCapture(id);
      grab = e.clientY - cur; y = cur; h = sheet.offsetHeight || 1; ly = e.clientY; lt = e.timeStamp; v = 0;
      sheet.classList.add('is-dragging'); dlg.classList.add('is-dragging'); put();
    });
    head.addEventListener('pointermove', function (e) {
      if (e.pointerId !== id) return;
      var d = e.clientY - grab, dt = e.timeStamp - lt;
      if (dt > 0) v = (e.clientY - ly) / dt;
      ly = e.clientY; lt = e.timeStamp;
      y = d >= 0 ? d : -rubber(-d); put();
    });
    var end = function (e) {
      if (e.pointerId !== id) return;
      id = null;
      if (e.timeStamp - lt > 80) v = 0;
      sheet.classList.remove('is-dragging'); dlg.classList.remove('is-dragging');
      void sheet.offsetWidth;
      sheet.style.transform = ''; scrim.style.opacity = '';
      if (y > h * 0.25 || v > 0.11) closeSheet('drag');
    };
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);
  }

  function safe(fn) { try { fn(); } catch (e) { if (window.console) console.error('[statics]', e); } }

  safe(initLinks);
  safe(initMatrix);
  safe(initWeek);
  safe(initGallery);
  safe(initSheet);
  safe(function () { setPlan(state.plan); });
  safe(initNotes);
  safe(initBar);
  safe(initReveals);
  safe(initFaq);
  if ('IntersectionObserver' in window) $$('[data-track-view]').forEach(function (el) {
    var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { track(el.getAttribute('data-track-view'), {}, true); io.disconnect(); } }, { threshold: 0.4 });
    io.observe(el);
  });
  track('ViewContent', { content_name: 'Statics pricing', value: S.PLANS[heroPlan].price, currency: 'USD' });
})();
