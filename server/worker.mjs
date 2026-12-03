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


// Partner relay (owner OK relayed by our user): ONE server-side fetch of the partner's public /api/market/overview, cached for all users.
// Never exposes keys (none are used). Fails soft: any error, bad row or END_OF_DAY status falls back to the delayed feed.
const RELAY_BASE = 'https://eg-borsa.ai.studio';
const relay = {
  live: true,
  async quotes(env) {
    if (env.RELAY_ENABLED === '0') throw new Error('relay off');
    const r = await fetch(`${env.RELAY_BASE || RELAY_BASE}/api/market/overview`, { headers: { 'user-agent': 'EGX-Market-TradinGo/1.0 (server cache, 1 fetch/min)', accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('relay HTTP ' + r.status);
    const j = await r.json(); const asOf = Date.now();
    relay.lastIdx = (j.indices || []).filter(i => i && i.value > 0).map(i => ({ t: i.symbol, name: IDX_NAME[i.symbol] || i.symbol, p: i.value, ch: i.changePercent }));
    const rows = (j.quotes || []).filter(q => q.instrumentType === 'stock' && q.validity === 'VALID' && q.price > 0 && q.previousClose > 0 && Math.abs(q.price / q.previousClose - 1) <= 0.105)
      .map(q => ({ t: q.symbol, p: q.price, ch: q.changePercent, v: q.volume, val: q.turnoverEgp, mc: q.marketCapEgp, h: q.high, l: q.low, o: q.open, en: q.nameEn, ar: q.nameAr, secAr: q.sectorAr, src: 'relay', asOf, status: q.dataStatus }));
    if (rows.length < 100) throw new Error('relay too few rows');
    relay.live = rows.some(r => r.status && r.status !== 'END_OF_DAY');   // closed market = not live, so the UI shows the right label
    return rows;
  },
};
// Indices in the same shape as the static data/market.json ({t, name, p, ch}) so the app never sees a different schema.
const IDX_NAME = { EGX30: 'EGX30', EGX70EWI: 'EGX70 EWI', EGX100EWI: 'EGX100 EWI', SHARIAH: 'EGX33 Shariah', EGX30CAPPED: 'EGX30 Capped', 'EGX35-LV': 'EGX35 LV', TAMAYUZ: 'Tamayuz' };
async function tvIndices() {
  const j = await (await fetch('https://scanner.tradingview.com/egypt/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ symbols: { tickers: ['EGX:EGX30', 'EGX:EGX70EWI', 'EGX:EGX100EWI', 'EGX:EGX33'] }, columns: ['name', 'description', 'close', 'change'] }), signal: AbortSignal.timeout(8000) })).json();
  return j.data.map(({ d }) => ({ t: d[0], name: d[1], p: d[2], ch: d[3] }));
}
const PASS = { investors: 'investor-stats', news: 'live-news', setups: 'daily-setups', tomorrow: 'tomorrow-ideas' };
import { refresh } from './combiner.mjs';
import { aiRoute } from './ai.mjs';
const providers = { delayed, egxlive, relay };
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const ai = await aiRoute(req, env, url); if (ai) return ai;
    const m = url.pathname.match(/^\/api\/relay\/(investors|news|setups|tomorrow)$/);
    if (m) { // cached passthrough of the partner's read endpoints: one fetch per TTL for all users
      const key = 'relay:' + m[1], hit = await env.KV.get(key), ttl = m[1] === 'news' ? 120 : 300;
      if (hit) { const c = JSON.parse(hit); if (Date.now() - Date.parse(c.fetchedAt) < ttl * 1000) return json(c); }
      try { const r = await fetch(`${env.RELAY_BASE || RELAY_BASE}/api/market/${PASS[m[1]]}`, { headers: { 'user-agent': 'EGX-Market-TradinGo/1.0' }, signal: AbortSignal.timeout(8000) }); if (!r.ok) throw 0; const b = { fetchedAt: new Date().toISOString(), data: await r.json() }; await env.KV.put(key, JSON.stringify(b)); return json(b); }
      catch { return hit ? json(JSON.parse(hit)) : new Response('unavailable', { status: 502 }); }
    }
    if (url.pathname !== '/api/market') return new Response('not found', { status: 404 });
    const cached = await env.KV.get('market'); const ttl = +env.CACHE_SECONDS || 5;
    if (cached) { const c = JSON.parse(cached); if (Date.now() - Date.parse(c.updated) < ttl * 1000) return json(c); }
    if ((env.DATA_PROVIDER || 'delayed') === 'combined') {
      // combined: delayed baseline for all stocks + live quotes for the hot set within each provider's quota (see combiner.mjs)
      const universe = JSON.parse(await env.KV.get('symbols') || '[]'), hot = JSON.parse(await env.KV.get('hot') || '[]');
      const st = JSON.parse(await env.KV.get('combiner') || '{}');
      const r = await refresh({ env, state: st, universe, hot });
      await env.KV.put('combiner', JSON.stringify(r.state));
      let indices = []; try { indices = await tvIndices(); } catch {}
      const body = { updated: new Date().toISOString(), delayed: r.liveCount === 0, liveCount: r.liveCount, indices, rows: Object.entries(r.state.table).map(([t, x]) => ({ t, ...x })) };
      await env.KV.put('market', JSON.stringify(body)); return json(body);
    }
    let p = providers[env.DATA_PROVIDER || 'delayed'], rows;
    try { rows = await p.quotes(env, ctx); } catch { p = delayed; rows = await p.quotes(env, ctx); }   // fallback to the delayed feed
    let indices = p === relay && relay.lastIdx?.length ? relay.lastIdx : [];
    if (!indices.length) { try { indices = await tvIndices(); } catch { indices = []; } }
    const body = { updated: new Date().toISOString(), delayed: !p.live, indices, rows };
    await env.KV.put('market', JSON.stringify(body));
    return json(body);
  },
  async scheduled(_e, env, ctx) { /* cron during the Cairo session only (Sun-Thu 10:00-14:30): same call, refreshes KV */ },
};
const json = (o) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=3' } });
