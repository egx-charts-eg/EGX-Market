// server/combiner.mjs
var Quota = class {
  constructor(limits) {
    this.limits = limits;
    this.log = [];
    this.coolUntil = 0;
  }
  // limits: [{ windowS, max }]
  _prune(now) {
    const w = Math.max(...this.limits.map((l) => l.windowS));
    this.log = this.log.filter((t) => now - t < w * 1e3);
  }
  remaining(now = Date.now()) {
    this._prune(now);
    return Math.min(...this.limits.map((l) => l.max - this.log.filter((t) => now - t < l.windowS * 1e3).length));
  }
  take(n, now = Date.now()) {
    const k = Math.max(0, Math.min(n, this.remaining(now)));
    for (let i = 0; i < k; i++) this.log.push(now);
    return k;
  }
  cool(sec, now = Date.now()) {
    this.coolUntil = now + sec * 1e3;
  }
  // after 429/5xx stop calling for a while
  ok(now = Date.now()) {
    return now >= this.coolUntil;
  }
  toJSON() {
    return { log: this.log, coolUntil: this.coolUntil };
  }
  load(o) {
    if (o) {
      this.log = o.log || [];
      this.coolUntil = o.coolUntil || 0;
    }
    return this;
  }
};
var tvDelayed = {
  name: "delayed",
  live: false,
  enabled: () => true,
  quota: () => new Quota([{ windowS: 60, max: 6 }]),
  perCall: 500,
  async fetchMany(_s, _env, f = fetch, now0 = Date.now()) {
    const cols = ["name", "close", "change", "volume", "Value.Traded", "high", "low", "open"];
    const r = await f("https://scanner.tradingview.com/egypt/scan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ columns: cols, range: [0, 500] }) });
    if (!r.ok) throw Object.assign(new Error("delayed " + r.status), { status: r.status });
    const j = await r.json(), out = {}, now = now0;
    for (const { d } of j.data) out[d[0]] = { p: d[1], ch: d[2], v: d[3], val: d[4], h: d[5], l: d[6], o: d[7], asOf: now - 15 * 60 * 1e3 };
    return out;
  }
};
var egxLive = {
  name: "egxlive",
  live: true,
  enabled: (env) => !!env.RAPIDAPI_KEY,
  perCall: 1,
  quota: (env) => new Quota([{ windowS: 3600, max: +env.EGXLIVE_PER_HOUR || 900 }, { windowS: 1, max: +env.EGXLIVE_PER_SEC || 20 }]),
  // keep 10% margin under the cap
  async fetchMany(symbols, env, f = fetch, now0 = Date.now()) {
    const host = env.RAPIDAPI_HOST || "egx-live.p.rapidapi.com", H = { "X-RapidAPI-Key": env.RAPIDAPI_KEY, "X-RapidAPI-Host": host }, out = {};
    await Promise.all(symbols.map(async (s) => {
      const r = await f(`https://${host}/api/price/${s}`, { headers: H });
      if (r.status === 429 || r.status >= 500) throw Object.assign(new Error("egxlive " + r.status), { status: r.status });
      if (!r.ok) return;
      const q = await r.json();
      const p = q.price ?? q.last;
      if (p == null) return;
      out[s] = { p, o: q.open, h: q.high, l: q.low, v: q.volume, ch: q.change_pct ?? (q.prev_close ? 100 * (p - q.prev_close) / q.prev_close : void 0), asOf: q.timestamp ? Date.parse(q.timestamp) || now0 : now0 };
    }));
    return out;
  }
};
var mansa = {
  name: "mansa",
  live: false,
  enabled: (env) => !!env.MANSA_KEY && env.MANSA_ENABLED === "1",
  perCall: 200,
  quota: (env) => new Quota([{ windowS: 86400, max: +env.MANSA_PER_DAY || 80 }]),
  async fetchMany(_s, env, f = fetch, now0 = Date.now()) {
    const out = {};
    const now = now0;
    for (const off of [0, 200]) {
      const r = await f(`https://mansaapi.com/api/v1/markets/exchanges/EGX/stocks?limit=200&offset=${off}`, { headers: { Authorization: `Bearer ${env.MANSA_KEY}` } });
      if (r.status === 429 || r.status >= 500) throw Object.assign(new Error("mansa " + r.status), { status: r.status });
      if (!r.ok) return out;
      const j = await r.json();
      for (const x of j.data || j.stocks || []) {
        const t = x.ticker || x.symbol;
        if (t) out[t] = { p: x.price ?? x.last_price, ch: x.change_percent ?? x.change_pct, v: x.volume, asOf: now - 30 * 60 * 1e3 };
      }
    }
    return out;
  }
};
async function refresh({ env, state, universe, hot = [], now = Date.now(), f = fetch, providers: providers2 = [egxLive, mansa, tvDelayed] }) {
  const LIVE_MAX_AGE_S = +env.LIVE_MAX_AGE_S || 180;
  const table = { ...state.table || {} }, quotas = {}, report = {};
  for (const p of providers2) quotas[p.name] = p.quota(env).load(state.quotas?.[p.name]);
  const live = providers2.find((p) => p.live && p.enabled(env));
  const order = (hot2) => {
    const seen = /* @__PURE__ */ new Set();
    return [...hot2, ...[...universe].sort((a, b) => (table[a]?.liveAt || 0) - (table[b]?.liveAt || 0))].filter((t) => !seen.has(t) && seen.add(t));
  };
  for (const p of providers2) {
    if (!p.enabled(env)) {
      report[p.name] = "off (no key)";
      continue;
    }
    const q = quotas[p.name];
    if (!q.ok(now)) {
      report[p.name] = "cooling down";
      continue;
    }
    const calls = p.perCall === 1 ? q.take(+env.REQ_PER_RUN || 15, now) : q.take(1, now);
    if (!calls) {
      report[p.name] = "quota used";
      continue;
    }
    try {
      const got = await p.fetchMany(p.perCall === 1 ? order(hot).slice(0, calls) : [], env, f, now);
      for (const [t, r] of Object.entries(got)) {
        const prev = table[t] || {};
        if (p.live) table[t] = { ...prev, ...r, liveAt: r.asOf, src: "live" };
        else if (!prev.liveAt || now - prev.liveAt > LIVE_MAX_AGE_S * 1e3) table[t] = { ...prev, ...r, src: "delayed" };
        else table[t] = { ...prev, h: prev.h, l: prev.l };
      }
      report[p.name] = `ok ${Object.keys(got).length} rows, ${calls} calls`;
    } catch (e) {
      q.cool(e.status === 429 ? 300 : 60, now);
      report[p.name] = "error " + e.message + " (cooling)";
    }
  }
  for (const t of Object.keys(table)) {
    const r = table[t];
    const age = (now - (r.asOf || 0)) / 1e3;
    table[t] = { ...r, src: r.liveAt && now - r.liveAt <= LIVE_MAX_AGE_S * 1e3 ? "live" : "delayed", age: Math.round(age) };
  }
  const liveCount = Object.values(table).filter((r) => r.src === "live").length;
  return { state: { table, quotas: Object.fromEntries(Object.entries(quotas).map(([k, v]) => [k, v.toJSON()])) }, liveCount, report };
}

// server/worker.mjs
var delayed = {
  live: false,
  async quotes() {
    const cols = ["name", "description", "close", "change", "volume", "Value.Traded", "sector", "market_cap_basic", "high", "low", "open"];
    const j = await (await fetch("https://scanner.tradingview.com/egypt/scan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ columns: cols, range: [0, 500] }) })).json();
    return j.data.map(({ d }) => ({ t: d[0], p: d[2], ch: d[3], v: d[4], val: d[5], mc: d[7], h: d[8], l: d[9], o: d[10], sec: d[6], en: d[1] }));
  }
};
var egxlive = {
  live: true,
  async quotes(env, ctx) {
    const H = { "X-RapidAPI-Key": env.RAPIDAPI_KEY, "X-RapidAPI-Host": env.RAPIDAPI_HOST || "egx-live.p.rapidapi.com" };
    const base = `https://${H["X-RapidAPI-Host"]}`;
    const prev = JSON.parse(await env.KV.get("quotes") || "{}");
    const symbols = JSON.parse(await env.KV.get("symbols") || "[]");
    const hot = JSON.parse(await env.KV.get("hot") || "[]");
    const budget = +env.REQ_PER_RUN || 10;
    const order = [.../* @__PURE__ */ new Set([...hot, ...symbols.sort((a, b) => (prev[a]?.ts || 0) - (prev[b]?.ts || 0))])].slice(0, budget);
    await Promise.all(order.map(async (s) => {
      const r = await fetch(`${base}/api/price/${s}`, { headers: H });
      if (!r.ok) return;
      const q = await r.json();
      prev[s] = { ...mapQuote(s, q), ts: Date.now() };
    }));
    await env.KV.put("quotes", JSON.stringify(prev));
    return Object.values(prev);
  }
};
var mapQuote = (t, q) => ({ t, p: q.price ?? q.last, o: q.open, h: q.high, l: q.low, v: q.volume, ch: q.change_pct ?? (q.prev_close ? 100 * (q.price - q.prev_close) / q.prev_close : 0) });
var RELAY_BASE = "https://eg-borsa.ai.studio";
var relay = {
  live: true,
  async quotes(env) {
    if (env.RELAY_ENABLED === "0") throw new Error("relay off");
    const r = await fetch(`${env.RELAY_BASE || RELAY_BASE}/api/market/overview`, { headers: { "user-agent": "EGX-Market-TradinGo/1.0 (server cache, 1 fetch/min)", accept: "application/json" }, signal: AbortSignal.timeout(8e3) });
    if (!r.ok) throw new Error("relay HTTP " + r.status);
    const j = await r.json();
    const asOf = Date.now();
    relay.lastIdx = (j.indices || []).filter((i) => i && i.value > 0).map((i) => ({ t: i.symbol, name: IDX_NAME[i.symbol] || i.symbol, p: i.value, ch: i.changePercent }));
    const rows = (j.quotes || []).filter((q) => q.instrumentType === "stock" && q.validity === "VALID" && q.price > 0 && q.previousClose > 0 && Math.abs(q.price / q.previousClose - 1) <= 0.105).map((q) => ({ t: q.symbol, p: q.price, ch: q.changePercent, v: q.volume, val: q.turnoverEgp, mc: q.marketCapEgp, h: q.high, l: q.low, o: q.open, en: q.nameEn, ar: q.nameAr, secAr: q.sectorAr, src: "relay", asOf, status: q.dataStatus }));
    if (rows.length < 100) throw new Error("relay too few rows");
    relay.live = rows.some((r2) => r2.status && r2.status !== "END_OF_DAY");
    return rows;
  }
};
var IDX_NAME = { EGX30: "EGX30", EGX70EWI: "EGX70 EWI", EGX100EWI: "EGX100 EWI", SHARIAH: "EGX33 Shariah", EGX30CAPPED: "EGX30 Capped", "EGX35-LV": "EGX35 LV", TAMAYUZ: "Tamayuz" };
async function tvIndices() {
  const j = await (await fetch("https://scanner.tradingview.com/egypt/scan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ symbols: { tickers: ["EGX:EGX30", "EGX:EGX70EWI", "EGX:EGX100EWI", "EGX:EGX33"] }, columns: ["name", "description", "close", "change"] }), signal: AbortSignal.timeout(8e3) })).json();
  return j.data.map(({ d }) => ({ t: d[0], name: d[1], p: d[2], ch: d[3] }));
}
var PASS = { investors: "investor-stats", news: "live-news", setups: "daily-setups", tomorrow: "tomorrow-ideas" };
var providers = { delayed, egxlive, relay };
var worker_default = {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/api\/relay\/(investors|news|setups|tomorrow)$/);
    if (m) {
      const key = "relay:" + m[1], hit = await env.KV.get(key), ttl2 = m[1] === "news" ? 120 : 300;
      if (hit) {
        const c = JSON.parse(hit);
        if (Date.now() - Date.parse(c.fetchedAt) < ttl2 * 1e3) return json(c);
      }
      try {
        const r = await fetch(`${env.RELAY_BASE || RELAY_BASE}/api/market/${PASS[m[1]]}`, { headers: { "user-agent": "EGX-Market-TradinGo/1.0" }, signal: AbortSignal.timeout(8e3) });
        if (!r.ok) throw 0;
        const b = { fetchedAt: (/* @__PURE__ */ new Date()).toISOString(), data: await r.json() };
        await env.KV.put(key, JSON.stringify(b));
        return json(b);
      } catch {
        return hit ? json(JSON.parse(hit)) : new Response("unavailable", { status: 502 });
      }
    }
    if (url.pathname !== "/api/market") return new Response("not found", { status: 404 });
    const cached = await env.KV.get("market");
    const ttl = +env.CACHE_SECONDS || 5;
    if (cached) {
      const c = JSON.parse(cached);
      if (Date.now() - Date.parse(c.updated) < ttl * 1e3) return json(c);
    }
    if ((env.DATA_PROVIDER || "delayed") === "combined") {
      const universe = JSON.parse(await env.KV.get("symbols") || "[]"), hot = JSON.parse(await env.KV.get("hot") || "[]");
      const st = JSON.parse(await env.KV.get("combiner") || "{}");
      const r = await refresh({ env, state: st, universe, hot });
      await env.KV.put("combiner", JSON.stringify(r.state));
      let indices2 = [];
      try {
        indices2 = await tvIndices();
      } catch {
      }
      const body2 = { updated: (/* @__PURE__ */ new Date()).toISOString(), delayed: r.liveCount === 0, liveCount: r.liveCount, indices: indices2, rows: Object.entries(r.state.table).map(([t, x]) => ({ t, ...x })) };
      await env.KV.put("market", JSON.stringify(body2));
      return json(body2);
    }
    let p = providers[env.DATA_PROVIDER || "delayed"], rows;
    try {
      rows = await p.quotes(env, ctx);
    } catch {
      p = delayed;
      rows = await p.quotes(env, ctx);
    }
    let indices = p === relay && relay.lastIdx?.length ? relay.lastIdx : [];
    if (!indices.length) {
      try {
        indices = await tvIndices();
      } catch {
        indices = [];
      }
    }
    const body = { updated: (/* @__PURE__ */ new Date()).toISOString(), delayed: !p.live, indices, rows };
    await env.KV.put("market", JSON.stringify(body));
    return json(body);
  },
  async scheduled(_e, env, ctx) {
  }
};
var json = (o) => new Response(JSON.stringify(o), { headers: { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "public, max-age=3" } });
export {
  worker_default as default
};
