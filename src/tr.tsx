import { useEffect, useState } from 'react'

// On-demand Arabic -> English for the Arabic-only data feeds. Cached in the browser; needs the Worker /api/translate.
// Without the Worker (or without the key) the Arabic text is shown unchanged. Numbers and tickers are never touched.
const API = import.meta.env.VITE_API_BASE as string | undefined
const AR = /[\u0600-\u06FF]/
const mem: Record<string, string> = (() => { try { return JSON.parse(localStorage.getItem('tr1') || '{}') } catch { return {} } })()
let q: string[] = [], timer: number | undefined
const subs = new Set<() => void>()
const save = () => { try { const k = Object.keys(mem); if (k.length > 1500) k.slice(0, 500).forEach(x => delete mem[x]); localStorage.setItem('tr1', JSON.stringify(mem)) } catch { /* full */ } }
async function flush() {
  const batch = q.splice(0, 30); if (!batch.length || !API) return
  try {
    const r = await fetch(API + '/api/translate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ texts: batch, to: 'en' }) })
    if (!r.ok) throw 0
    const j = await r.json()
    if (Array.isArray(j.out)) batch.forEach((t, i) => { if (typeof j.out[i] === 'string' && j.out[i]) mem[t] = j.out[i] })
    save(); subs.forEach(f => f())
  } catch { batch.forEach(t => { mem[t] = '' }) }
  if (q.length) flush()
}
const ask = (t: string) => { if (!API || t in mem || q.includes(t)) return; q.push(t); clearTimeout(timer); timer = window.setTimeout(flush, 200) }
export function Tx({ lang, text }: { lang: string; text?: string | null }) {
  const [, n] = useState(0)
  useEffect(() => { const f = () => n(x => x + 1); subs.add(f); return () => { subs.delete(f) } }, [])
  if (!text) return null
  if (lang === 'ar' || !AR.test(text)) return <>{text}</>
  ask(text)
  return <>{mem[text] || text}</>
}
