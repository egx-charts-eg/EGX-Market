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
    const j = await r.json(), out2 = {}, now = now0;
    for (const { d } of j.data) out2[d[0]] = { p: d[1], ch: d[2], v: d[3], val: d[4], h: d[5], l: d[6], o: d[7], asOf: now - 15 * 60 * 1e3 };
    return out2;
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
    const host = env.RAPIDAPI_HOST || "egx-live.p.rapidapi.com", H = { "X-RapidAPI-Key": env.RAPIDAPI_KEY, "X-RapidAPI-Host": host }, out2 = {};
    await Promise.all(symbols.map(async (s) => {
      const r = await f(`https://${host}/api/price/${s}`, { headers: H });
      if (r.status === 429 || r.status >= 500) throw Object.assign(new Error("egxlive " + r.status), { status: r.status });
      if (!r.ok) return;
      const q = await r.json();
      const p = q.price ?? q.last;
      if (p == null) return;
      out2[s] = { p, o: q.open, h: q.high, l: q.low, v: q.volume, ch: q.change_pct ?? (q.prev_close ? 100 * (p - q.prev_close) / q.prev_close : void 0), asOf: q.timestamp ? Date.parse(q.timestamp) || now0 : now0 };
    }));
    return out2;
  }
};
var mansa = {
  name: "mansa",
  live: false,
  enabled: (env) => !!env.MANSA_KEY && env.MANSA_ENABLED === "1",
  perCall: 200,
  quota: (env) => new Quota([{ windowS: 86400, max: +env.MANSA_PER_DAY || 80 }]),
  async fetchMany(_s, env, f = fetch, now0 = Date.now()) {
    const out2 = {};
    const now = now0;
    for (const off of [0, 200]) {
      const r = await f(`https://mansaapi.com/api/v1/markets/exchanges/EGX/stocks?limit=200&offset=${off}`, { headers: { Authorization: `Bearer ${env.MANSA_KEY}` } });
      if (r.status === 429 || r.status >= 500) throw Object.assign(new Error("mansa " + r.status), { status: r.status });
      if (!r.ok) return out2;
      const j = await r.json();
      for (const x of j.data || j.stocks || []) {
        const t = x.ticker || x.symbol;
        if (t) out2[t] = { p: x.price ?? x.last_price, ch: x.change_percent ?? x.change_pct, v: x.volume, asOf: now - 30 * 60 * 1e3 };
      }
    }
    return out2;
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

// src/ind.ts
var sma = (c, n) => c.map((_, i) => {
  if (i < n - 1) return NaN;
  let s = 0;
  for (let k = i - n + 1; k <= i; k++) s += c[k];
  return s / n;
});
function rsi(c, n = 14) {
  const o = c.map(() => NaN);
  if (c.length <= n) return o;
  let g = 0, l = 0;
  for (let i = 1; i <= n; i++) {
    const d = c[i] - c[i - 1];
    d >= 0 ? g += d : l -= d;
  }
  g /= n;
  l /= n;
  o[n] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  for (let i = n + 1; i < c.length; i++) {
    const d = c[i] - c[i - 1];
    g = (g * (n - 1) + Math.max(d, 0)) / n;
    l = (l * (n - 1) + Math.max(-d, 0)) / n;
    o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  }
  return o;
}
function macd(c) {
  const e12 = emaRaw(c, 12), e26 = emaRaw(c, 26);
  const line = c.map((_, i) => i < 25 ? NaN : e12[i] - e26[i]);
  const first = line.findIndex((v) => !isNaN(v));
  const sig = line.map(() => NaN);
  if (first >= 0) {
    const sub = emaRaw(line.slice(first), 9);
    sub.forEach((v, i) => {
      if (i >= 8) sig[first + i] = v;
    });
  }
  return { line, sig, hist: line.map((v, i) => v - sig[i]) };
}
var emaRaw = (c, n) => {
  const k = 2 / (n + 1);
  const o = [];
  c.forEach((v, i) => o.push(i === 0 ? v : v * k + o[i - 1] * (1 - k)));
  return o;
};
function atr(b, n = 14) {
  const tr = b.map((x, i) => i === 0 ? x[2] - x[3] : Math.max(x[2] - x[3], Math.abs(x[2] - b[i - 1][4]), Math.abs(x[3] - b[i - 1][4])));
  const o = b.map(() => NaN);
  if (b.length <= n) return o;
  let a = tr.slice(1, n + 1).reduce((s, v) => s + v, 0) / n;
  o[n] = a;
  for (let i = n + 1; i < b.length; i++) {
    a = (a * (n - 1) + tr[i]) / n;
    o[i] = a;
  }
  return o;
}
var last = (a) => {
  for (let i = a.length - 1; i >= 0; i--) if (!isNaN(a[i])) return a[i];
  return NaN;
};
function pivots(b) {
  const x = b[b.length - 1];
  const p = (x[2] + x[3] + x[4]) / 3;
  return { p, r1: 2 * p - x[3], s1: 2 * p - x[2], r2: p + (x[2] - x[3]), s2: p - (x[2] - x[3]), r3: x[2] + 2 * (p - x[3]), s3: x[3] - 2 * (x[2] - p) };
}
function read(b) {
  const c = b.map((x) => x[4]);
  const n = c.length;
  const px = c[n - 1];
  const s20 = last(sma(c, 20)), s50 = last(sma(c, 50)), s200 = last(sma(c, 200)), r = last(rsi(c)), m = macd(c), a = last(atr(b));
  const v20 = b.slice(-20).reduce((s, x) => s + x[5], 0) / Math.min(20, n);
  const rv = v20 ? b[n - 1][5] / v20 : NaN;
  const trend = px > s20 && s20 > s50 ? "up" : px < s20 && s20 < s50 ? "down" : "side";
  const mom = r >= 70 ? "hot" : r <= 30 ? "cold" : r >= 55 ? "pos" : r <= 45 ? "neg" : "neutral";
  const mh = m.hist[n - 1];
  const hi52 = Math.max(...b.slice(-252).map((x) => x[2])), lo52 = Math.min(...b.slice(-252).map((x) => x[3]));
  return { px, s20, s50, s200, rsi: r, macd: m.line[n - 1], sig: m.sig[n - 1], hist: mh, atr: a, atrPct: a / px * 100, rvol: rv, trend, mom, hi52, lo52, vol: rv >= 1.5 ? "high" : rv >= 0.85 ? "normal" : "low", piv: pivots(b) };
}

// server/analysis.mjs
var r2 = (x) => Math.round(x * 100) / 100;
var ok = (v) => typeof v === "number" && isFinite(v);
function analyse(bars, price, pick2, metrics) {
  const z = read(bars), P = ok(price) ? price : z.px, A = z.atr;
  const L20 = Math.min(...bars.slice(-20).map((b) => b[3])), H20 = Math.max(...bars.slice(-20).map((b) => b[2]));
  const sup = [["SMA20", z.s20], ["SMA50", z.s50], ["SMA200", z.s200], ["Pivot S1", z.piv.s1], ["Pivot S2", z.piv.s2], ["20-day low", L20], ["52-week low", z.lo52]].filter(([, v]) => ok(v) && v < P * 0.9995).sort((a, b) => b[1] - a[1]);
  const res = [["Pivot R1", z.piv.r1], ["Pivot R2", z.piv.r2], ["Pivot R3", z.piv.r3], ["20-day high", H20], ["SMA20", z.s20], ["SMA50", z.s50], ["SMA200", z.s200], ["52-week high", z.hi52]].filter(([, v]) => ok(v) && v > P * 1.0005).sort((a, b) => a[1] - b[1]);
  const extended = z.rsi >= 70 || ok(z.s20) && P > z.s20 + 2 * A;
  let mode, lo, hi, why = [];
  if (z.trend === "down") {
    mode = "wait_breakout";
    const t = res[0] || ["SMA20", P + A];
    lo = t[1];
    hi = t[1] + 0.3 * A;
    why.push(`trend is down (price below SMA20 and SMA20 below SMA50): no entry until a close above ${t[0]} ${r2(t[1])}`);
  } else if (extended) {
    mode = "wait_pullback";
    const s = sup[0] || ["SMA20", P - A];
    lo = s[1];
    hi = s[1] + 0.4 * A;
    why.push(`price is extended (RSI ${r2(z.rsi)}${ok(z.s20) ? `, ${r2((P / z.s20 - 1) * 100)}% above SMA20` : ""}): better to wait for a pullback to ${s[0]} ${r2(s[1])}`);
  } else {
    mode = "buy_zone";
    const s = sup[0];
    lo = s ? Math.max(s[1], P - 1.2 * A) : P - 1.2 * A;
    hi = P;
    lo = Math.min(lo, P - 0.5 * A);
    why.push(`trend ${z.trend === "up" ? "is up" : "is sideways"} and RSI ${r2(z.rsi)} is not stretched: entry between the nearest support${s ? ` (${s[0]} ${r2(s[1])})` : ""} and the current price`);
  }
  const mid = (lo + hi) / 2;
  const below = sup.filter(([, v]) => v < lo - 0.2 * A);
  let stop = lo - 1 * A;
  if (below[0] && lo - below[0][1] <= 1.5 * A) stop = below[0][1] - 0.3 * A;
  if (stop >= lo) stop = lo - A;
  const risk = mid - stop;
  const above = res.filter(([, v]) => v > hi);
  const t1c = above.find(([, v]) => v - mid >= 1.2 * risk);
  const t1 = t1c ? t1c[1] : mid + 1.5 * risk, t1n = t1c ? t1c[0] : "1.5x risk";
  const t2c = above.find(([, v]) => v > t1 * 1.005);
  const t2 = t2c ? t2c[1] : mid + 3 * risk, t2n = t2c ? t2c[0] : "3x risk";
  const own = { entryLow: r2(lo), entryHigh: r2(hi), stop: r2(stop), target1: r2(t1), target1Basis: t1n, target2: r2(t2), target2Basis: t2n, riskPct: r2(risk / mid * 100), rewardRisk1: r2((t1 - mid) / risk) };
  return {
    mode,
    price: r2(P),
    trend: z.trend,
    momentum: z.mom,
    rsi14: r2(z.rsi),
    macd: { line: r2(z.macd), signal: r2(z.sig), hist: r2(z.hist) },
    atr14: r2(A),
    atrPct: r2(z.atrPct),
    sma: { s20: r2(z.s20), s50: r2(z.s50), s200: ok(z.s200) ? r2(z.s200) : null },
    relativeVolume: r2(z.rvol),
    range52w: [r2(z.lo52), r2(z.hi52)],
    pivots: Object.fromEntries(Object.entries(z.piv).map(([k, v]) => [k, r2(v)])),
    supports: sup.slice(0, 4).map(([n, v]) => ({ name: n, price: r2(v) })),
    resistances: res.slice(0, 4).map(([n, v]) => ({ name: n, price: r2(v) })),
    plan: own,
    planReasons: why,
    appScreenPick: pick2 ? { score: pick2.score, entryLow: pick2.entryLo, entryHigh: pick2.entryHi, stop: pick2.stop, target1: pick2.t1, target2: pick2.t2, note: "rule-based daily screen shown in the app, provisional" } : null,
    fundamentals: metrics || null,
    lastBar: new Date(bars[bars.length - 1][0] * 1e3).toISOString().slice(0, 10)
  };
}
function template(a, row, ar) {
  const n = (v) => ok(v) ? v.toFixed(2) : "-", sepr = ar ? "\u060C " : ", ";
  const nameS = row ? ar ? row.ar || row.en : row.en : "";
  const p = a.plan;
  const trendT = { up: ar ? "\u0635\u0627\u0639\u062F" : "up", down: ar ? "\u0647\u0627\u0628\u0637" : "down", side: ar ? "\u0639\u0631\u0636\u064A" : "sideways" }[a.trend];
  const modeT = ar ? { buy_zone: "\u062F\u062E\u0648\u0644 \u0645\u0646 \u0645\u0646\u0637\u0642\u0629 \u0627\u0644\u062F\u0639\u0645 \u0627\u0644\u0642\u0631\u064A\u0628\u0629", wait_pullback: "\u0627\u0633\u062A\u0646\u0649 \u062A\u0631\u0627\u062C\u0639 \u0644\u0645\u0646\u0637\u0642\u0629 \u0627\u0644\u062F\u0639\u0645 \u0642\u0628\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 (\u0627\u0644\u0633\u0639\u0631 \u0645\u0631\u062A\u0641\u0639 \u0634\u0648\u064A\u0629)", wait_breakout: "\u0645\u0627 \u062A\u062F\u062E\u0644\u0634 \u062F\u0644\u0648\u0642\u062A\u064A. \u0627\u0633\u062A\u0646\u0649 \u0625\u063A\u0644\u0627\u0642 \u0641\u0648\u0642 \u0627\u0644\u0645\u0642\u0627\u0648\u0645\u0629" }[a.mode] : { buy_zone: "Enter from the nearby support zone", wait_pullback: "Wait for a pullback to support before entering (price is extended)", wait_breakout: "Do not enter now. Wait for a close above resistance" }[a.mode];
  const L = ar ? {
    h: `\u062A\u062D\u0644\u064A\u0644 ${a.ticker || ""} ${nameS}`,
    now: "\u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629",
    price: "\u0627\u0644\u0633\u0639\u0631",
    trend: "\u0627\u0644\u0627\u062A\u062C\u0627\u0647",
    rsi: "RSI",
    macd: "MACD",
    vol: "\u0627\u0644\u062D\u062C\u0645 \u0627\u0644\u0646\u0633\u0628\u064A",
    sup: "\u0627\u0644\u062F\u0639\u0648\u0645",
    res: "\u0627\u0644\u0645\u0642\u0627\u0648\u0645\u0627\u062A",
    plan: "\u062E\u0637\u0629 \u0627\u0644\u062F\u062E\u0648\u0644",
    mode: "\u0627\u0644\u0642\u0631\u0627\u0631",
    ent: "\u0645\u0646\u0637\u0642\u0629 \u0627\u0644\u062F\u062E\u0648\u0644",
    stop: "\u0648\u0642\u0641 \u0627\u0644\u062E\u0633\u0627\u0631\u0629",
    t1: "\u0627\u0644\u0647\u062F\u0641 \u0627\u0644\u0623\u0648\u0644",
    t2: "\u0627\u0644\u0647\u062F\u0641 \u0627\u0644\u062B\u0627\u0646\u064A",
    rr: "\u0627\u0644\u0639\u0627\u0626\u062F/\u0627\u0644\u0645\u062E\u0627\u0637\u0631\u0629 \u0644\u0644\u0647\u062F\u0641 \u0627\u0644\u0623\u0648\u0644",
    risk: "\u0627\u0644\u0645\u062E\u0627\u0637\u0631\u0629",
    inval: "\u0627\u0644\u0641\u0643\u0631\u0629 \u062A\u0628\u0637\u0644 \u0644\u0648 \u0627\u0644\u0633\u0639\u0631 \u0623\u063A\u0644\u0642 \u062A\u062D\u062A \u0627\u0644\u0648\u0642\u0641.",
    disc: "\u062A\u062D\u0644\u064A\u0644 \u0641\u0646\u064A \u0644\u0644\u062A\u0648\u0636\u064A\u062D \u0648\u0644\u064A\u0633 \u0646\u0635\u064A\u062D\u0629 \u0627\u0633\u062A\u062B\u0645\u0627\u0631\u064A\u0629\u060C \u0648\u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0645\u062A\u0623\u062E\u0631\u0629 \u062D\u0648\u0627\u0644\u064A 15 \u062F\u0642\u064A\u0642\u0629.",
    mh: a.macd.hist >= 0 ? "\u0625\u064A\u062C\u0627\u0628\u064A" : "\u0633\u0644\u0628\u064A"
  } : {
    h: `${a.ticker || ""} ${nameS} analysis`,
    now: "Current picture",
    price: "Price",
    trend: "Trend",
    rsi: "RSI",
    macd: "MACD",
    vol: "Relative volume",
    sup: "Supports",
    res: "Resistances",
    plan: "Entry plan",
    mode: "Decision",
    ent: "Entry zone",
    stop: "Stop-loss",
    t1: "Target 1",
    t2: "Target 2",
    rr: "Reward/risk to target 1",
    risk: "Risk",
    inval: "The idea is invalid if price closes below the stop.",
    disc: "Technical analysis for information, not investment advice. Prices are delayed ~15 minutes.",
    mh: a.macd.hist >= 0 ? "positive" : "negative"
  };
  return [
    `**${L.h}**`,
    "",
    `**${L.now}**`,
    `- ${L.price}: ${n(a.price)}`,
    `- ${L.trend}: ${trendT}`,
    `- ${L.rsi}: ${n(a.rsi14)}`,
    `- ${L.macd}: ${L.mh}`,
    `- ${L.vol}: ${n(a.relativeVolume)}x`,
    `- ${L.sup}: ${a.supports.map((s) => `${s.name} ${n(s.price)}`).join(sepr) || "-"}`,
    `- ${L.res}: ${a.resistances.map((s) => `${s.name} ${n(s.price)}`).join(sepr) || "-"}`,
    "",
    `**${L.plan}**`,
    `- ${L.mode}: ${modeT}`,
    `- ${L.ent}: ${n(p.entryLow)} - ${n(p.entryHigh)}`,
    `- ${L.stop}: ${n(p.stop)} (${L.risk} ${n(p.riskPct)}%)`,
    `- ${L.t1}: ${n(p.target1)} (${p.target1Basis})`,
    `- ${L.t2}: ${n(p.target2)} (${p.target2Basis})`,
    `- ${L.rr}: ${n(p.rewardRisk1)}`,
    "",
    L.inval,
    L.disc
  ].join("\n");
}

// server/ai.mjs
var CHAT_MODEL = (env) => env.CHAT_MODEL || "@cf/openai/gpt-oss-120b";
var FAST_MODEL = (env) => env.FAST_MODEL || "@cf/qwen/qwen3-30b-a3b-fp8";
var SITE = (env) => env.SITE_BASE || "https://egx-charts-eg.github.io/EGX-Market";
var cors = (env, req) => {
  const o = req.headers.get("origin") || "";
  const ok2 = !o || o === (env.ALLOWED_ORIGIN || "https://egx-charts-eg.github.io") || /^http:\/\/localhost(:\d+)?$/.test(o);
  return { ok: ok2, h: { "access-control-allow-origin": ok2 ? o || "*" : "null", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type", vary: "origin" } };
};
var out = (o, st, h) => new Response(JSON.stringify(o), { status: st, headers: { "content-type": "application/json", ...h } });
var SYSTEM = `You are the trading assistant inside the app "EGX Market - TradinGo" for the Egyptian Exchange (EGX).
You receive a DATA block with numbers already computed by the app from live prices and daily bars (price, trend, RSI, MACD, SMAs, ATR, pivots, supports, resistances, an entry plan with stop and targets, optional fundamentals and news headlines).
Rules:
- Use ONLY the numbers in DATA, exactly as given. Never invent or recalculate prices, levels, ratios or news. If something is not in DATA, say it is not available.
- Answer in the user's language (Arabic by default, simple wording; English if the user writes English). Be direct and practical, no refusals for normal market analysis.
- For an analysis or "where to enter" question, give: current picture, decision (enter now / wait for pullback / wait for breakout, as in plan.mode), entry zone, stop-loss, target 1 and 2, reward/risk, the reason for each level (which support/resistance/SMA/pivot it comes from), and what invalidates the idea. Keep it short with bullet points.
- If DATA.analysis.appScreenPick exists, mention it briefly as the app's own daily screen (provisional), and keep plan as the main answer.
- If the question is general (market, concepts), answer briefly from DATA.market and general knowledge, without made-up numbers.
- End analysis answers with exactly one line: "\u062A\u062D\u0644\u064A\u0644 \u0641\u0646\u064A \u0644\u0644\u062A\u0648\u0636\u064A\u062D \u0648\u0644\u064A\u0633 \u0646\u0635\u064A\u062D\u0629 \u0627\u0633\u062A\u062B\u0645\u0627\u0631\u064A\u0629\u060C \u0648\u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0645\u062A\u0623\u062E\u0631\u0629 \u062D\u0648\u0627\u0644\u064A 15 \u062F\u0642\u064A\u0642\u0629." (English equivalent for English answers).`;
var pick = (j) => {
  if (!j) return "";
  if (typeof j === "string") return j;
  if (typeof j.response === "string") return j.response;
  const c = j.choices?.[0]?.message?.content;
  if (typeof c === "string") return c;
  const o = (j.output || []).filter((x) => x.type === "message").flatMap((x) => x.content || []).map((x) => x.text || "").join("");
  return o || "";
};
var clean = (t) => String(t || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
async function llm(env, model, messages, max) {
  if (env.AI) {
    const j = await env.AI.run(model, { messages, max_tokens: max, temperature: 0.3 });
    const t = clean(pick(j));
    if (t) return t;
  }
  throw new Error("no_model");
}
async function groq(env, messages, max) {
  if (!env.GROQ_API_KEY) throw new Error("no_groq");
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + env.GROQ_API_KEY }, body: JSON.stringify({ model: env.GROQ_MODEL || "openai/gpt-oss-120b", messages, max_tokens: max, temperature: 0.3 }), signal: AbortSignal.timeout(4e4) });
  if (!r.ok) throw new Error("groq " + r.status);
  return clean(pick(await r.json()));
}
async function limit(env, req, key, max, secs) {
  if (!env.KV) return true;
  const ip = req.headers.get("cf-connecting-ip") || "x", k = `rl:${key}:${ip}:${Math.floor(Date.now() / (secs * 1e3))}`;
  const n = +(await env.KV.get(k) || 0);
  if (n >= max) return false;
  await env.KV.put(k, String(n + 1), { expirationTtl: secs + 60 });
  return true;
}
var hash = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
var getj = async (u) => {
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(8e3) });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
};
async function marketRows(env) {
  try {
    const c = env.KV && await env.KV.get("market");
    if (c) {
      const j = JSON.parse(c);
      if (j.rows?.length) return j;
    }
  } catch {
  }
  return await getj(SITE(env) + "/data/market.json") || { rows: [], indices: [] };
}
function findRow(rows, text, sym) {
  const up = String(text).toUpperCase();
  if (sym) {
    const r = rows.find((y) => y.t === String(sym).toUpperCase());
    if (r) return r;
  }
  return rows.find((y) => new RegExp("(^|[^A-Z0-9])" + y.t.replace(/[^A-Z0-9]/g, "") + "([^A-Z0-9]|$)").test(up) && y.t.length >= 3) || rows.find((y) => {
    const w = (y.ar || "").split(/\s+/).filter((x) => x.length > 3).slice(0, 2).join(" ");
    return w.length > 5 && text.includes(w);
  }) || rows.find((y) => {
    const w = (y.en || "").split(/\s+/)[0];
    return w && w.length > 4 && up.includes(w.toUpperCase());
  });
}
async function buildData(env, text, sym) {
  const mk = await marketRows(env), rows = mk.rows || [];
  const data = { currency: "EGP", asOf: mk.updated, priceFeed: mk.delayed === false ? "live" : "delayed ~15min", market: (mk.indices || []).slice(0, 7).map((i) => ({ index: i.name, value: i.p, changePct: i.ch })), breadth: { up: rows.filter((y) => y.ch > 0).length, down: rows.filter((y) => y.ch < 0).length, flat: rows.filter((y) => !y.ch).length } };
  const row = findRow(rows, text, sym);
  if (!row) return { data, row: null, analysis: null };
  const [bars, scan, ov, news] = await Promise.all([getj(`${SITE(env)}/data/h/${row.t}.json`), getj(SITE(env) + "/data/scan.json"), getj(SITE(env) + "/data/relay/overview.json"), getj(SITE(env) + "/data/relay/news-archive.json")]);
  const a = bars && bars.length > 60 ? analyse(bars, row.p, (scan?.picks || []).find((p) => p.t === row.t), ov?.data?.metrics?.[row.t]) : null;
  const key = (row.ar || "").split(/\s+/).filter((w) => w.length > 2).slice(0, 2).join(" ");
  data.stock = { ticker: row.t, name: row.en, nameAr: row.ar, price: row.p, changePct: row.ch, open: row.o, high: row.h, low: row.l, volume: row.v, turnoverEGP: row.val, marketCap: row.mc, news: (news?.data?.items || []).filter((n) => n.headline.includes("(" + row.t + ".") || key.length > 5 && n.headline.includes(key)).slice(0, 5).map((n) => n.headline) };
  if (a) {
    a.ticker = row.t;
    data.analysis = a;
  }
  return { data, row, analysis: a };
}
async function aiRoute(req, env, url) {
  if (url.pathname !== "/api/chat" && url.pathname !== "/api/translate" && url.pathname !== "/api/ai-status") return null;
  const c = cors(env, req);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: c.h });
  if (url.pathname === "/api/ai-status") return out({ workersAI: !!env.AI, groq: !!env.GROQ_API_KEY, model: CHAT_MODEL(env) }, 200, { ...c.h, "access-control-allow-origin": "*" });
  if (req.method !== "POST") return out({ error: "method" }, 405, c.h);
  if (!c.ok) return out({ error: "origin" }, 403, c.h);
  let b;
  try {
    b = await req.json();
  } catch {
    return out({ error: "bad_json" }, 400, c.h);
  }
  try {
    if (url.pathname === "/api/translate") {
      if (!env.AI) return out({ error: "ai_not_configured" }, 503, c.h);
      const texts = (Array.isArray(b.texts) ? b.texts : []).slice(0, 30).map((t) => String(t).slice(0, 500));
      const res = new Array(texts.length).fill(""), need = [];
      for (let i = 0; i < texts.length; i++) {
        const hit = env.KV ? await env.KV.get("tr:" + await hash(texts[i])) : null;
        if (hit) res[i] = hit;
        else need.push(i);
      }
      if (need.length) {
        if (!await limit(env, req, "tr", 40, 600)) return out({ error: "rate" }, 429, c.h);
        const sys = "Translate each Arabic string to natural English. Keep numbers, tickers, company names and symbols like (XXXX.CA). Reply with ONLY a JSON array of strings, same order, same length.";
        const t = await llm(env, FAST_MODEL(env), [{ role: "system", content: sys }, { role: "user", content: JSON.stringify(need.map((i) => texts[i])) }], 2500);
        let arr = [];
        try {
          arr = JSON.parse(t.slice(t.indexOf("["), t.lastIndexOf("]") + 1));
        } catch {
        }
        for (let k = 0; k < need.length; k++) if (typeof arr[k] === "string" && arr[k]) {
          res[need[k]] = arr[k];
          if (env.KV) await env.KV.put("tr:" + await hash(texts[need[k]]), arr[k], { expirationTtl: 2592e3 });
        }
      }
      return out({ out: res }, 200, c.h);
    }
    if (!await limit(env, req, "chat", 30, 3600)) return out({ error: "rate" }, 429, c.h);
    const msgs = (Array.isArray(b.messages) ? b.messages : []).slice(-10).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content || "").slice(0, 1500) }));
    if (!msgs.length || msgs[msgs.length - 1].role !== "user") return out({ error: "no_message" }, 400, c.h);
    const question = msgs[msgs.length - 1].content, ar = /[\u0600-\u06FF]/.test(question);
    const ctxText = msgs.filter((m) => m.role === "user").slice(-3).map((m) => m.content).join(" \n ");
    const { data, row, analysis } = await buildData(env, question, b.symbol).then(async (r) => r.row ? r : buildData(env, ctxText, b.symbol));
    const full = [{ role: "system", content: SYSTEM }, ...msgs.slice(0, -1), { role: "user", content: `DATA (computed by the app at ${(/* @__PURE__ */ new Date()).toISOString()}):
${JSON.stringify(data).slice(0, 9e3)}

QUESTION:
${question}` }];
    let reply = "", via = "";
    for (const [name, fn] of [["workers-ai", () => llm(env, CHAT_MODEL(env), full, 1400)], ["workers-ai-fast", () => llm(env, FAST_MODEL(env), full, 1200)], ["groq", () => groq(env, full, 1400)]]) {
      try {
        reply = await fn();
        if (reply) {
          via = name;
          break;
        }
      } catch {
      }
    }
    if (!reply && analysis) {
      reply = template(analysis, row, ar);
      via = "rules";
    }
    if (!reply) return out({ error: "ai_not_configured" }, 503, c.h);
    return out({ reply, via, symbol: row?.t || "" }, 200, c.h);
  } catch (e) {
    return out({ error: "upstream" }, 502, c.h);
  }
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
    relay.live = rows.some((r3) => r3.status && r3.status !== "END_OF_DAY");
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
    const ai = await aiRoute(req, env, url);
    if (ai) return ai;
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
