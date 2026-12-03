// Gentle snapshot of the partner site's public read endpoints (owner OK relayed by our user).
// One request per endpoint per run, 3 s apart, no keys, no auth, no write endpoints. Fail-soft: a failure just leaves that file out.
import fs from 'fs'
const BASE = process.env.RELAY_BASE || 'https://eg-borsa.ai.studio'
const OUT = new URL('../public/data/relay/', import.meta.url)
fs.mkdirSync(OUT, { recursive: true })
const jobs = [['investor-stats', 'investors'], ['live-news', 'news'], ['daily-setups', 'setups'], ['tomorrow-ideas', 'tomorrow']]
let ok = 0
for (const [ep, name] of jobs) {
  try {
    const ctl = AbortSignal.timeout(25000)
    const r = await fetch(`${BASE}/api/market/${ep}`, { signal: ctl, headers: { 'user-agent': 'EGX-Market-TradinGo/1.0 (snapshot, 30min)', accept: 'application/json' } })
    if (!r.ok) throw new Error('HTTP ' + r.status)
    const data = await r.json()
    fs.writeFileSync(new URL(name + '.json', OUT), JSON.stringify({ fetchedAt: new Date().toISOString(), data }))
    ok++
  } catch (e) { console.log('relay', ep, 'failed:', e.message) }
  await new Promise(r => setTimeout(r, 3000))
}
console.log('relay ok', ok, 'of', jobs.length)
