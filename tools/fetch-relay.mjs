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
      const names = {}; for (const q of data.quotes || []) names[q.symbol] = { ar: q.nameAr, en: q.nameEn, secAr: q.sectorAr }
      data = { names, indices: (data.indices || []).map(i => ({ symbol: i.symbol, nameAr: i.nameAr, value: i.value, change: i.change, changePercent: i.changePercent, high: i.high, low: i.low, volume: i.volume })), metrics: m }
    }
    if (ep === 'live-news') { // keep a rolling archive (14 days, 400 items) by merging with the one already published
      try {
        const prev = await (await fetch(process.env.ARCHIVE_URL || 'https://egx-charts-eg.github.io/EGX-Market/data/relay/news-archive.json', { signal: AbortSignal.timeout(15000) })).json()
        const seen = new Set((data.items || []).map(i => i.id)); const keep = (prev.data?.items || []).filter(i => !seen.has(i.id))
        const cutoff = Date.now() - 14 * 864e5
        const merged = [...(data.items || []), ...keep].filter(i => +new Date(i.publishedAt) > cutoff).sort((a, b) => +new Date(b.publishedAt) - +new Date(a.publishedAt)).slice(0, 400)
        fs.writeFileSync(new URL('news-archive.json', OUT), JSON.stringify({ fetchedAt: new Date().toISOString(), data: { items: merged } }))
      } catch { fs.writeFileSync(new URL('news-archive.json', OUT), JSON.stringify({ fetchedAt: new Date().toISOString(), data: { items: data.items || [] } })) }
    }
    fs.writeFileSync(new URL(name + '.json', OUT), JSON.stringify({ fetchedAt: new Date().toISOString(), data }))
    ok++
  } catch (e) { console.log('relay', ep, 'failed:', e.message) }
  await new Promise(r => setTimeout(r, 3000))
}
console.log('relay ok', ok, 'of', jobs.length)
