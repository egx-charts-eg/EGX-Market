// Pulls delayed EGX quotes (free public scanner) into public/data/market.json
import fs from 'fs';
const U = JSON.parse(fs.readFileSync(new URL('./universe.json', import.meta.url)));
const byId = Object.fromEntries(U.map(u => [u.id, u]));
const cols = ['name','description','close','change','volume','Value.Traded','sector','market_cap_basic','high','low','open','update_mode'];
const post = (body) => fetch('https://scanner.tradingview.com/egypt/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
const stocks = await post({ columns: cols, range: [0, 500], sort: { sortBy: 'Value.Traded', sortOrder: 'desc' } });
const idx = await post({ symbols: { tickers: ['EGX:EGX30','EGX:EGX70EWI','EGX:EGX100EWI','EGX:EGX33'] }, columns: ['name','description','close','change'] });
const rows = stocks.data.map(({ d }) => { const o = Object.fromEntries(cols.map((c, i) => [c, d[i]])); const u = byId[o.name] || {};
  return { t: o.name, en: u.en || o.description, ar: u.ar || o.description, sec: o.sector, secAr: u.secAr || o.sector, p: o.close, ch: o.change, v: o.volume, val: o['Value.Traded'], mc: o.market_cap_basic, h: o.high, l: o.low, o: o.open }; })
  .filter(r => r.p != null);
const indices = idx.data.map(({ d }) => ({ t: d[0], name: d[1], p: d[2], ch: d[3] }));
fs.mkdirSync(new URL('../public/data/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../public/data/market.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), delayed: true, indices, rows }));
console.log(rows.length, 'stocks', indices.map(i => i.t).join());
