// Price-action scanner on verified daily bars. Output: public/data/scan.json
// This is a rule-based screen, not a prediction. No edge is claimed.
import fs from 'fs';
const H = new URL('../public/data/h/', import.meta.url);
const M = JSON.parse(fs.readFileSync(new URL('../public/data/market.json', import.meta.url)));
const sma = (a, n) => a.length < n ? null : a.slice(-n).reduce((x, y) => x + y, 0) / n;
const rsi = (c, n = 14) => { if (c.length <= n) return null; let g = 0, l = 0; for (let i = c.length - n; i < c.length; i++) { const d = c[i] - c[i - 1]; d > 0 ? g += d : l -= d } return l === 0 ? 100 : 100 - 100 / (1 + g / l); };
const atr = (b, n = 14) => { let s = 0; for (let i = b.length - n; i < b.length; i++) s += Math.max(b[i][2] - b[i][3], Math.abs(b[i][2] - b[i - 1][4]), Math.abs(b[i][3] - b[i - 1][4])); return s / n; };
const files = fs.readdirSync(H).filter(f => f.endsWith('.json'));
const all = files.map(f => ({ t: f.slice(0, -5), b: JSON.parse(fs.readFileSync(new URL(f, H))) }));
const latest = Math.max(...all.map(x => x.b[x.b.length - 1][0]));
const info = Object.fromEntries(M.rows.map(r => [r.t, r]));
const picks = [], excluded = [], r2 = x => Math.round(x * 100) / 100;
for (const { t, b } of all) {
  const m = info[t]; if (!m) continue;
  const n = b.length, c = b.map(x => x[4]), last = c[n - 1];
  const why = [];
  if (n < 210) why.push('short');
  if (b[n - 1][0] < latest - 5 * 86400) why.push('stale');
  const turn = b.slice(-30).reduce((s, x) => s + x[5] * x[4], 0) / 30; if (turn < 1e6) why.push('illiquid');
  if (Math.abs(m.p / last - 1) > 0.2) why.push('mismatch');
  if (why.length) { excluded.push({ t, why }); continue; }
  { const A0 = atr(b), lo5 = Math.min(...b.slice(-5).map(x => x[3])); if (last - lo5 > 3 * A0) { excluded.push({ t, why: ['extended'] }); continue; } }
  const s50 = sma(c, 50), s200 = sma(c, 200), R = rsi(c), A = atr(b), hi20 = Math.max(...b.slice(-21, -1).map(x => x[2])), hi252 = Math.max(...b.slice(-252).map(x => x[2]));
  const vr = b[n - 1][5] / (b.slice(-21, -1).reduce((s, x) => s + x[5], 0) / 20);
  let sc = 0; const tags = [];
  if (last > s50) { sc += 15; tags.push('aboveSma50') } if (s50 > s200) { sc += 15; tags.push('sma50AboveSma200') }
  if (R >= 45 && R <= 68) { sc += 20; tags.push('rsiHealthy') } else if (R > 68 && R <= 78) sc += 8;
  if (last >= hi20 * 0.99) { sc += 20; tags.push('near20dHigh') }
  if (vr >= 1.3) { sc += 15; tags.push('volumeUp') }
  if (last >= hi252 * 0.85) { sc += 15; tags.push('near52wHigh') }
  const stop = last - 1.5 * A, risk = (last - stop) / last * 100;
  const item = { t, score: sc, tags, last: r2(last), date: b[n - 1][0], entryLo: r2(last - 0.25 * A), entryHi: r2(last + 0.25 * A), stop: r2(stop), t1: r2(last + 1.5 * A), t2: r2(last + 3 * A), riskPct: r2(risk), rsi: r2(R), atr: r2(A), s50: r2(s50), s200: r2(s200) };
  if (sc >= 60 && risk <= 8) picks.push(item); else excluded.push({ t, why: [sc < 60 ? 'lowScore' : 'wideStop'], score: sc });
}
picks.sort((a, b) => b.score - a.score);
fs.writeFileSync(new URL('../public/data/scan.json', import.meta.url), JSON.stringify({ asOf: latest, picks, excluded, rules: 'v1 price-action screen on daily bars' }));
console.log('picks', picks.length, 'excluded', excluded.length, new Date(latest * 1000).toISOString().slice(0, 10)); console.log(picks.slice(0, 3));
