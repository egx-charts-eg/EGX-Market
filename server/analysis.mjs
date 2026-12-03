// Deterministic stock analysis computed in the Worker from live price + daily bars. The model never invents numbers:
// it only explains this object. Same indicator code as the app (src/ind.ts).
import { read } from '../src/ind.ts';
const r2 = (x) => Math.round(x * 100) / 100;
const ok = (v) => typeof v === 'number' && isFinite(v);

export function analyse(bars, price, pick, metrics) {
  const z = read(bars), P = ok(price) ? price : z.px, A = z.atr;
  const L20 = Math.min(...bars.slice(-20).map((b) => b[3])), H20 = Math.max(...bars.slice(-20).map((b) => b[2]));
  const sup = [['SMA20', z.s20], ['SMA50', z.s50], ['SMA200', z.s200], ['Pivot S1', z.piv.s1], ['Pivot S2', z.piv.s2], ['20-day low', L20], ['52-week low', z.lo52]].filter(([, v]) => ok(v) && v < P * 0.9995).sort((a, b) => b[1] - a[1]);
  const res = [['Pivot R1', z.piv.r1], ['Pivot R2', z.piv.r2], ['Pivot R3', z.piv.r3], ['20-day high', H20], ['SMA20', z.s20], ['SMA50', z.s50], ['SMA200', z.s200], ['52-week high', z.hi52]].filter(([, v]) => ok(v) && v > P * 1.0005).sort((a, b) => a[1] - b[1]);
  const extended = z.rsi >= 70 || (ok(z.s20) && P > z.s20 + 2 * A);
  let mode, lo, hi, why = [];
  if (z.trend === 'down') { mode = 'wait_breakout'; const t = res[0] || ['SMA20', P + A]; lo = t[1]; hi = t[1] + 0.3 * A; why.push(`trend is down (price below SMA20 and SMA20 below SMA50): no entry until a close above ${t[0]} ${r2(t[1])}`); }
  else if (extended) { mode = 'wait_pullback'; const s = sup[0] || ['SMA20', P - A]; lo = s[1]; hi = s[1] + 0.4 * A; why.push(`price is extended (RSI ${r2(z.rsi)}${ok(z.s20) ? `, ${r2((P / z.s20 - 1) * 100)}% above SMA20` : ''}): better to wait for a pullback to ${s[0]} ${r2(s[1])}`); }
  else { mode = 'buy_zone'; const s = sup[0]; lo = s ? Math.max(s[1], P - 1.2 * A) : P - 1.2 * A; hi = P; lo = Math.min(lo, P - 0.5 * A); why.push(`trend ${z.trend === 'up' ? 'is up' : 'is sideways'} and RSI ${r2(z.rsi)} is not stretched: entry between the nearest support${s ? ` (${s[0]} ${r2(s[1])})` : ''} and the current price`); }
  const mid = (lo + hi) / 2;
  const below = sup.filter(([, v]) => v < lo - 0.2 * A);
  let stop = lo - 1.0 * A; if (below[0] && lo - below[0][1] <= 1.5 * A) stop = below[0][1] - 0.3 * A;
  if (stop >= lo) stop = lo - A;
  const risk = mid - stop;
  const above = res.filter(([, v]) => v > hi);
  const t1c = above.find(([, v]) => v - mid >= 1.2 * risk);
  const t1 = t1c ? t1c[1] : mid + 1.5 * risk, t1n = t1c ? t1c[0] : '1.5x risk';
  const t2c = above.find(([, v]) => v > t1 * 1.005); const t2 = t2c ? t2c[1] : mid + 3 * risk, t2n = t2c ? t2c[0] : '3x risk';
  const own = { entryLow: r2(lo), entryHigh: r2(hi), stop: r2(stop), target1: r2(t1), target1Basis: t1n, target2: r2(t2), target2Basis: t2n, riskPct: r2(risk / mid * 100), rewardRisk1: r2((t1 - mid) / risk) };
  return {
    mode, price: r2(P), trend: z.trend, momentum: z.mom, rsi14: r2(z.rsi), macd: { line: r2(z.macd), signal: r2(z.sig), hist: r2(z.hist) }, atr14: r2(A), atrPct: r2(z.atrPct),
    sma: { s20: r2(z.s20), s50: r2(z.s50), s200: ok(z.s200) ? r2(z.s200) : null }, relativeVolume: r2(z.rvol), range52w: [r2(z.lo52), r2(z.hi52)],
    pivots: Object.fromEntries(Object.entries(z.piv).map(([k, v]) => [k, r2(v)])),
    supports: sup.slice(0, 4).map(([n, v]) => ({ name: n, price: r2(v) })), resistances: res.slice(0, 4).map(([n, v]) => ({ name: n, price: r2(v) })),
    plan: own, planReasons: why,
    appScreenPick: pick ? { score: pick.score, entryLow: pick.entryLo, entryHigh: pick.entryHi, stop: pick.stop, target1: pick.t1, target2: pick.t2, note: 'rule-based daily screen shown in the app, provisional' } : null,
    fundamentals: metrics || null, lastBar: new Date(bars[bars.length - 1][0] * 1000).toISOString().slice(0, 10),
  };
}

// Plain-language answer built only from the analysis (used when no model is available, and as the numbers the model must keep).
export function template(a, row, ar) {
  const n = (v) => (ok(v) ? v.toFixed(2) : '-'), sepr = ar ? '، ' : ', ';
  const nameS = row ? (ar ? row.ar || row.en : row.en) : '';
  const p = a.plan;
  const trendT = { up: ar ? 'صاعد' : 'up', down: ar ? 'هابط' : 'down', side: ar ? 'عرضي' : 'sideways' }[a.trend];
  const modeT = ar ? { buy_zone: 'دخول من منطقة الدعم القريبة', wait_pullback: 'استنى تراجع لمنطقة الدعم قبل الدخول (السعر مرتفع شوية)', wait_breakout: 'ما تدخلش دلوقتي. استنى إغلاق فوق المقاومة' }[a.mode] : { buy_zone: 'Enter from the nearby support zone', wait_pullback: 'Wait for a pullback to support before entering (price is extended)', wait_breakout: 'Do not enter now. Wait for a close above resistance' }[a.mode];
  const L = ar ? {
    h: `تحليل ${a.ticker || ''} ${nameS}`, now: 'الصورة الحالية', price: 'السعر', trend: 'الاتجاه', rsi: 'RSI', macd: 'MACD', vol: 'الحجم النسبي', sup: 'الدعوم', res: 'المقاومات', plan: 'خطة الدخول', mode: 'القرار', ent: 'منطقة الدخول', stop: 'وقف الخسارة', t1: 'الهدف الأول', t2: 'الهدف الثاني', rr: 'العائد/المخاطرة للهدف الأول', risk: 'المخاطرة', inval: 'الفكرة تبطل لو السعر أغلق تحت الوقف.', disc: 'تحليل فني للتوضيح وليس نصيحة استثمارية، والأسعار متأخرة حوالي 15 دقيقة.',
    mh: a.macd.hist >= 0 ? 'إيجابي' : 'سلبي' } : {
    h: `${a.ticker || ''} ${nameS} analysis`, now: 'Current picture', price: 'Price', trend: 'Trend', rsi: 'RSI', macd: 'MACD', vol: 'Relative volume', sup: 'Supports', res: 'Resistances', plan: 'Entry plan', mode: 'Decision', ent: 'Entry zone', stop: 'Stop-loss', t1: 'Target 1', t2: 'Target 2', rr: 'Reward/risk to target 1', risk: 'Risk', inval: 'The idea is invalid if price closes below the stop.', disc: 'Technical analysis for information, not investment advice. Prices are delayed ~15 minutes.',
    mh: a.macd.hist >= 0 ? 'positive' : 'negative' };
  return [`**${L.h}**`, '', `**${L.now}**`, `- ${L.price}: ${n(a.price)}`, `- ${L.trend}: ${trendT}`, `- ${L.rsi}: ${n(a.rsi14)}`, `- ${L.macd}: ${L.mh}`, `- ${L.vol}: ${n(a.relativeVolume)}x`,
    `- ${L.sup}: ${a.supports.map((s) => `${s.name} ${n(s.price)}`).join(sepr) || '-'}`, `- ${L.res}: ${a.resistances.map((s) => `${s.name} ${n(s.price)}`).join(sepr) || '-'}`, '',
    `**${L.plan}**`, `- ${L.mode}: ${modeT}`, `- ${L.ent}: ${n(p.entryLow)} - ${n(p.entryHigh)}`, `- ${L.stop}: ${n(p.stop)} (${L.risk} ${n(p.riskPct)}%)`, `- ${L.t1}: ${n(p.target1)} (${p.target1Basis})`, `- ${L.t2}: ${n(p.target2)} (${p.target2Basis})`, `- ${L.rr}: ${n(p.rewardRisk1)}`, '', L.inval, L.disc].join('\n');
}
