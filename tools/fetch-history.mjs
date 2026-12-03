// Daily bars (about 2 years) per stock into public/data/h/<ticker>.json, [t,o,h,l,c,v]
import fs from 'fs';
const U = JSON.parse(fs.readFileSync(new URL('./universe.json', import.meta.url))).filter(u => u.daily && !u.id.startsWith("EGX"));
const dir = new URL('../public/data/h/', import.meta.url); fs.mkdirSync(dir, { recursive: true });
let ok = 0, bad = [];
for (const u of U) {
  try {
    const j = await (await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${u.id}.CA?range=2y&interval=1d`, { headers: { 'User-Agent': 'Mozilla/5.0' } })).json();
    const x = j.chart.result[0], q = x.indicators.quote[0], out = [];
    x.timestamp.forEach((t, i) => { if (q.close[i] == null || !(q.volume[i] > 0)) return; const o = q.open[i] ?? q.close[i], c = q.close[i];
      out.push([t, +o.toFixed(3), +Math.max(q.high[i], o, c).toFixed(3), +Math.min(q.low[i], o, c).toFixed(3), +c.toFixed(3), q.volume[i]]); });
    if (out.length > 20) { fs.writeFileSync(new URL(u.id + '.json', dir), JSON.stringify(out)); ok++; } else bad.push(u.id);
  } catch (e) { if (bad.length<2) console.log(u.id, e.message); bad.push(u.id); }
}
console.log('ok', ok, 'missing', bad.length);
if (ok < (ok + bad.length) * 0.5) { console.error('too many history failures, keeping last good deploy'); process.exit(1); }
