# EGX-Market (app brand: EGX Market - TradinGo)
Egyptian Exchange app: market, opportunities (rule-based price screen, not advice), charts, watchlist, trades, alerts. Arabic/English, installable.

Prices from the free feed are delayed about 15 minutes and each stock says so. Live quotes for a short hot list need a server (see server/) and a key kept as a secret, never in this repo.

Build: `npm ci && node tools/fetch-market.mjs && node tools/fetch-history.mjs && node tools/scan.mjs && npm run build`.
Pages: Settings > Pages > Source: GitHub Actions. Runs on a schedule during the Cairo session.
