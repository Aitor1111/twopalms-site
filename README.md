# twopalms.studio — brand site

Static one-pager. No build step, no dependencies: `index.html` + `styles.css` + `main.js` + `assets/`.

- **Live:** https://aitor1111.github.io/twopalms-site/
- **Design source:** claude.ai/design project `11cb29f7` → `twopalms Site.dc.html` + `twopalms Design System.dc.html`
- Booking: Cal.com inline embed (`aitor-truji/15min`)

## Deploy

Currently on **GitHub Pages** (free, auto-deploys on every push to `main`).

### Recommended final home: Cloudflare Pages (free)

Best cheap/efficient host for the agency (this site + future client sites): unlimited bandwidth, unlimited sites, preview deploys per commit, free SSL and custom domains, commercial use allowed on the free tier.

One-time setup (~5 min, needs a Cloudflare login):
1. Create account at dash.cloudflare.com → Workers & Pages → Create → Pages → Connect to Git
2. Pick `Aitor1111/twopalms-site`, no build command, output dir `/`
3. Done — every push deploys. When ready, add the custom domain `twopalms.studio` there (DNS moves to Cloudflare, also free).

GitHub Pages keeps working meanwhile; nothing breaks by adding Cloudflare later.

## Meta pixel

Pixel `1645505560339533`. **One file sets it up for every page:** `/assets/tp-pixel.js`,
loaded synchronously in each `<head>`. Never paste Meta's inline snippet into a page
as well, or PageView fires twice. Pages with it: `/`, `/creative/`, `/creative/thanks/`,
`/more-ads/`, `/more-ads/short/`, `/more-ads/thanks/`, `/privacy/`. Not on `/plan/`
(internal quote tool, noindex).

**No consent banner** (Tor's decision, 7-dic-2026): the pixel loads on every visit. Local hosts
(`localhost`, `127.0.0.1`, `*.local`, `*.test`) never send anything to Meta.

| Page | Event | Trigger | Params |
|---|---|---|---|
| all | `PageView` | load (once; no automatic PageView on `#anchor` changes) | — |
| `/creative/` | `InitiateCheckout` | booking popup opens | `content_name: creative-call`, plan + `value`/`currency: USD` if a plan card was clicked |
| `/creative/` | `ViewContent` | spend answered → calendar shown (the "qualified" step; custom conversion *TP Cualificado* uses it) | suggested plan, `value` 2900/4900/6900, `USD` |
| `/creative/` | `Schedule` + `Lead` | Cal.com booking confirmed, then redirect to `/creative/thanks/` | suggested plan, `value`, `USD` |
| `/` | `InitiateCheckout` | first click on a `#call`/`#book` CTA | `content_name`: button text |
| `/` | `ViewContent` | calendar 20% visible | `content_name: booking calendar` |
| `/` | `Schedule` + `Lead` | Cal.com booking confirmed | `content_name: 15min intro call` |
| `/more-ads/` | `InitiateCheckout` / `ViewContent` / `Schedule` + `Lead` | audit popup opens / reaches calendar / booking confirmed | `content_name: creative volume audit` |
| `/more-ads/` | `AuditDisqualified` (custom) | answers "Under $10k" | — |

Each event fires at most once per pageview and carries an `eventID`. The `Lead`/`Schedule`
IDs are created on load and passed to the Cal.com embed as `metadata[tp_lead]` /
`metadata[tp_schedule]` (plus fbp, fbc, external_id, user agent, URL, consent). Cal renders
in a cross-origin iframe, so the browser only learns of a booking through Cal's embed events
(`bookingSuccessfulV2`, with `bookingSuccessful` as fallback). If the embed or its namespace
changes, **the conversion dies silently**: re-test in Meta Test Events after any change.

**Conversions API:** `capi/` holds a Cloudflare Worker that turns Cal.com's `BOOKING_CREATED`
webhook into server-side `Schedule` + `Lead` with the same `event_id` and hashed email/phone/name.
See `capi/README.md`. **No access token in this repo — ever.** It lives only as a Worker secret.

## Pending assets

See `../ASSETS-BRIEF/` (not deployed) — hero cards, work carousel, founder portraits, SVG logos, social URLs.
