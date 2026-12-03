import { useEffect, useMemo, useRef, useState } from 'react'
import type { Row } from './util'

type Msg = { role: 'user' | 'assistant'; content: string }
const API = import.meta.env.VITE_API_BASE as string | undefined
const L = {
  ar: { title: 'المساعد', sub: 'اسأل عن أي سهم: تحليل، أنسب دخول، وقف وهدف. بيحلل من بياناتنا الحية.', ph: 'اكتب سؤالك...', send: 'إرسال', pick: 'اختار سهم (اختياري)', clear: 'محادثة جديدة', think: 'بيحلل...', off: 'المساعد لسه مش متفعل. هيشتغل أول ما يتضاف مفتاح الذكاء الاصطناعي في السيرفر.', err: 'حصلت مشكلة مؤقتة. جرب تاني بعد شوية.', rate: 'وصلت للحد المؤقت للأسئلة. جرب بعد شوية.', noapi: 'المساعد محتاج السيرفر متوصل.', s: ['حلل السهم وأنسب دخول', 'ايه الدعم والمقاومة؟', 'هل الوقت مناسب للشراء؟', 'ايه حال السوق النهارده؟'], dis: 'تحليل فني للتوضيح وليس نصيحة استثمارية.' },
  en: { title: 'Assistant', sub: 'Ask about any stock: analysis, best entry, stop and target. It reasons from our live data.', ph: 'Type your question...', send: 'Send', pick: 'Pick a stock (optional)', clear: 'New chat', think: 'Analysing...', off: 'The assistant is not switched on yet. It starts as soon as the AI key is added on the server.', err: 'A temporary problem. Try again shortly.', rate: 'Temporary question limit reached. Try again later.', noapi: 'The assistant needs the server connection.', s: ['Analyse the stock and best entry', 'What are support and resistance?', 'Is it a good time to buy?', 'How is the market today?'], dis: 'Technical analysis for information, not investment advice.' }
}
const md = (s: string) => s.split('\n').map((ln, i) => { const b = ln.trim(); const h = /^#{1,3}\s+/.test(b); const li = /^[-*•]\s+/.test(b); const t = b.replace(/^#{1,3}\s+/, '').replace(/^[-*•]\s+/, '')
  const parts = t.split(/\*\*(.+?)\*\*/g).map((x, k) => k % 2 ? <b key={k}>{x}</b> : x)
  return b ? <p key={i} className={'cm' + (li ? ' li' : '') + (h ? ' h' : '')}>{li ? '• ' : ''}{parts}</p> : <div key={i} className="gap" /> })

export function Chat({ d, lang, sym, setSym }: { d: { rows: Row[]; indices: { name: string; p: number; ch: number }[] }; lang: string; sym: string; setSym: (s: string) => void }) {
  const x = L[lang as 'ar' | 'en']
  const [msgs, setMsgs] = useState<Msg[]>(() => { try { return JSON.parse(localStorage.getItem('chat1') || '[]') } catch { return [] } })
  const [inp, setInp] = useState(''), [busy, setBusy] = useState(false), [q, setQ] = useState('')
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { localStorage.setItem('chat1', JSON.stringify(msgs.slice(-30))); end.current?.scrollIntoView({ block: 'end' }) }, [msgs, busy])
  const hits = useMemo(() => { const k = q.trim().toLowerCase(); return k ? d.rows.filter(r => (r.t + r.en + r.ar).toLowerCase().includes(k)).slice(0, 6) : [] }, [q, d.rows])
  async function ask(text: string) {
    const t = text.trim(); if (!t || busy) return
    const next: Msg[] = [...msgs, { role: 'user', content: t }]; setMsgs(next); setInp(''); setBusy(true)
    if (!API) { setMsgs([...next, { role: 'assistant', content: x.noapi }]); setBusy(false); return }
    try {
      const r = await fetch(API + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: next.slice(-10), symbol: sym }) })
      const j = await r.json().catch(() => ({})); if (j.symbol && j.symbol !== sym) setSym(j.symbol)
      setMsgs([...next, { role: 'assistant', content: r.ok && j.reply ? j.reply : r.status === 503 ? x.off : r.status === 429 ? x.rate : x.err }])
    } catch { setMsgs([...next, { role: 'assistant', content: x.err }]) }
    setBusy(false)
  }
  const cur = d.rows.find(y => y.t === sym)
  return <div className="chat">
    <div className="pagehead"><h2>{x.title}</h2>{msgs.length > 0 && <button className="btn sm" onClick={() => setMsgs([])}>{x.clear}</button>}</div>
    <div className="card"><p className="note" style={{ margin: 0 }}>{x.sub}</p>
      <div className="searchrow" style={{ marginTop: 10, marginBottom: 0 }}><div className="sbox"><input value={q} onChange={e => setQ(e.target.value)} placeholder={cur ? `${cur.t} · ${lang === 'ar' ? cur.ar : cur.en}` : x.pick} /></div>{cur && <button className="btn" onClick={() => setSym('')}>✕</button>}</div>
      {hits.length > 0 && <div className="chips" style={{ marginTop: 8, flexWrap: 'wrap' }}>{hits.map(r => <button key={r.t} onClick={() => { setSym(r.t); setQ('') }}>{r.t}</button>)}</div>}</div>
    {!msgs.length && <div className="chips" style={{ flexWrap: 'wrap' }}>{x.s.map(s => <button key={s} onClick={() => ask(s)}>{s}</button>)}</div>}
    <div className="msgs">{msgs.map((m, i) => <div key={i} className={'bub ' + m.role}>{md(m.content)}</div>)}{busy && <div className="bub assistant mut">{x.think}</div>}<div ref={end} /></div>
    <form className="compose" onSubmit={e => { e.preventDefault(); ask(inp) }}><input value={inp} onChange={e => setInp(e.target.value)} placeholder={x.ph} /><button className="btn pri" disabled={busy || !inp.trim()}>{x.send}</button></form>
  </div>
}
