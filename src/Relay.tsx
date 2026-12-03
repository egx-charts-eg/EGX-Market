import { useEffect, useState } from 'react'
import { Tx } from './tr'

type Snap<T> = { fetchedAt: string; data: T }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type A = any
// vendor/partner names never reach the screen (house rule: no source branding for data vendors); links keep their targets
const clean = (x: string) => x.replace(/\s*\(\s*(?:MistNews|EGX Live)[^)]*\)/g, '').replace(/\s*\(\s*عبر[^)]*\)/g, '').replace(/(?:MistNews|EGX Live|eg-borsa)/gi, '').replace(/[ ]{2,}/g, ' ')
// news headlines often end with " - <publisher>"; the neutral source link replaces it
const cut = (x: string) => (x || '').replace(/\s+[-–—]\s+[^-–—]{2,40}$/, '')
// Arabic company names from the snapshot, used when a feed gives an English name in Arabic mode
let _nm: Record<string, { ar?: string }> = {}
export const arName = (sym: string, given: string, lang: string) => lang === 'ar' && !/[\u0600-\u06FF]/.test(given || '') && _nm[sym]?.ar ? _nm[sym].ar! : given
export function useRelay(name: string) {
  const [s, setS] = useState<Snap<A> | null>(null); const [err, setErr] = useState(false)
  useEffect(() => { fetch(`data/relay/${name}.json?${Math.floor(Date.now() / 600000)}`).then(r => { if (!r.ok) throw 0; return r.text() }).then(x => { const j = JSON.parse(clean(x)); if (name === 'overview' && j.data?.names) _nm = j.data.names; setS(j) }).catch(() => setErr(true)) }, [name])
  return { s, err }
}
const L = {
  ar: { none: 'البيانات دي مش متاحة دلوقتي. هتظهر في التحديث الجاي.', snap: 'لقطة محدّثة', src: 'المصدر', official: 'رسمي', buy: 'شراء', sell: 'بيع', net: 'الصافي', total: 'إجمالي التداول', trades: 'عدد الصفقات', vol: 'حجم التداول', cos: 'شركات متداولة', up: 'صاعد', dn: 'هابط', fl: 'ثابت', cats: 'فئات المستثمرين', ent: 'أفراد ومؤسسات', nat: 'الجنسيات', share: 'حصة', audit: 'فحص الجودة', score: 'درجة الجودة', news: 'أخبار البورصة', open: 'فتح الخبر', buyNow: 'فرص شراء اليوم', exit: 'إشارات خروج', rej: 'مستبعد من الفحص', entry: 'دخول', stop: 'وقف', t1: 'هدف 1', t2: 'هدف 2', rr: 'عائد/مخاطرة', plan: 'خطة الخروج', thesis: 'سبب الفرصة', checks: 'الفحوصات', regime: 'حالة السوق', maxRisk: 'أقصى مخاطرة موصى بها', top: 'أفكار جلسة الغد', watch: 'قائمة المراقبة', radar: 'رادار الأخبار', pos: 'أخبار إيجابية', neg: 'أخبار سلبية', mood: 'مزاج السوق', lead: 'قطاعات قائدة', lag: 'قطاعات متأخرة', scen: 'سيناريو الغد', disc: 'تحليل آلي بقواعد وليس نصيحة استثمارية ولا ضمان. الأهداف سيناريوهات سعرية.', tag: 'مصدر هذه الصفحة: لقطة من مصدر شريك، مش بث لحظي.' },
  en: { none: 'This data is not available right now. It will appear on the next refresh.', snap: 'Snapshot updated', src: 'Source', official: 'Official', buy: 'Buy', sell: 'Sell', net: 'Net', total: 'Turnover', trades: 'Trades', vol: 'Volume', cos: 'Traded companies', up: 'Up', dn: 'Down', fl: 'Flat', cats: 'Investor categories', ent: 'Individuals vs institutions', nat: 'Nationalities', share: 'Share', audit: 'Quality checks', score: 'Quality score', news: 'Market news', open: 'Open article', buyNow: 'Buy setups today', exit: 'Exit signals', rej: 'Rejected by the screen', entry: 'Entry', stop: 'Stop', t1: 'Target 1', t2: 'Target 2', rr: 'Reward/risk', plan: 'Exit plan', thesis: 'Why', checks: 'Checks', regime: 'Market regime', maxRisk: 'Max suggested risk', top: 'Ideas for next session', watch: 'Watchlist', radar: 'News radar', pos: 'Positive news', neg: 'Negative news', mood: 'Market mood', lead: 'Leading sectors', lag: 'Lagging sectors', scen: 'Tomorrow scenario', disc: 'Rule-based automated analysis. Not investment advice, no guarantee. Targets are price scenarios.', tag: 'This page is a snapshot from a partner source, not a live stream.' }
}
const f2 = (n: number | null | undefined) => n == null ? '-' : n.toLocaleString('en-US', { maximumFractionDigits: 2 })
const big = (n: number) => Math.abs(n) >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : f2(n)
const when = (iso: string, lang: string) => new Date(iso).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo' })
function Wrap({ name, lang, children }: { name: string; lang: string; children: (d: A, fetchedAt: string) => React.ReactNode }) {
  useRelay('overview'); const { s, err } = useRelay(name); const l = L[lang as 'ar' | 'en']
  if (err) return <div className="card"><p className="mut">{l.none}</p></div>
  if (!s) return <div className="card">...</div>
  return <>{children(s.data, s.fetchedAt)}<p className="note">{l.tag} {l.snap}: {when(s.fetchedAt, lang)}. {l.disc}</p></>
}
const sgn = (n: number) => <b className={n >= 0 ? 'up' : 'dn'} dir="ltr">{n >= 0 ? '+' : ''}{big(n)}</b>

const TODAY = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' })
const hasAr = (lang: string) => lang === 'ar'
export function useNews() {
  const [items, setItems] = useState<A[] | null>(null)
  useEffect(() => {
    const get = (n: string) => fetch(`data/relay/${n}.json?${Math.floor(Date.now() / 300000)}`).then(r => { if (!r.ok) throw 0; return r.text() }).then(x => JSON.parse(clean(x)))
    get('news-archive').catch(() => get('news')).then(j => setItems((j.data?.items || j.items || []).slice().sort((a: A, b: A) => +new Date(b.publishedAt) - +new Date(a.publishedAt)))).catch(() => setItems([]))
  }, [])
  return items
}
export function NewsList({ lang, limit, more, match, title }: { lang: string; limit?: number; more?: () => void; match?: { t: string; ar: string }; title?: string }) {
  const all = useNews(); const l = L[lang as 'ar' | 'en']
  if (!all) return null
  let items = all
  if (match) { const key = match.ar.replace(/[()]/g, '').split(/\s+/).filter(w => w.length > 2).slice(0, 2).join(' '); items = all.filter((n: A) => n.headline.includes('(' + match.t + '.') || n.headline.includes(match.t + '.CA') || (key.length > 5 && n.headline.includes(key))) }
  const days: Record<string, A[]> = {}; items.slice(0, limit || 400).forEach((n: A) => { (days[TODAY(n.publishedAt)] ||= []).push(n) })
  const today = TODAY(new Date().toISOString())
  const lab = (d: string) => d === today ? (hasAr(lang) ? 'اليوم' : 'Today') : new Date(d + 'T12:00:00').toLocaleDateString(hasAr(lang) ? 'ar-EG' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
  return <div className="card flush"><h2 className="ph">{title || l.news}</h2>
    {!items.length && <p className="empty">{hasAr(lang) ? 'مفيش أخبار مرتبطة بالسهم ده في آخر الأخبار.' : 'No recent news linked to this stock.'}</p>}
    {Object.entries(days).map(([d, xs]) => <div key={d}><p className="daylab">{lab(d)}</p>{xs.map((n: A) => <a key={n.id} href={n.url} target="_blank" rel="noopener noreferrer" className="row"><div className="n"><b style={{ whiteSpace: 'normal' }}><Tx lang={lang} text={cut(n.headline)} /></b><small>{n.isOfficial ? l.official + ' · ' : ''}{new Date(n.publishedAt).toLocaleTimeString(hasAr(lang) ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' })} · {l.src}</small></div></a>)}</div>)}
    {more && <button className="menu" onClick={more}><span>{hasAr(lang) ? 'كل الأخبار' : 'All news'}</span></button>}</div>
}

export function Investors({ lang }: { lang: string }) {
  const l = L[lang as 'ar' | 'en']
  return <Wrap name="investors" lang={lang}>{(d) => { const r = d.investorReport, ls = d.liveSummary, au = d.audit
    return <>
      <div className="card"><h2><Tx lang={lang} text={r.verdict?.headlineAr} /></h2><p className="note" style={{ marginTop: 0 }}><Tx lang={lang} text={r.verdict?.summaryAr} /></p><p className="note">{r.sessionDateLabel} · <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer">{l.src} ↗</a></p></div>
      <div className="card"><h2>{l.cats}</h2>{r.categories.map((c: A) => <div className="lbl" key={c.id}><span><Tx lang={lang} text={c.labelAr} /></span><span><span className={c.direction === 'BUY' ? 'up' : 'dn'}>{c.direction === 'BUY' ? l.buy : l.sell}</span> {sgn(c.netEgp)}</span></div>)}</div>
      <div className="card"><h2>{l.ent}</h2>{r.entityTypes.map((c: A) => <div className="lbl" key={c.id}><span><Tx lang={lang} text={c.labelAr} /> <small className="mut">{l.share} {c.sharePercent}%</small></span>{sgn(c.netEgp)}</div>)}<h2 style={{ marginTop: 14 }}>{l.nat}</h2>{r.nationalities.map((c: A) => <div className="lbl" key={c.id}><span><Tx lang={lang} text={c.labelAr} /> <small className="mut">{l.share} {c.sharePercent}%</small></span>{sgn(c.netEgp)}</div>)}</div>
      <div className="card"><h2>{l.total}</h2><div className="grid">
        <div className="idx"><small>{l.total}</small><b dir="ltr">{big(ls.turnoverEgp)}</b></div><div className="idx"><small>{l.vol}</small><b dir="ltr">{big(ls.volumeShares)}</b></div><div className="idx"><small>{l.trades}</small><b dir="ltr">{f2(ls.tradesCount)}</b></div><div className="idx"><small>{l.cos}</small><b dir="ltr">{ls.tradedCompanies}</b></div></div>
        <div className="bar"><i style={{ flex: ls.advancers, background: 'var(--up)' }} /><i style={{ flex: ls.unchanged, background: '#94a3b8' }} /><i style={{ flex: ls.decliners, background: 'var(--dn)' }} /></div>
        <div className="grid"><span className="up">{l.up}: {ls.advancers}</span><span className="mut">{l.fl}: {ls.unchanged}</span><span className="dn">{l.dn}: {ls.decliners}</span></div>
        <div className="lbl"><span>{l.buy}</span><b dir="ltr">{big(ls.buyTurnoverEgp)}</b></div><div className="lbl"><span>{l.sell}</span><b dir="ltr">{big(ls.sellTurnoverEgp)}</b></div></div>
      <div className="card"><h2>{l.audit} · {l.score} {au.auditScore}/100</h2><p className="note" style={{ marginTop: 0 }}><Tx lang={lang} text={au.verificationLabelAr} /></p>{au.checks.filter((c: A) => c.status !== 'INFO').map((c: A) => <div className="lbl" key={c.id}><span style={{ flex: 1 }}><Tx lang={lang} text={c.labelAr} /></span><b className={c.status === 'PASS' ? 'up' : 'dn'}>{c.status}</b></div>)}</div></>
  }}</Wrap>
}

function Levels({ a, l }: { a: A; l: typeof L.ar }) {
  return <div className="grid" style={{ marginTop: 8, gridTemplateColumns: 'repeat(auto-fit,minmax(110px,1fr))' }} dir="ltr">
    <div><small className="mut">{l.entry}</small><br /><b>{f2(a.entryLow)}-{f2(a.entryHigh)}</b></div><div><small className="mut">{l.stop}</small><br /><b className="dn">{f2(a.stopLoss)} ({a.stopLossPercent}%)</b></div>
    <div><small className="mut">{l.t1}</small><br /><b className="up">{f2(a.target1)} (+{a.target1Percent}%)</b></div><div><small className="mut">{l.t2}</small><br /><b className="up">{f2(a.target2)} (+{a.target2Percent}%)</b></div><div><small className="mut">{l.rr}</small><br /><b>{a.riskRewardT1}:1</b></div></div>
}

export function Setups({ lang }: { lang: string }) {
  const l = L[lang as 'ar' | 'en']; const [open, setOpen] = useState<string>('')
  return <Wrap name="setups" lang={lang}>{(d) => <>
    <div className="card"><h2>{l.regime}: {d.marketRegime?.status}</h2><p className="note" style={{ marginTop: 0 }}><Tx lang={lang} text={d.marketRegime?.guidanceAr} /></p><p className="note">{l.maxRisk}: {d.marketRegime?.maxRecommendedRiskPct}% · {d.sessionDateCairo}</p></div>
    <h2 style={{ fontSize: 15 }}>{l.buyNow} ({d.buySetups.length})</h2>
    {d.buySetups.map((b: A) => <div className="card" key={b.symbol} onClick={() => setOpen(open === b.symbol ? '' : b.symbol)} style={{ cursor: 'pointer' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}><div><b>{b.symbol}</b> <span className="mut"><Tx lang={lang} text={arName(b.symbol, b.nameAr, lang)} /></span></div><b style={{ color: 'var(--ac)' }}>{b.grade} · {b.passedChecks}/{b.totalChecks}</b></div>
      <div className="note" dir="ltr">{f2(b.referencePrice)} ({b.changePercent}%) · <Tx lang={lang} text={b.setupPatternAr} /></div><Levels a={b} l={l} />
      {open === b.symbol && <><p className="note"><b>{l.thesis}:</b> <Tx lang={lang} text={b.thesisAr} /></p><p className="note"><b>{l.plan}:</b> <Tx lang={lang} text={b.exitPlanAr} /></p><p className="note"><Tx lang={lang} text={b.invalidationAr} /></p>
        <div style={{ marginTop: 6 }}><b style={{ fontSize: 13 }}>{l.checks}</b>{b.checks.map((c: A) => <div className="lbl" key={c.id}><span style={{ flex: 1 }}><Tx lang={lang} text={c.labelAr} /></span><span className={c.passed ? 'up' : 'dn'} dir="ltr">{c.valueText}</span></div>)}</div></>}</div>)}
    <h2 style={{ fontSize: 15 }}>{l.exit} ({d.exitSignals.length})</h2>
    {d.exitSignals.map((e: A) => <div className="card" key={e.symbol}><div style={{ display: 'flex', justifyContent: 'space-between' }}><div><b>{e.symbol}</b> <span className="mut"><Tx lang={lang} text={arName(e.symbol, e.nameAr, lang)} /></span></div><b className="dn">{e.action}</b></div><p className="note"><Tx lang={lang} text={e.reasonAr} /></p><p className="note"><Tx lang={lang} text={e.actionPlanAr} /></p></div>)}
    <h2 style={{ fontSize: 15 }}>{l.rej}</h2><div className="card">{d.rejectedCandidates.map((r: A) => <div className="lbl" key={r.symbol}><span><b>{r.symbol}</b> <small className="mut"><Tx lang={lang} text={r.primaryReasonAr} /></small></span></div>)}</div>
    <p className="note"><Tx lang={lang} text={d.methodologyNoteAr} /></p></>}</Wrap>
}

export function Tomorrow({ lang }: { lang: string }) {
  const l = L[lang as 'ar' | 'en']; const [open, setOpen] = useState('')
  return <Wrap name="tomorrow" lang={lang}>{(d) => { const m = d.marketSummary; return <>
    <div className="card"><h2>{l.mood}: <Tx lang={lang} text={m.marketMoodAr} /></h2><p className="note" style={{ marginTop: 0 }}><Tx lang={lang} text={m.overallGuidanceAr} /></p><p className="note"><Tx lang={lang} text={m.smartMoneySummaryAr} /></p>
      <p className="note"><b>{l.lead}:</b> <Tx lang={lang} text={m.leadingSectorsAr?.join('، ')} /><br /><b>{l.lag}:</b> <Tx lang={lang} text={m.laggingSectorsAr?.join('، ')} /></p></div>
    <h2 style={{ fontSize: 15 }}>{l.top} ({d.topIdeas.length})</h2>
    {d.topIdeas.map((i: A) => <div className="card" key={i.id} onClick={() => setOpen(open === i.id ? '' : i.id)} style={{ cursor: 'pointer' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}><div><b>{i.symbol}</b> <span className="mut"><Tx lang={lang} text={arName(i.symbol, i.companyNameAr, lang)} /></span></div><b className={i.changePercent >= 0 ? 'up' : 'dn'} dir="ltr">{f2(i.currentPrice)} ({i.changePercent}%)</b></div>
      <p className="note">{i.opportunityType} · {i.expectedDirection} — <Tx lang={lang} text={i.primaryReasonAr} /></p>
      {i.entryZone && <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(110px,1fr))' }} dir="ltr"><div><small className="mut">{l.entry}</small><br /><b>{f2(i.entryZone.low)}-{f2(i.entryZone.high)}</b></div><div><small className="mut">{l.stop}</small><br /><b className="dn">{f2(i.stopLoss?.price)}</b></div><div><small className="mut">{l.t1}</small><br /><b className="up">{f2(i.targets?.target1)}</b></div><div><small className="mut">{l.t2}</small><br /><b className="up">{f2(i.targets?.target2)}</b></div></div>}
      {open === i.id && <><p className="note"><b>{l.scen}:</b> <Tx lang={lang} text={i.tomorrowScenarioAr} /></p><p className="note"><Tx lang={lang} text={i.technicalSummaryAr} /></p><p className="note"><Tx lang={lang} text={i.smartMoneyFlowNoteAr} /></p><p className="note"><Tx lang={lang} text={i.newsVsTechnicalVerdictAr} /></p></>}</div>)}
    <h2 style={{ fontSize: 15 }}>{l.watch}</h2><div className="card">{d.watchlistCandidates.map((w: A, k: number) => <div className="lbl" key={w.symbol + k}><span style={{ flex: 1 }}><b>{w.symbol}</b> <small className="mut"><Tx lang={lang} text={w.noteAr || w.primaryReasonAr || w.reasonAr || ''} /></small></span></div>)}</div>
    <h2 style={{ fontSize: 15 }}>{l.radar}</h2><div className="card">{d.newsImpactRadar.slice(0, 10).map((n: A) => <a key={n.newsId} href={n.sourceUrl} target="_blank" rel="noopener noreferrer" className="row" style={{ textDecoration: 'none', color: 'inherit' }}><div className="n"><b style={{ whiteSpace: 'normal' }}><Tx lang={lang} text={cut(n.title)} /></b><small>{n.impactClassification} · <Tx lang={lang} text={n.materialityLabelAr} /> · {l.src} ↗</small></div></a>)}</div>
    {(d.positiveNewsStocks.length > 0 || d.negativeNewsStocks.length > 0) && <div className="card"><h2>{l.pos}</h2>{d.positiveNewsStocks.map((n: A, k: number) => <div className="lbl" key={k}><span style={{ flex: 1 }}><b>{n.symbol}</b> <small className="mut"><Tx lang={lang} text={cut(n.headline)} /></small></span></div>)}<h2 style={{ marginTop: 12 }}>{l.neg}</h2>{d.negativeNewsStocks.map((n: A, k: number) => <div className="lbl" key={k}><span style={{ flex: 1 }}><b>{n.symbol}</b> <small className="mut"><Tx lang={lang} text={cut(n.headline)} /></small></span></div>)}</div>}
    <p className="note"><Tx lang={lang} text={d.methodologyDisclaimerAr} /></p></> }}</Wrap>
}
