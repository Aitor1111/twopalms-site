# Meta Conversions API relay

Cal.com `BOOKING_CREATED` webhook → Cloudflare Worker (`worker.js`) → Meta CAPI
(`Schedule` + `Lead`) for pixel `1645505560339533`.

The site stays on GitHub Pages; only this Worker runs on Cloudflare (free plan).

## How the pieces fit

1. `/assets/tp-pixel.js` creates the `Lead` / `Schedule` eventIDs on page load and
   hands them to the Cal.com embed as `metadata[tp_lead]` / `metadata[tp_schedule]`,
   along with fbp, fbc, external_id, user agent and page URL.
2. On booking, the browser fires `Schedule` + `Lead` with those eventIDs.
3. Cal.com sends the webhook here; the Worker sends the same two events with the
   same `event_id`, plus the hashed email, phone and name. Meta keeps one of each.

Skipped on purpose: bookings that did not come through the site embed (no
`tp_lead`). The site has no consent banner, so every embed booking carries
`tp_consent=na`; the Worker's consent check stays as a guard.

## Setup (once)

```bash
cd capi
npx wrangler login
npx wrangler deploy
npx wrangler secret put META_CAPI_TOKEN      # Events Manager › pixel › Settings › Conversions API › Generate access token
npx wrangler secret put CAL_WEBHOOK_SECRET   # any long random string; the same one goes in Cal.com
```

Cal.com › Settings › Developer › Webhooks › New:
- Subscriber URL: `https://twopalms-capi.<your-subdomain>.workers.dev/cal`
- Trigger: **Booking created** only
- Secret: the same `CAL_WEBHOOK_SECRET`
- Payload: default (no custom template)

## Test

1. Uncomment `META_TEST_EVENT_CODE` in `wrangler.toml` with the code from
   Events Manager › Test events, `npx wrangler deploy`.
2. Book a call on https://twopalms.studio/creative/ and cancel it afterwards.
3. Test events should show `Lead` and `Schedule` twice each (Browser + Server),
   marked as deduplicated. `npx wrangler tail` shows the Worker's log line.
4. Comment the test code out again and redeploy.

Local test without Cloudflare or a real token: see `tools/pixel-e2e/README.md`
(`wrangler dev` + a fake Graph API via `META_GRAPH_BASE`, which must stay unset in production).

Never commit the token. If it leaks, revoke it in Events Manager and generate a new one.
