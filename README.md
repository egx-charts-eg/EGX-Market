# EGX-Market (app brand: EGX Market - TradinGo)
Egyptian Exchange app: market, opportunities (rule-based price screen, not advice), charts, watchlist, trades, alerts. Arabic/English, installable.

Prices from the free feed are delayed about 15 minutes and each stock says so. Live quotes for a short hot list need a server (see server/) and a key kept as a secret, never in this repo.

Build: `npm ci && node tools/fetch-market.mjs && node tools/fetch-history.mjs && node tools/scan.mjs && npm run build`.
Pages: Settings > Pages > Source: GitHub Actions. Runs on a schedule during the Cairo session.

## Partner relay (optional)
- tools/fetch-relay.mjs: gentle snapshot (4 GETs per run) of the partner's public read endpoints for Investors / News / Today setups / Tomorrow ideas. Fail-soft.
- server/worker.mjs: provider `relay` (one cached fetch for all users, validated rows, fallback to the delayed feed) and /api/relay/* cached passthrough. Off-switch: RELAY_ENABLED=0.
- Guide: docs/CLOUDFLARE-GUIDE-AR.md
