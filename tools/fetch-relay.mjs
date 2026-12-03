// Gentle snapshot of the partner site's public read endpoints (owner OK relayed by our user).
// One request per endpoint per run, 3 s apart, no keys, no auth, no write endpoints. Fail-soft: a failure just leaves that file out.
import fs from 'fs'
const BASE = process.env.RELAY_BASE || 'https://eg-borsa.ai.studio'
const OUT = new URL('../public/data/relay/', import.meta.url)
fs.mkdirSync(OUT, { recursive: true })
const jobs = [['overview', 'overview'], ['investor-stats', 'investors'], ['live-news', 'news'], ['daily-setups', 'setups'], ['tomorrow-ideas', 'tomorrow']]
let ok = 0
for (const [ep, name] of jobs) {
  try {
    const ctl = AbortSignal.timeout(25000)
    const r = await fetch(`${BASE}/api/market/${ep}`, { signal: ctl, headers: { 'user-agent': 'EGX-Market-TradinGo/1.0 (snapshot, 30min)', accept: 'application/json' } })
    if (!r.ok) throw new Error('HTTP ' + r.status)
    let data = await r.json()
    if (ep === 'overview') { // keep only what the app needs: indices + per-stock fundamentals/perf (prices come from our own feed)
      const m = {}
      for (const q of data.quotes || []) { const x = q.liveMetrics || {}; m[q.symbol] = { pe: x.peRatio, pb: x.pbRatio, eps: x.eps, roe: x.roePercent, dy: x.dividendYieldPercent, de: x.debtToEquity, pw: x.perfWeek, pm: x.perfMonth, py: x.perfYtd } }
      data = { indices: (data.indices || []).map(i => ({ symbol: i.symbol, nameAr: i.nameAr, value: i.value, change: i.change, changePercent: i.changePercent, high: i.high, low: i.low, volume: i.volume })), metrics: m }
    }
    fs.writeFileSync(new URL(name + '.json', OUT), JSON.stringify({ fetchedAt: new Date().toISOString(), data }))
    ok++
  } catch (e) { console.log('relay', ep, 'failed:', e.message) }
  await new Promise(r => setTimeout(r, 3000))
}
console.log('relay ok', ok, 'of', jobs.length)
