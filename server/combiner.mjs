// EGX Market price combiner. Merges several providers into one table where EVERY stock carries
// { src, asOf }. src = "live" only when the provider's quote is fresh (<= LIVE_MAX_AGE_S); otherwise "delayed".
// Keys come only from env (Worker secrets / vault). Nothing here is hardcoded. No provider is contacted unless its key exists.

// ---- quota accounting: one ledger per provider, counts requests per rolling window --------------
export class Quota {
  constructor(limits) { this.limits = limits; this.log = []; this.coolUntil = 0; } // limits: [{ windowS, max }]
  _prune(now) { const w = Math.max(...this.limits.map(l => l.windowS)); this.log = this.log.filter(t => now - t < w * 1000); }
  remaining(now = Date.now()) { this._prune(now); return Math.min(...this.limits.map(l => l.max - this.log.filter(t => now - t < l.windowS * 1000).length)); }
  take(n, now = Date.now()) { const k = Math.max(0, Math.min(n, this.remaining(now))); for (let i = 0; i < k; i++) this.log.push(now); return k; }
  cool(sec, now = Date.now()) { this.coolUntil = now + sec * 1000; }   // after 429/5xx stop calling for a while
  ok(now = Date.now()) { return now >= this.coolUntil; }
  toJSON() { return { log: this.log, coolUntil: this.coolUntil }; }
  load(o) { if (o) { this.log = o.log || []; this.coolUntil = o.coolUntil || 0; } return this; }
}

// ---- provider adapters --------------------------------------------------------------------------
// Each adapter: { name, enabled(env), quota, perCall, fetchMany(symbols, env) -> { [ticker]: {p,ch,o,h,l,v,asOf} } }
// delayed all-stock feed: ONE call returns every stock. Free, no key. Delay about 15 min (provider's own statement).
export const tvDelayed = {
  name: 'delayed', live: false, enabled: () => true, quota: () => new Quota([{ windowS: 60, max: 6 }]), perCall: 500,
  async fetchMany(_s, _env, f = fetch, now0 = Date.now()) {
    const cols = ['name', 'close', 'change', 'volume', 'Value.Traded', 'high', 'low', 'open'];
    const r = await f('https://scanner.tradingview.com/egypt/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ columns: cols, range: [0, 500] }) });
    if (!r.ok) throw Object.assign(new Error('delayed ' + r.status), { status: r.status });
    const j = await r.json(), out = {}, now = now0;
    for (const { d } of j.data) out[d[0]] = { p: d[1], ch: d[2], v: d[3], val: d[4], h: d[5], l: d[6], o: d[7], asOf: now - 15 * 60 * 1000 }; // honest: about 15 min old
    return out;
  },
};
// RapidAPI EGX Live, Basic plan: 1000 req/hour (verified on its pricing page); one request per symbol.
export const egxLive = {
  name: 'egxlive', live: true, enabled: (env) => !!env.RAPIDAPI_KEY, perCall: 1,
  quota: (env) => new Quota([{ windowS: 3600, max: +env.EGXLIVE_PER_HOUR || 900 }, { windowS: 1, max: +env.EGXLIVE_PER_SEC || 20 }]), // keep 10% margin under the cap
  async fetchMany(symbols, env, f = fetch, now0 = Date.now()) {
    const host = env.RAPIDAPI_HOST || 'egx-live.p.rapidapi.com', H = { 'X-RapidAPI-Key': env.RAPIDAPI_KEY, 'X-RapidAPI-Host': host }, out = {};
    await Promise.all(symbols.map(async s => {
      const r = await f(`https://${host}/api/price/${s}`, { headers: H });
      if (r.status === 429 || r.status >= 500) throw Object.assign(new Error('egxlive ' + r.status), { status: r.status });
      if (!r.ok) return; const q = await r.json();
      // field names follow the vendor's documented price object; verify against a real response when the key exists
      const p = q.price ?? q.last; if (p == null) return;
      out[s] = { p, o: q.open, h: q.high, l: q.low, v: q.volume, ch: q.change_pct ?? (q.prev_close ? 100 * (p - q.prev_close) / q.prev_close : undefined), asOf: q.timestamp ? Date.parse(q.timestamp) || now0 : now0 };
    }));
    return out;
  },
};
// Mansa free: documented freshness target is 30 minutes, so it is NEVER labelled live. Optional cross-check/fallback only.
// One request returns up to 200 stocks (limit cap), so all of EGX is 2 requests. Free: 100 req/day.
export const mansa = {
  name: 'mansa', live: false, enabled: (env) => !!env.MANSA_KEY && env.MANSA_ENABLED === '1', perCall: 200,
  quota: (env) => new Quota([{ windowS: 86400, max: +env.MANSA_PER_DAY || 80 }]),
  async fetchMany(_s, env, f = fetch, now0 = Date.now()) {
    const out = {}; const now = now0;
    for (const off of [0, 200]) {
      const r = await f(`https://mansaapi.com/api/v1/markets/exchanges/EGX/stocks?limit=200&offset=${off}`, { headers: { Authorization: `Bearer ${env.MANSA_KEY}` } });
      if (r.status === 429 || r.status >= 500) throw Object.assign(new Error('mansa ' + r.status), { status: r.status });
      if (!r.ok) return out; const j = await r.json();
      for (const x of j.data || j.stocks || []) { const t = x.ticker || x.symbol; if (t) out[t] = { p: x.price ?? x.last_price, ch: x.change_percent ?? x.change_pct, v: x.volume, asOf: now - 30 * 60 * 1000 }; } // shape to confirm with a real response
    }
    return out;
  },
};

// ---- the combiner -------------------------------------------------------------------------------
// state: { table: {ticker: row}, quotas: {name: Quota JSON}, lastLive: {ticker: ts}, errors: {...} }
export async function refresh({ env, state, universe, hot = [], now = Date.now(), f = fetch, providers = [egxLive, mansa, tvDelayed] }) {
  const LIVE_MAX_AGE_S = +env.LIVE_MAX_AGE_S || 180;
  const table = { ...(state.table || {}) }, quotas = {}, report = {};
  for (const p of providers) quotas[p.name] = p.quota(env).load(state.quotas?.[p.name]);
  // 1) all-stock baseline, one call (delayed). If it fails, keep previous rows (they keep their own asOf, so they age honestly).
  // 2) per-symbol live provider: spend this tick's quota on hot symbols first, then the stalest of the rest.
  const live = providers.find(p => p.live && p.enabled(env));
  const order = (hot) => { const seen = new Set(); return [...hot, ...[...universe].sort((a, b) => (table[a]?.liveAt || 0) - (table[b]?.liveAt || 0))].filter(t => !seen.has(t) && seen.add(t)); };
  for (const p of providers) {
    if (!p.enabled(env)) { report[p.name] = 'off (no key)'; continue; }
    const q = quotas[p.name];
    if (!q.ok(now)) { report[p.name] = 'cooling down'; continue; }
    const calls = p.perCall === 1 ? q.take(+env.REQ_PER_RUN || 15, now) : q.take(1, now);
    if (!calls) { report[p.name] = 'quota used'; continue; }
    try {
      const got = await p.fetchMany(p.perCall === 1 ? order(hot).slice(0, calls) : [], env, f, now);
      for (const [t, r] of Object.entries(got)) {
        const prev = table[t] || {};
        if (p.live) table[t] = { ...prev, ...r, liveAt: r.asOf, src: 'live' };
        else if (!prev.liveAt || now - prev.liveAt > LIVE_MAX_AGE_S * 1000) table[t] = { ...prev, ...r, src: 'delayed' }; // never overwrite a fresh live quote with a delayed one
        else table[t] = { ...prev, h: prev.h, l: prev.l };
      }
      report[p.name] = `ok ${Object.keys(got).length} rows, ${calls} calls`;
    } catch (e) { q.cool(e.status === 429 ? 300 : 60, now); report[p.name] = 'error ' + e.message + ' (cooling)'; }
  }
  // 3) label every row at read time: live only if fresh, else delayed with its age
  for (const t of Object.keys(table)) { const r = table[t]; const age = (now - (r.asOf || 0)) / 1000; table[t] = { ...r, src: r.liveAt && now - r.liveAt <= LIVE_MAX_AGE_S * 1000 ? 'live' : 'delayed', age: Math.round(age) }; }
  const liveCount = Object.values(table).filter(r => r.src === 'live').length;
  return { state: { table, quotas: Object.fromEntries(Object.entries(quotas).map(([k, v]) => [k, v.toJSON()])) }, liveCount, report };
}
