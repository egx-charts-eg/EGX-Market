// EGX Market data API (Cloudflare Worker). The provider is ONE setting: env.DATA_PROVIDER = "delayed" | "egxlive".
// The paid key (env.RAPIDAPI_KEY) lives only here as a secret. The browser only ever calls GET /api/market.
// Output schema is identical for every provider, so the frontend never changes.
const UNIVERSE_URL = 'universe.json'; // bundled list of tickers with Arabic names (see tools/universe.json)

const delayed = {
  live: false,
  async quotes() {
    const cols = ['name','description','close','change','volume','Value.Traded','sector','market_cap_basic','high','low','open'];
    const j = await (await fetch('https://scanner.tradingview.com/egypt/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ columns: cols, range: [0, 500] }) })).json();
    return j.data.map(({ d }) => ({ t: d[0], p: d[2], ch: d[3], v: d[4], val: d[5], mc: d[7], h: d[8], l: d[9], o: d[10], sec: d[6], en: d[1] }));
  },
};

// RapidAPI "EGX Live": per-symbol endpoints only (GET /api/price/{symbol}); no bulk quote endpoint is documented.
// So we poll a prioritized "hot set" fast and the rest slowly, within the plan quota (see HOT_* settings).
const egxlive = {
  live: true,
  async quotes(env, ctx) {
    const H = { 'X-RapidAPI-Key': env.RAPIDAPI_KEY, 'X-RapidAPI-Host': env.RAPIDAPI_HOST || 'egx-live.p.rapidapi.com' };
    const base = `https://${H['X-RapidAPI-Host']}`;
    const prev = JSON.parse((await env.KV.get('quotes')) || '{}');
    const symbols = JSON.parse(await env.KV.get('symbols') || '[]');            // all tickers
    const hot = JSON.parse(await env.KV.get('hot') || '[]');                    // EGX30 + users' watchlists
    const budget = +env.REQ_PER_RUN || 10;                                      // requests allowed per cron tick (= rate limit x seconds)
    const order = [...new Set([...hot, ...symbols.sort((a, b) => (prev[a]?.ts || 0) - (prev[b]?.ts || 0))])].slice(0, budget);
    await Promise.all(order.map(async s => {
      const r = await fetch(`${base}/api/price/${s}`, { headers: H }); if (!r.ok) return;
      const q = await r.json(); prev[s] = { ...mapQuote(s, q), ts: Date.now() };
    }));
    await env.KV.put('quotes', JSON.stringify(prev));
    return Object.values(prev);
  },
};
// Field names follow the provider's documented "price" response (latest price, open, high, low, previous close, volume, change); confirm against a real response once the key exists.
const mapQuote = (t, q) => ({ t, p: q.price ?? q.last, o: q.open, h: q.high, l: q.low, v: q.volume, ch: q.change_pct ?? (q.prev_close ? (100 * (q.price - q.prev_close)) / q.prev_close : 0) });

import { refresh } from './combiner.mjs';
const providers = { delayed, egxlive };
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname !== '/api/market') return new Response('not found', { status: 404 });
    const cached = await env.KV.get('market'); const ttl = +env.CACHE_SECONDS || 5;
    if (cached) { const c = JSON.parse(cached); if (Date.now() - Date.parse(c.updated) < ttl * 1000) return json(c); }
    if ((env.DATA_PROVIDER || 'delayed') === 'combined') {
      // combined: delayed baseline for all stocks + live quotes for the hot set within each provider's quota (see combiner.mjs)
      const universe = JSON.parse(await env.KV.get('symbols') || '[]'), hot = JSON.parse(await env.KV.get('hot') || '[]');
      const st = JSON.parse(await env.KV.get('combiner') || '{}');
      const r = await refresh({ env, state: st, universe, hot });
      await env.KV.put('combiner', JSON.stringify(r.state));
      const body = { updated: new Date().toISOString(), delayed: r.liveCount === 0, liveCount: r.liveCount, rows: Object.entries(r.state.table).map(([t, x]) => ({ t, ...x })) };
      await env.KV.put('market', JSON.stringify(body)); return json(body);
    }
    const p = providers[env.DATA_PROVIDER || 'delayed'];
    const rows = await p.quotes(env, ctx);
    const body = { updated: new Date().toISOString(), delayed: !p.live, rows };
    await env.KV.put('market', JSON.stringify(body));
    return json(body);
  },
  async scheduled(_e, env, ctx) { /* cron during the Cairo session only (Sun-Thu 10:00-14:30): same call, refreshes KV */ },
};
const json = (o) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=3' } });
