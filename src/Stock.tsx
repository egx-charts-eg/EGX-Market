import { createChart, CandlestickSeries, HistogramSeries, LineSeries, LineStyle, type IChartApi, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { boll, macd, read, rsi, sma, weekly, type Bar } from './ind'
import { NewsList } from './Relay'
import { Pill, big, fmt, nm, type Alert, type Pick, type Row, type Trade } from './util'

type M = { pe?: number; pb?: number; eps?: number; roe?: number; dy?: number; de?: number; pw?: number; pm?: number; py?: number }
const X = {
  ar: { back: 'رجوع', overview: 'نظرة عامة', levels: 'المستويات', fund: 'الأساسي', act: 'تنبيه وصفقة', trend: 'الاتجاه', up: 'صاعد', down: 'هابط', side: 'عرضي', mom: 'الزخم', hot: 'تشبع شرائي', cold: 'تشبع بيعي', pos: 'إيجابي', neg: 'سلبي', neutral: 'محايد', vol: 'إشارة الحجم', high: 'مرتفع', normal: 'عادي', low: 'ضعيف', vs: 'مقارنة بمتوسط 20 يوم', atr: 'التذبذب ATR(14)', macdL: 'مؤشر MACD', hist: 'هيستوجرام', pivots: 'نقاط المحور (من آخر جلسة)', sup: 'دعوم', res: 'مقاومات', r52: 'مدى 52 أسبوع', d: 'يومي', w: 'أسبوعي', ind: 'المؤشرات', levelsBtn: 'مستويات', volume: 'حجم', keyStats: 'بيانات رئيسية', pe: 'مكرر الربحية P/E', pb: 'مكرر القيمة الدفترية P/B', eps: 'ربحية السهم EPS', roe: 'العائد على حقوق الملكية', dy: 'عائد التوزيعات', de: 'الدين/حقوق الملكية', perf: 'الأداء', pw: 'أسبوع', pm: 'شهر', py: 'منذ بداية السنة', noFund: 'بيانات أساسية غير متاحة لهذا السهم حاليا.', desc: 'قراءة وصفية للمؤشرات، مش توصية ولا توقع.', sig: 'خط الإشارة', line: 'خط MACD', ent: 'منطقة الدخول', tradeLv: 'مستويات الصفقة المقترحة', noPick: 'السهم مش في فلتر الفرص حاليا، فمفيش مستويات صفقة.', delayed: 'متأخر ~15 دقيقة', bars: 'آخر شمعة يومية', intraday: 'الإطارات اللحظية (1د/5د/1س) بتتفعل مع المصدر اللحظي.', range: 'نطاق اليوم', liq: 'السيولة', nobars: 'مفيش بيانات تاريخية لهذا السهم، بس الأسعار والبيانات الأساسية شغالة.' },
  en: { back: 'Back', overview: 'Overview', levels: 'Levels', fund: 'Fundamentals', act: 'Alert & trade', trend: 'Trend', up: 'Up', down: 'Down', side: 'Sideways', mom: 'Momentum', hot: 'Overbought', cold: 'Oversold', pos: 'Positive', neg: 'Negative', neutral: 'Neutral', vol: 'Volume signal', high: 'High', normal: 'Normal', low: 'Weak', vs: 'vs 20-day average', atr: 'Volatility ATR(14)', macdL: 'MACD', hist: 'Histogram', pivots: 'Pivot points (last session)', sup: 'Supports', res: 'Resistances', r52: '52-week range', d: 'Daily', w: 'Weekly', ind: 'Indicators', levelsBtn: 'Levels', volume: 'Volume', keyStats: 'Key stats', pe: 'P/E', pb: 'P/B', eps: 'EPS', roe: 'Return on equity', dy: 'Dividend yield', de: 'Debt / equity', perf: 'Performance', pw: 'Week', pm: 'Month', py: 'Year to date', noFund: 'No fundamentals available for this stock yet.', desc: 'A plain reading of the indicators. Not a recommendation or forecast.', sig: 'Signal', line: 'MACD line', ent: 'Entry zone', tradeLv: 'Suggested trade levels', noPick: 'This stock is not in the current screen, so there are no trade levels.', delayed: 'Delayed ~15 min', bars: 'Last daily bar', intraday: 'Intraday timeframes (1m/5m/1h) turn on with the live source.', range: 'Day range', liq: 'Turnover', nobars: 'No price history for this stock; prices and fundamentals still work.' }
}

export function Detail({ r, t, lang, close, addTrade, addAlert, fav, toggleFav, askAi }: { askAi: (s: string) => void; r: Row; t: Record<string, string>; lang: string; close: () => void; addTrade: (x: Trade) => void; addAlert: (a: Alert) => void; fav: boolean; toggleFav: () => void }) {
  const x = X[lang as 'ar' | 'en']; const [tab, setTab] = useState('overview')
  const [bars, setBars] = useState<Bar[] | null | undefined>(undefined)
  const [pk, setPk] = useState<Pick | null>(null); const [met, setMet] = useState<M | null>(null)
  const [ap, setAp] = useState(''); const [qty, setQty] = useState(''); const [bp, setBp] = useState('')
  useEffect(() => { document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = '' } }, [])
  useEffect(() => {
    setBars(undefined); setPk(null); setMet(null)
    fetch(`data/h/${r.t}.json`).then(q => q.ok ? q.json() : null).then(setBars).catch(() => setBars(null))
    fetch('data/scan.json').then(q => q.json()).then(s => setPk((s.picks as Pick[]).find(p => p.t === r.t) || null)).catch(() => {})
    fetch('data/relay/overview.json').then(q => q.ok ? q.json() : null).then(o => setMet(o?.data?.metrics?.[r.t] || null)).catch(() => {})
  }, [r.t])
  const rd = useMemo(() => bars && bars.length > 60 ? read(bars) : null, [bars])
  const tabs: [string, string][] = [['overview', x.overview], ['levels', x.levels], ['fund', x.fund], ['act', x.act]]
  return <div className="page"><div className="topbar">
    <button className="ib" onClick={close} aria-label={x.back}>{lang === 'ar' ? '→' : '←'}</button>
    <div className="tt"><b>{r.t}</b><small>{nm(r, lang)}</small></div>
    <button className={'ib' + (fav ? ' on' : '')} onClick={toggleFav} aria-label="favorite">{fav ? '★' : '☆'}</button></div>
    <div className="pad">
      <div className="hero"><div className="bigp" dir="ltr">{fmt(r.p)}<small> {t.egp}</small></div><Pill n={r.ch} />
        <span className="badge">{r.src === 'live' ? '● LIVE' : x.delayed}</span></div>
      <ChartBox bars={bars} x={x} t={t} sym={r.t} lang={lang} />
      <div className="strip"><div><small>{t.hi}</small><b className="up" dir="ltr">{fmt(r.h)}</b></div><div><small>{t.lo}</small><b className="dn" dir="ltr">{fmt(r.l)}</b></div><div><small>{t.open}</small><b dir="ltr">{fmt(r.o)}</b></div><div><small>{x.liq}</small><b dir="ltr">{big(r.val)}</b></div><div><small>{t.vol}</small><b dir="ltr">{big(r.v)}</b></div></div>
      <NewsList lang={lang} limit={8} match={{ t: r.t, ar: r.ar || '' }} title={lang === 'ar' ? 'أخبار السهم' : 'Stock news'} />
      <div className="seg">{tabs.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === 'overview' && (rd ? <Indicators rd={rd} x={x} /> : <p className="note">{bars === undefined ? t.loading : x.nobars}</p>)}
      {tab === 'levels' && <Levels rd={rd} pk={pk} r={r} x={x} t={t} />}
      {tab === 'fund' && <Fund r={r} met={met} rd={rd} x={x} t={t} />}
      {tab === 'act' && <>
        <div className="card"><h2>{t.alerts}</h2><div className="frm"><input type="number" inputMode="decimal" placeholder={t.price} value={ap} onChange={e => setAp(e.target.value)} />
          <button className="btn up" onClick={() => +ap > 0 && (addAlert({ t: r.t, dir: 'above', px: +ap }), setAp(''))}>▲ {t.alertAbove}</button><button className="btn dn" onClick={() => +ap > 0 && (addAlert({ t: r.t, dir: 'below', px: +ap }), setAp(''))}>▼ {t.alertBelow}</button></div><p className="note">{t.alertNote}</p></div>
        <div className="card"><h2>{t.addTrade}</h2><div className="frm"><input type="number" inputMode="decimal" placeholder={t.qty} value={qty} onChange={e => setQty(e.target.value)} /><input type="number" inputMode="decimal" placeholder={t.buy} value={bp} onChange={e => setBp(e.target.value)} /><button className="btn pri" onClick={() => +qty > 0 && +bp > 0 && addTrade({ t: r.t, qty: +qty, buy: +bp, at: Date.now() })}>{t.addBtn}</button></div></div>
        <div className="card"><h2>{t.ai}</h2><button className="btn pri" onClick={() => askAi(r.t)}>{t.aiBtn}</button><p className="note">{lang === 'ar' ? 'بيفتح المساعد على السهم ده.' : 'Opens the assistant on this stock.'}</p></div></>}
      <p className="note">{t.scoreNote}</p>
    </div></div>
}

function Gauge({ v, lo, hi, mark }: { v: number; lo: number; hi: number; mark?: number[] }) {
  const pct = (n: number) => Math.max(0, Math.min(100, (n - lo) / (hi - lo) * 100))
  return <div className="gauge"><i style={{ insetInlineStart: pct(v) + '%' }} />{mark?.map(m => <u key={m} style={{ insetInlineStart: pct(m) + '%' }} />)}</div>
}

function Indicators({ rd, x }: { rd: ReturnType<typeof read>; x: typeof X.ar }) {
  const trendCls = rd.trend === 'up' ? 'up' : rd.trend === 'down' ? 'dn' : 'fl'
  return <><div className="cards2">
    <div className="mini"><small>{x.trend}</small><span className={'pill ' + trendCls}>{x[rd.trend as 'up']}</span><div className="kv" dir="ltr"><span>SMA20 {fmt(rd.s20)}</span><span>SMA50 {fmt(rd.s50)}</span>{!isNaN(rd.s200) && <span>SMA200 {fmt(rd.s200)}</span>}</div></div>
    <div className="mini"><small>RSI(14)</small><b dir="ltr">{fmt(rd.rsi, 1)}</b><Gauge v={rd.rsi} lo={0} hi={100} mark={[30, 70]} /><span className="mut sm">{x[rd.mom as 'pos']}</span></div>
    <div className="mini"><small>{x.macdL}</small><span className={'pill ' + (rd.hist >= 0 ? 'up' : 'dn')} dir="ltr">{rd.hist >= 0 ? '+' : ''}{fmt(rd.hist)}</span><div className="kv" dir="ltr"><span>{x.line} {fmt(rd.macd)}</span><span>{x.sig} {fmt(rd.sig)}</span></div></div>
    <div className="mini"><small>{x.vol}</small><b>{x[rd.vol as 'high']}</b><div className="kv" dir="ltr"><span>{fmt(rd.rvol)}× {x.vs}</span></div></div>
    <div className="mini"><small>{x.atr}</small><b dir="ltr">{fmt(rd.atr)}</b><div className="kv" dir="ltr"><span>{fmt(rd.atrPct)}%</span></div></div>
    <div className="mini"><small>{x.r52}</small><b dir="ltr">{fmt(rd.lo52)} - {fmt(rd.hi52)}</b><Gauge v={rd.px} lo={rd.lo52} hi={rd.hi52} /></div></div><p className="note">{x.desc}</p></>
}

function Levels({ rd, pk, r, x, t }: { rd: ReturnType<typeof read> | null; pk: Pick | null; r: Row; x: typeof X.ar; t: Record<string, string> }) {
  return <>
    {pk ? <div className="card"><h2>{x.tradeLv} · {pk.score}/100</h2>
      <div className="rrbar"><i className="sl" /><i className="en" /><i className="tg" /></div>
      <div className="lv" dir="ltr"><div className="b sl"><small>{t.stop}</small><b>{fmt(pk.stop)}</b><span>-{pk.riskPct}%</span></div><div className="b en"><small>{x.ent}</small><b>{fmt(pk.entryLo)} - {fmt(pk.entryHi)}</b><span>{r.p < pk.entryLo ? t.zoneBelow : r.p > pk.entryHi ? t.zoneAbove : t.zoneIn}</span></div><div className="b tg"><small>{t.tgt} 1</small><b>{fmt(pk.t1)}</b><span>+{fmt((pk.t1 / ((pk.entryLo + pk.entryHi) / 2) - 1) * 100, 1)}%</span></div><div className="b tg"><small>{t.tgt} 2</small><b>{fmt(pk.t2)}</b><span>+{fmt((pk.t2 / ((pk.entryLo + pk.entryHi) / 2) - 1) * 100, 1)}%</span></div></div>
      <p className="note">{pk.tags.map(g => t[g]).join(' · ')}</p></div> : <div className="card"><p className="note">{x.noPick}</p></div>}
    {rd && <div className="card"><h2>{x.pivots}</h2>
      {[['R3', rd.piv.r3, 'up'], ['R2', rd.piv.r2, 'up'], ['R1', rd.piv.r1, 'up'], ['P', rd.piv.p, ''], ['S1', rd.piv.s1, 'dn'], ['S2', rd.piv.s2, 'dn'], ['S3', rd.piv.s3, 'dn']].map(([k, v, c]) => <div className="lbl" key={k as string}><span className="mut">{k}</span><b className={c as string} dir="ltr">{fmt(v as number)}</b></div>)}</div>}</>
}

function Fund({ r, met, rd, x, t }: { r: Row; met: M | null; rd: ReturnType<typeof read> | null; x: typeof X.ar; t: Record<string, string> }) {
  const f = (v: number | null | undefined, d = 2, s = '') => v == null || isNaN(v as number) ? '-' : fmt(v, d) + s
  const perf = (v: number | null | undefined) => v == null ? <span className="mut">-</span> : <Pill n={v} />
  return <>
    <div className="card"><h2>{x.keyStats}</h2>
      {[[t.mcap, r.mc ? big(r.mc) : '-'], [x.pe, f(met?.pe)], [x.pb, f(met?.pb)], [x.eps, f(met?.eps)], [x.roe, f(met?.roe, 1, '%')], [x.dy, f(met?.dy, 2, '%')], [x.de, f(met?.de)], [x.r52, rd ? `${fmt(rd.lo52)} - ${fmt(rd.hi52)}` : '-']].map(([a, b]) => <div className="lbl" key={a}><span className="mut">{a}</span><b dir="ltr">{b}</b></div>)}
      {!met && <p className="note">{x.noFund}</p>}</div>
    <div className="card"><h2>{x.perf}</h2><div className="lbl"><span className="mut">{x.pw}</span>{perf(met?.pw)}</div><div className="lbl"><span className="mut">{x.pm}</span>{perf(met?.pm)}</div><div className="lbl"><span className="mut">{x.py}</span>{perf(met?.py)}</div></div></>
}

type Dr = { k: 'line' | 'h' | 'rect' | 'pen'; c: string; pts: { l: number; p: number }[] }
const COLORS = ['#f59e0b', '#3b82f6', '#16a34a', '#dc2626', '#a855f7']
function ChartBox({ bars, x, t, sym, lang }: { bars: Bar[] | null | undefined; x: typeof X.ar; t: Record<string, string>; sym: string; lang: string }) {
  const ar = lang === 'ar'
  const [full, setFull] = useState(false)
  const chR = useRef<IChartApi | null>(null), srR = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const [, bump] = useState(0)
  const [tool, setTool] = useState<'' | Dr['k']>(''); const [col, setCol] = useState(COLORS[0]); const [cur, setCur] = useState<Dr | null>(null)
  const dkey = (tfv: string) => `dr:${sym}:${tfv}`
  const [drs, setDrs] = useState<Dr[]>([])

  const [rng, setRng] = useState(126); const [tf, setTf] = useState<'d' | 'w'>('d')
  const [on, setOn] = useState<Record<string, boolean>>(() => { try { return JSON.parse(localStorage.getItem('ind') || '') } catch { return { s20: true, s50: true, vol: true } } })
  const [ref, setRef] = useState<HTMLDivElement | null>(null)
  const set = (k: string) => setOn(o => { const n = { ...o, [k]: !o[k] }; localStorage.setItem('ind', JSON.stringify(n)); return n })
  const data = useMemo(() => bars ? (tf === 'w' ? weekly(bars) : bars) : null, [bars, tf])
  useEffect(() => { try { setDrs(JSON.parse(localStorage.getItem(dkey(tf)) || '[]')) } catch { setDrs([]) } }, [sym, tf])
  const saveD = (d: Dr[]) => { setDrs(d); try { localStorage.setItem(dkey(tf), JSON.stringify(d)) } catch { /* full */ } }
  useEffect(() => { if (!full) return; document.body.classList.add('fs'); return () => document.body.classList.remove('fs') }, [full])
  useEffect(() => {
    if (!ref || !data || data.length < 5) return
    const dark = document.documentElement.dataset.theme === 'dark'
    const col = dark ? { tx: '#94a3b8', gr: '#1e293b' } : { tx: '#64748b', gr: '#eef2f7' }
    const panes = 1 + (on.rsi ? 1 : 0) + (on.macd ? 1 : 0)
    const ch = createChart(ref, { height: full ? Math.max(260, window.innerHeight - 230 - (panes - 1) * 100) : 300 + (panes - 1) * 120, layout: { background: { color: 'transparent' }, textColor: col.tx, panes: { separatorColor: col.gr } }, grid: { vertLines: { color: col.gr }, horzLines: { color: col.gr } }, rightPriceScale: { borderVisible: false }, timeScale: { borderVisible: false }, crosshair: { mode: 0 } })
    const c = ch.addSeries(CandlestickSeries, { upColor: '#16a34a', downColor: '#dc2626', borderVisible: false, wickUpColor: '#16a34a', wickDownColor: '#dc2626' })
    const T = (b: Bar) => b[0] as UTCTimestamp
    chR.current = ch; srR.current = c
    ch.timeScale().subscribeVisibleLogicalRangeChange(() => bump(n => n + 1))
    c.setData(data.map(b => ({ time: T(b), open: b[1], high: b[2], low: b[3], close: b[4] })))
    const closes = data.map(b => b[4])
    const line = (vals: number[], color: string, pane = 0, w: 1 | 2 = 1, dash = false) => { const l = ch.addSeries(LineSeries, { color, lineWidth: w, priceLineVisible: false, lastValueVisible: false, lineStyle: dash ? LineStyle.Dashed : LineStyle.Solid }, pane); l.setData(data.map((b, i) => ({ time: T(b), value: vals[i] })).filter(p => !isNaN(p.value))); return l }
    if (on.s20) line(sma(closes, 20), '#f59e0b'); if (on.s50) line(sma(closes, 50), '#3b82f6'); if (on.s200) line(sma(closes, 200), '#a855f7')
    if (on.bb) { const b = boll(closes); line(b.up, '#94a3b8', 0, 1, true); line(b.lo, '#94a3b8', 0, 1, true) }
    if (on.vol) { const v = ch.addSeries(HistogramSeries, { priceFormat: { type: 'volume' }, priceScaleId: 'v', lastValueVisible: false, priceLineVisible: false }); ch.priceScale('v').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } }); v.setData(data.map(b => ({ time: T(b), value: b[5], color: b[4] >= b[1] ? '#16a34a44' : '#dc262644' }))) }
    let pane = 1
    if (on.rsi) { const rs = rsi(closes); const l = line(rs, '#0ea5e9', pane, 2); l.createPriceLine({ price: 70, color: '#dc262688', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '' }); l.createPriceLine({ price: 30, color: '#16a34a88', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '' }); pane++ }
    if (on.macd) { const m = macd(closes); const h = ch.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, pane); h.setData(data.map((b, i) => ({ time: T(b), value: m.hist[i], color: m.hist[i] >= 0 ? '#16a34a88' : '#dc262688' })).filter(p => !isNaN(p.value))); line(m.line, '#0ea5e9', pane); line(m.sig, '#f59e0b', pane) }
    if (on.lv) { const rr = read(data); for (const [v, cl] of [[rr.piv.r1, '#dc2626'], [rr.piv.s1, '#16a34a'], [rr.hi52, '#dc262666'], [rr.lo52, '#16a34a66']] as const) c.createPriceLine({ price: v, color: cl, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '' }) }
    const n = tf === 'w' ? Math.round(rng / 5) : rng
    ch.timeScale().setVisibleLogicalRange({ from: Math.max(0, data.length - n), to: data.length + 2 })
    const ro = new ResizeObserver(() => ch.applyOptions({ width: ref.clientWidth })); ro.observe(ref)
    return () => { ro.disconnect(); ch.remove() }
  }, [ref, data, on, rng, tf, full])
  if (bars === undefined) return <div className="card"><p className="note">{t.loading}</p></div>
  if (!bars) return <div className="card"><p className="note">{t.chartNo}</p></div>
  const tog: [string, string][] = [['s20', ar ? 'متوسط 20' : 'SMA20'], ['s50', ar ? 'متوسط 50' : 'SMA50'], ['s200', ar ? 'متوسط 200' : 'SMA200'], ['bb', ar ? 'بولينجر' : 'Bollinger'], ['vol', x.volume], ['rsi', 'RSI'], ['macd', 'MACD'], ['lv', x.levelsBtn]]
  const ev = (e: React.PointerEvent) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); const px = e.clientX - r.left, py = e.clientY - r.top; const l = chR.current?.timeScale().coordinateToLogical(px), p = srR.current?.coordinateToPrice(py); return l == null || p == null ? null : { l: l as number, p: p as number } }
  const xy = (q: { l: number; p: number }) => ({ x: chR.current?.timeScale().logicalToCoordinate(q.l as never) ?? -99, y: srR.current?.priceToCoordinate(q.p) ?? -99 })
  const down = (e: React.PointerEvent) => { if (!tool) return; const q = ev(e); if (!q) return; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); setCur({ k: tool, c: col, pts: tool === 'pen' ? [q] : [q, q] }) }
  const move = (e: React.PointerEvent) => { if (!cur) return; const q = ev(e); if (!q) return; setCur(cur.k === 'pen' ? { ...cur, pts: [...cur.pts, q] } : { ...cur, pts: [cur.pts[0], q] }) }
  const up = () => { if (cur) { saveD([...drs, cur]); setCur(null) } }
  const shape = (d: Dr, i: number) => { const P = d.pts.map(xy), a0 = P[0], b0 = P[P.length - 1]; const w = chR.current ? (ref?.clientWidth || 0) : 0
    if (d.k === 'h') return <line key={i} x1={0} x2={w} y1={a0.y} y2={a0.y} stroke={d.c} strokeWidth={1.6} strokeDasharray="6 4" />
    if (d.k === 'line') return <line key={i} x1={a0.x} y1={a0.y} x2={b0.x} y2={b0.y} stroke={d.c} strokeWidth={2} strokeLinecap="round" />
    if (d.k === 'rect') return <rect key={i} x={Math.min(a0.x, b0.x)} y={Math.min(a0.y, b0.y)} width={Math.abs(a0.x - b0.x)} height={Math.abs(a0.y - b0.y)} fill={d.c + '22'} stroke={d.c} strokeWidth={1.6} />
    return <polyline key={i} points={P.map(q => q.x + ',' + q.y).join(' ')} fill="none" stroke={d.c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /> }
  const tools: [Dr['k'], string][] = [['line', ar ? 'خط' : 'Line'], ['h', ar ? 'أفقي' : 'Level'], ['rect', ar ? 'مستطيل' : 'Box'], ['pen', ar ? 'قلم' : 'Pen']]
  return <div className={'card chartbox' + (full ? ' full' : '')}>
    <div className="chips"><button className={tf === 'd' ? 'on' : ''} onClick={() => setTf('d')}>{x.d}</button><button className={tf === 'w' ? 'on' : ''} onClick={() => setTf('w')}>{x.w}</button><span className="sp" />{[[22, '1M'], [66, '3M'], [126, '6M'], [252, '1Y'], [504, '2Y']].map(([n, l]) => <button key={l} className={rng === n ? 'on' : ''} onClick={() => setRng(n as number)}>{l}</button>)}<button onClick={() => setFull(f => !f)}>{full ? (ar ? 'إغلاق' : 'Close') : (ar ? 'ملء الشاشة' : 'Fullscreen')}</button></div>
    <div className="cwrap" onPointerMove={() => bump(n => n + 1)} onWheel={() => bump(n => n + 1)}><div ref={setRef} dir="ltr" />
      <svg className={'ov' + (tool ? ' act' : '')} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>{[...drs, ...(cur ? [cur] : [])].map(shape)}</svg></div>
    <div className="chips tog">{tog.map(([k, l]) => <button key={k} className={on[k] ? 'on' : ''} onClick={() => set(k)}>{l}</button>)}</div>
    <div className="chips tog"><b className="sm mut" style={{ alignSelf: 'center' }}>{ar ? 'رسم' : 'Draw'}</b>{tools.map(([k, l]) => <button key={k} className={tool === k ? 'on' : ''} onClick={() => setTool(tool === k ? '' : k)}>{l}</button>)}
      {COLORS.map(c => <button key={c} aria-label={c} className={'dot' + (col === c ? ' sel' : '')} style={{ background: c }} onClick={() => setCol(c)} />)}
      <button onClick={() => saveD(drs.slice(0, -1))}>{ar ? 'تراجع' : 'Undo'}</button><button onClick={() => saveD([])}>{ar ? 'مسح الكل' : 'Clear'}</button></div>
    <p className="note">{x.bars}: {new Date(bars[bars.length - 1][0] * 1000).toISOString().slice(0, 10)}</p></div>
}
