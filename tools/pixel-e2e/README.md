# Pixel end-to-end tests (local, nothing reaches Meta)

Re-run after **any** change to `/assets/tp-pixel.js`, a Cal.com embed, or `capi/worker.js`.

Every hit to `facebook.com/tr` is intercepted in the page (sendBeacon, fetch, XHR, image)
and swallowed; a network route answers anything that slips through and the test fails if
it does. Chromium runs with a normal Chrome user agent because Meta's pixel silently drops
`HeadlessChrome/` (bot filter) — without that, no event is ever sent and the test is blind.

Needs: the site served at http://127.0.0.1:8765 (launch config `twopalms-site`) and the
`playwright` npm package (`PLAYWRIGHT=/path/to/node_modules/playwright` if not installed here).

```bash
node tools/pixel-e2e/funnel.js
```
~50 checks: every event on every public page fires once, in funnel order, with its
eventID / value / currency; reload, back, close-and-reopen; European visitors tracked
the same as US ones (no banner); popup and sticky CTA fully clickable on a phone;
Cal.com receives the same Lead/Schedule IDs as the browser.

```bash
# terminal 1 — fake Graph API that records what the Worker sends
node tools/pixel-e2e/fake-meta.js
# terminal 2 — the Worker, locally (copy capi/ to a scratch folder first so .wrangler/ stays out of the repo)
printf 'META_CAPI_TOKEN=FAKE\nCAL_WEBHOOK_SECRET=local-test-secret\nMETA_GRAPH_BASE=http://127.0.0.1:8799\n' > .dev.vars
npx wrangler dev --port 8787 --ip 127.0.0.1 --local
# terminal 3
CAPTURE=tools/pixel-e2e/captured.jsonl node tools/pixel-e2e/chain.js
```
~14 checks: browser booking → Cal metadata (parsed exactly like Cal's booker) → signed
`BOOKING_CREATED` webhook → Worker → fake Meta. Server `event_id` equals the browser
`eventID` for Lead and Schedule; email/phone/name hashed correctly; consent guard kept;
direct Cal links, bad signatures, cancellations and PINGs handled.

Not covered: a real booking on Cal.com's servers (the embed event is injected at the
exact point Cal's `embed.js` dispatches it) and the real Meta endpoint.
