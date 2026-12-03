import { createChart, CandlestickSeries, HistogramSeries, LineSeries, type UTCTimestamp } from 'lightweight-charts'
import { useEffect, useMemo, useState } from 'react'
import { Investors, NewsList, Setups, Tomorrow } from './Relay'

type Row = { t: string; en: string; ar: string; sec: string; secAr: string; p: number; ch: number; v: number; val: number; mc: number; h: number; l: number; o: number; src?: string; age?: number }
type Idx = { t: string; name: string; p: number; ch: number }
type Trade = { t: string; qty: number; buy: number; at: number }
type Pick = { t: string; score: number; tags: string[]; last: number; date: number; entryLo: number; entryHi: number; stop: number; t1: number; t2: number; riskPct: number; rsi: number; s50: number; s200: number }
type Scan = { asOf: number; picks: Pick[]; excluded: { t: string; why: string[] }[] }
type Alert = { t: string; dir: 'above' | 'below'; px: number; fired?: number }
type Data = { updated: string; delayed?: boolean; rows: Row[]; indices: Idx[] }

const T: Record<string, Record<string, string>> = {
  ar: { home: 'الرئيسية', market: 'السوق', opp: 'الفرص', more: 'المزيد', fav: 'المفضلة', indices: 'المؤشرات', breadth: 'اتساع السوق', up: 'صاعد', flat: 'ثابت', down: 'هابط', turnover: 'قيمة التداول', gainers: 'الأكثر ارتفاعا', losers: 'الأكثر انخفاضا', liquid: 'الأكثر سيولة', az: 'أ-ي', search: 'ابحث بالاسم أو الرمز', all: 'الكل', sectors: 'القطاعات', price: 'السعر', vol: 'الحجم', value: 'القيمة', mcap: 'القيمة السوقية', hi: 'أعلى', lo: 'أدنى', open: 'الافتتاح', theme: 'المظهر', lang: 'اللغة', auto: 'تلقائي', dark: 'داكن', light: 'فاتح', delayed: 'الأسعار متأخرة حوالي 15 دقيقة. ليست نصيحة استثمارية. تأكد من السعر في تطبيق شركة الوساطة قبل التداول.', updated: 'آخر تحديث', soon: 'قريبا', nofav: 'ما فيش أسهم في المفضلة. اضغط النجمة جنب أي سهم.', egp: 'ج.م', close: 'إغلاق', tools: 'الأدوات', soonList: 'قريبا: الأخبار الرسمية، ملخص المستثمرين، سجل التحليلات، الحسابات والمزامنة، الإشعارات، التحليل بالذكاء الاصطناعي.', oppSoon: 'سكانر الفرص قيد البناء. هيظهر هنا مع سعر الدخول ووقف الخسارة والهدف، ومعلّم إنه إشارة سعرية مش ضمان.', chart: 'الشارت', chartNo: 'مفيش بيانات تاريخية لهذا السهم', daily: 'شارت يومي', lastBar: 'آخر شمعة',  scoreNote: 'فلتر سعري قائم على قواعد على الشموع اليومية المؤكدة. الدرجة من 100 مجرد تجميع لشروط فنية، مش توقع ومش ضمان. اختبارات سابقة ما أثبتتش ميزة تنبؤية.', asOf: 'بيانات حتى', entry: 'دخول', stop: 'وقف الخسارة', tgt: 'هدف', risk: 'المخاطرة', excl: 'مستبعد', exclN: 'أسهم مستبعدة', trades: 'الصفقات المفتوحة', addTrade: 'إضافة صفقة', qty: 'الكمية', buy: 'سعر الشراء', pl: 'الربح/الخسارة', del: 'حذف', noTrades: 'ما فيش صفقات. أضف صفقة من تفاصيل السهم.', analysis: 'تحليل فني', aboveSma50: 'فوق متوسط 50', sma50AboveSma200: 'متوسط 50 فوق 200', rsiHealthy: 'RSI صحي', near20dHigh: 'قرب أعلى 20 يوم', volumeUp: 'حجم أعلى من المعتاد', near52wHigh: 'قرب أعلى سنة', illiquid: 'سيولة ضعيفة', lowScore: 'درجة أقل من 60', wideStop: 'وقف الخسارة بعيد', stale: 'بيانات قديمة', short: 'تاريخ قصير', mismatch: 'سعر لا يطابق', noScan: 'السهم غير مدرج في الفرص الحالية', basis: 'المستويات محسوبة من إغلاق', nowP: 'السعر الآن', extended: 'مرتفع بالفعل (بعيد عن نقطة الدخول)', rulesNote: 'هذه المستويات تُحسب كل يوم من آخر إغلاق مؤكد بقاعدة بسيطة (ATR)، وهي مختلفة عن سجل التوصيات في موقع الشارتس. قد يختلف السهم بين الاثنين.', addBtn: 'أضف صفقة' , alerts: 'التنبيهات', alertAbove: 'ينبهني لما السعر يعدّي', alertBelow: 'ينبهني لما السعر ينزل عن', addAlert: 'أضف تنبيه', fired: 'اتفعّل', noAlerts: 'ما فيش تنبيهات.', alertNote: 'التنبيهات بتشتغل والتطبيق مفتوح. الإشعار وهو مقفول محتاج سيرفر (مرحلة الحسابات).', zoneBelow: 'السعر تحت منطقة الدخول', zoneIn: 'السعر جوه منطقة الدخول', zoneAbove: 'السعر فوق منطقة الدخول', livePrice: 'السعر الحالي', history: 'سجل التحليلات', noHist: 'ما فيش تحليلات لسه. افتح أي سهم وهيتسجل هنا.', clearHist: 'مسح السجل', ai: 'تحليل بالذكاء الاصطناعي', aiOff: 'غير مفعّل لسه: محتاج مفتاح Gemini على السيرفر. التحليل بالذكاء الاصطناعي رأي آلي مش نصيحة استثمارية.', aiBtn: 'حلّل السهم', tabAll: 'الكل', tabIn: 'جوه منطقة الدخول', tabWait: 'بره المنطقة (انتظار)', sectorsTab: 'القطاعات', investorsTab: 'المستثمرين', newsTab: 'الأخبار', setupsTab: 'فرص اليوم', tmrwTab: 'أفكار الغد', scanTab: 'الفلتر السعري', indicesTab: 'المؤشرات', stocksTab: 'الأسهم', avgCh: 'متوسط التغير', cnt: 'عدد الأسهم', topOpp: 'أفضل الفرص', seeAll: 'عرض الكل',loading: 'جاري التحميل...', err: 'تعذر تحميل البيانات' },
  en: { home: 'Home', market: 'Market', opp: 'Opportunities', more: 'More', fav: 'Favorites', indices: 'Indices', breadth: 'Market breadth', up: 'Up', flat: 'Flat', down: 'Down', turnover: 'Turnover', gainers: 'Top gainers', losers: 'Top losers', liquid: 'Most liquid', az: 'A-Z', search: 'Search name or ticker', all: 'All', sectors: 'Sectors', price: 'Price', vol: 'Volume', value: 'Value', mcap: 'Market cap', hi: 'High', lo: 'Low', open: 'Open', theme: 'Theme', lang: 'Language', auto: 'Auto', dark: 'Dark', light: 'Light', delayed: 'Prices are delayed about 15 minutes. Not investment advice. Check the price on your broker before trading.', updated: 'Updated', soon: 'Soon', nofav: 'No favorites yet. Tap the star next to a stock.', egp: 'EGP', close: 'Close', tools: 'Tools', soonList: 'Coming: official news, investor summary, analysis history, accounts and sync, push, AI analysis.', oppSoon: 'The opportunity scanner is being built. It will show entry, stop and target, labelled as a price signal, not a guarantee.', chart: 'Chart', chartNo: 'No price history for this stock', daily: 'Daily chart', lastBar: 'Last bar',  scoreNote: 'A rule-based price screen on verified daily bars. The score out of 100 only counts technical conditions. It is not a forecast or a guarantee. Past tests found no proven predictive edge.', asOf: 'Data as of', entry: 'Entry', stop: 'Stop', tgt: 'Target', risk: 'Risk', excl: 'Excluded', exclN: 'excluded stocks', trades: 'Open trades', addTrade: 'Add trade', qty: 'Quantity', buy: 'Buy price', pl: 'P/L', del: 'Delete', noTrades: 'No trades yet. Add one from a stock detail.', analysis: 'Technical analysis', aboveSma50: 'Above SMA 50', sma50AboveSma200: 'SMA 50 above 200', rsiHealthy: 'Healthy RSI', near20dHigh: 'Near 20-day high', volumeUp: 'Volume above normal', near52wHigh: 'Near 52-week high', illiquid: 'Low liquidity', lowScore: 'Score below 60', wideStop: 'Stop too wide', stale: 'Stale data', short: 'Short history', mismatch: 'Price mismatch', noScan: 'Not in the current opportunities', basis: 'Levels computed from the close of', nowP: 'Now', extended: 'Already extended (far from an entry)', rulesNote: 'These levels are recalculated daily from the last verified close with a simple ATR rule. They are not the same rule as the picks log on the charts site, so a stock can differ between the two.', addBtn: 'Add trade' , alerts: 'Alerts', alertAbove: 'Alert when price rises above', alertBelow: 'Alert when price falls below', addAlert: 'Add alert', fired: 'Triggered', noAlerts: 'No alerts.', alertNote: 'Alerts work while the app is open. Notifications when closed need the server (accounts phase).', zoneBelow: 'Price is below the entry zone', zoneIn: 'Price is inside the entry zone', zoneAbove: 'Price is above the entry zone', livePrice: 'Current price', history: 'Analysis history', noHist: 'Nothing yet. Open any stock and it is logged here.', clearHist: 'Clear history', ai: 'AI analysis', aiOff: 'Not enabled yet: needs a Gemini key on the server. AI analysis is an automated opinion, not investment advice.', aiBtn: 'Analyze stock', tabAll: 'All', tabIn: 'In entry zone', tabWait: 'Outside zone (wait)', sectorsTab: 'Sectors', investorsTab: 'Investors', newsTab: 'News', setupsTab: 'Today setups', tmrwTab: 'Tomorrow ideas', scanTab: 'Price screen', indicesTab: 'Indices', stocksTab: 'Stocks', avgCh: 'Avg change', cnt: 'Stocks', topOpp: 'Top opportunities', seeAll: 'See all',loading: 'Loading...', err: 'Could not load data' },
}
const ls = <V,>(k: string, d: V): V => { try { return JSON.parse(localStorage.getItem(k) || '') as V } catch { return d } }
const fmt = (n: number, d = 2) => n?.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d })
const big = (n: number) => n >= 1e9 ? fmt(n / 1e9) + 'B' : n >= 1e6 ? fmt(n / 1e6) + 'M' : n >= 1e3 ? fmt(n / 1e3, 1) + 'K' : fmt(n, 0)
const pc = (n: number) => <span className={n > 0 ? 'up' : n < 0 ? 'dn' : 'mut'} dir="ltr">{n > 0 ? '+' : ''}{fmt(n)}%</span>

export default function App() {
  const [lang, setLang] = useState<string>(ls('lang', 'ar'))
  const [theme, setTheme] = useState<string>(ls('theme', 'auto'))
  const [tab, setTab] = useState('home')
  const [data, setData] = useState<Data | null>(null)
  const [err, setErr] = useState(false)
  const [favs, setFavs] = useState<string[]>(ls('favs', []))
  const [sel, setSel] = useState<Row | null>(null)
  const [hist, setHist] = useState<{ t: string; p: number; score?: number; at: number }[]>(ls('hist', []))
  useEffect(() => { localStorage.setItem('hist', JSON.stringify(hist)) }, [hist])
  const [trades, setTrades] = useState<Trade[]>(ls('trades', []))
  useEffect(() => { localStorage.setItem('trades', JSON.stringify(trades)) }, [trades])
  const [alerts, setAlerts] = useState<Alert[]>(ls('alerts', []))
  useEffect(() => { localStorage.setItem('alerts', JSON.stringify(alerts)) }, [alerts])
  useEffect(() => {
    if (!data) return
    let hit = false
    const next = alerts.map(a => { const r = data.rows.find(x => x.t === a.t); if (a.fired || !r) return a
      if (a.dir === 'above' ? r.p >= a.px : r.p <= a.px) { hit = true; const msg = `${a.t}: ${fmt(r.p)} (${a.dir === 'above' ? '≥' : '≤'} ${fmt(a.px)})`; try { if ('Notification' in window && Notification.permission === 'granted') new Notification('EGX Market', { body: msg }) } catch {} ; return { ...a, fired: Date.now() } } return a })
    if (hit) setAlerts(next)
  }, [data])
  const t = T[lang]
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; localStorage.setItem('lang', JSON.stringify(lang)) }, [lang])
  useEffect(() => {
    const apply = () => { const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); document.documentElement.dataset.theme = dark ? 'dark' : 'light' }
    apply(); localStorage.setItem('theme', JSON.stringify(theme)); const m = matchMedia('(prefers-color-scheme: dark)'); m.addEventListener('change', apply); return () => m.removeEventListener('change', apply)
  }, [theme])
  useEffect(() => { localStorage.setItem('favs', JSON.stringify(favs)) }, [favs])
  useEffect(() => {
    const load = () => fetch((import.meta.env.VITE_API_BASE ? import.meta.env.VITE_API_BASE + '/api/market' : 'data/market.json') + '?' + Date.now()).then(r => r.json()).then(async (d: Data) => { const nm = await names(); setData({ ...d, rows: d.rows.map(r => ({ ...r, ...(nm[r.t] || {}), en: r.en || nm[r.t]?.en || r.t, ar: r.ar || nm[r.t]?.ar || r.t, sec: r.sec || nm[r.t]?.sec || '', secAr: r.secAr || nm[r.t]?.secAr || '' })) }) }).catch(() => setErr(true))
    load(); const i = setInterval(load, 60000); return () => clearInterval(i)
  }, [])
  const openStock = (r: Row) => { setSel(r); setHist(h => [{ t: r.t, p: r.p, at: Date.now() }, ...h.filter(x => !(x.t === r.t && Date.now() - x.at < 3600e3))].slice(0, 100)) }
  const toggle = (id: string) => setFavs(f => f.includes(id) ? f.filter(x => x !== id) : [...f, id])
  const tabs = [['home', '⌂', t.home], ['market', '▥', t.market], ['opp', '◎', t.opp], ['fav', '☆', t.fav], ['trades', '▤', t.trades], ['more', '☰', t.more]]
  return <>
    <header><h1>{lang === 'ar' ? 'EGX Market - ترادينجو' : 'EGX Market - TradinGo'}</h1><button className="btn" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'EN' : 'عربي'}</button></header>
    <div className="main">
      {!data ? <div className="card">{err ? t.err : t.loading}</div> : <>
        {tab === 'home' && <Home d={data} t={t} lang={lang} open={openStock} />}
        {tab === 'market' && <Market d={data} t={t} lang={lang} favs={favs} toggle={toggle} open={openStock} />}
        {tab === 'fav' && <Market d={data} t={t} lang={lang} favs={favs} toggle={toggle} open={openStock} onlyFav />}
        {tab === 'opp' && <Opps d={data} t={t} lang={lang} open={openStock} />}
        {tab === 'trades' && <Trades d={data} t={t} lang={lang} trades={trades} setTrades={setTrades} open={openStock} />}
        {tab === 'more' && <><div className="card"><h2>{t.alerts}</h2>{!alerts.length && <p className="mut">{t.noAlerts}</p>}{alerts.map((a, i) => <div className="lbl" key={i}><span><b>{a.t}</b> {a.dir === 'above' ? '≥' : '≤'} <span dir="ltr">{fmt(a.px)}</span> {a.fired && <span className="up">· {t.fired}</span>}</span><button className="btn" onClick={() => setAlerts(x => x.filter((_, j) => j !== i))}>✕</button></div>)}<p className="note">{t.alertNote}</p></div><div className="card"><h2>{t.history}</h2>{!hist.length && <p className="mut">{t.noHist}</p>}{hist.slice(0, 15).map((h, i) => { const r = data.rows.find(x => x.t === h.t); return <div className="row" key={i} onClick={() => r && openStock(r)}><div className="n"><b>{h.t}</b><small>{new Date(h.at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo' })}</small></div><div className="p"><b>{fmt(h.p)}</b></div></div> })}{!!hist.length && <button className="btn" onClick={() => setHist([])}>{t.clearHist}</button>}</div><div className="card"><h2>{t.more}</h2>
          <div className="lbl"><span>{t.theme}</span><span>{['auto', 'light', 'dark'].map(x => <button key={x} className={'btn'} style={{ marginInlineStart: 6, background: theme === x ? 'var(--ac)' : undefined, color: theme === x ? '#fff' : undefined }} onClick={() => setTheme(x)}>{t[x]}</button>)}</span></div>
          <div className="lbl"><span>{t.lang}</span><button className="btn" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'العربية'}</button></div>
          <p className="note">{t.soonList}</p></div></>}
        <p className="note">{data.delayed === false ? '' : t.delayed + ' · '} {t.updated}: {new Date(data.updated).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo' })}</p>
      </>}
    </div>
    <nav className="tabs">{tabs.map(([k, i, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}><span>{i}</span>{l}</button>)}</nav>
    {sel && <Detail r={sel} t={t} lang={lang} addAlert={(a) => { setAlerts(x => [...x, a]); try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission() } catch {} }} close={() => setSel(null)} addTrade={(tr) => { setTrades(x => [...x, tr]); setSel(null); setTab('trades') }} />}
  </>
}

const SEC_EN: Record<string, string> = { 'بنوك': 'Banks', 'خدمات مالية غير مصرفية': 'Non-bank financial services', 'عقارات': 'Real estate', 'أغذية و مشروبات و تبغ': 'Food, beverages & tobacco', 'مقاولات و إنشاءات هندسية': 'Contracting & engineering', 'موارد أساسية': 'Basic resources', 'مواد البناء': 'Building materials', 'رعاية صحية و ادوية': 'Healthcare & pharma', 'اتصالات و اعلام و تكنولوجيا المعلومات': 'Telecom, media & IT', 'سياحة وترفيه': 'Tourism & leisure', 'خدمات و منتجات صناعية وسيارات': 'Industrial goods, services & autos', 'منسوجات و سلع معمرة': 'Textiles & durables', 'تجارة و موزعون': 'Trade & distributors', 'تجارة وتوزيع': 'Trade & distribution', 'طاقة وخدمات مساندة': 'Energy & support services', 'ورق ومواد تعبئة و تغليف': 'Paper & packaging', 'خدمات تعليمية': 'Education services', 'خدمات النقل والشحن': 'Transport & shipping', 'مرافق': 'Utilities', '': 'Other' }
const avgOk = (r: Row) => r.val > 0 && Math.abs(r.ch) <= 21 && !/^EGS|-/.test(r.t)
const secKey = (r: Row) => /[\u0600-\u06FF]/.test(r.secAr || '') ? r.secAr : ''
const secName = (k: string, lang: string) => lang === 'ar' ? (k || 'أخرى') : (SEC_EN[k] || 'Other')
let _names: Promise<Record<string, Partial<Row>>> | null = null
const names = (): Promise<Record<string, Partial<Row>>> => _names ||= fetch('data/names.json').then(r => r.json()).then((a: Partial<Row>[]) => Object.fromEntries(a.map(x => [x.t!, x])) as Record<string, Partial<Row>>).catch(() => ({} as Record<string, Partial<Row>>))
const nm = (r: Row, lang: string) => lang === 'ar' ? r.ar : r.en
function RowItem({ r, lang, open, fav, toggle }: { r: Row; lang: string; open: (r: Row) => void; fav?: boolean; toggle?: () => void }) {
  return <div className="row" role="button" tabIndex={0} onClick={() => open(r)} onKeyDown={e => e.key === 'Enter' && open(r)}>
    {toggle && <button className={'star' + (fav ? ' on' : '')} onClick={e => { e.stopPropagation(); toggle() }}>{fav ? '★' : '☆'}</button>}
    <div className="n"><b>{r.t}</b><small>{nm(r, lang)}</small></div>
    <div className="p"><b>{fmt(r.p)}</b>{pc(r.ch)}{r.src && <small className={r.src === 'live' ? 'up' : 'mut'} style={{ display: 'block' }}>{r.src === 'live' ? '● LIVE' : '◷ ' + Math.max(1, Math.round((r.age || 0) / 60)) + 'm'}</small>}</div></div>
}

function Home({ d, t, lang, open }: { d: Data; t: Record<string, string>; lang: string; open: (r: Row) => void }) {
  const [scan, setScan] = useState<Scan | null>(null); useEffect(() => { fetch('data/scan.json').then(x => x.json()).then(setScan).catch(() => {}) }, [])
  const by0 = Object.fromEntries(d.rows.map(r => [r.t, r]))
  const up = d.rows.filter(r => r.ch > 0.0001).length, dn = d.rows.filter(r => r.ch < -0.0001).length, fl = d.rows.length - up - dn
  const turn = d.rows.reduce((s, r) => s + (r.val || 0), 0)
  const sorted = (f: (a: Row, b: Row) => number) => [...d.rows].filter(r => r.val > 1e6 && avgOk(r)).sort(f).slice(0, 5)
  return <>
    <div className="card"><h2>{t.indices}</h2><div className="grid">{d.indices.map(i => <div className="idx" key={i.t}><small>{i.name}</small><b dir="ltr">{fmt(i.p)}</b>{pc(i.ch)}</div>)}</div></div>
    <div className="card"><h2>{t.breadth}</h2>
      <div className="bar"><i style={{ flex: up, background: 'var(--up)' }} /><i style={{ flex: fl, background: '#94a3b8' }} /><i style={{ flex: dn, background: 'var(--dn)' }} /></div>
      <div className="grid"><span className="up">{t.up}: {up}</span><span className="mut">{t.flat}: {fl}</span><span className="dn">{t.down}: {dn}</span><span>{t.turnover}: {big(turn)} {t.egp}</span></div></div>
    {scan && <div className="card"><h2>{t.topOpp}</h2>{scan.picks.filter(p => by0[p.t]).slice(0, 5).map(p => <div className="row" key={p.t} onClick={() => open(by0[p.t])}><div className="n"><b>{p.t}</b><small>{nm(by0[p.t], lang)}</small></div><div className="p"><b style={{ color: 'var(--ac)' }}>{p.score}/100</b><small className="mut" dir="ltr">{fmt(p.entryLo)}-{fmt(p.entryHi)}</small></div></div>)}<p className="note">{t.scoreNote}</p></div>}
    <NewsList lang={lang} limit={5} />
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))' }}>
      <div className="card"><h2>{t.gainers}</h2>{sorted((a, b) => b.ch - a.ch).map(r => <RowItem key={r.t} r={r} lang={lang} open={open} />)}</div>
      <div className="card"><h2>{t.losers}</h2>{sorted((a, b) => a.ch - b.ch).map(r => <RowItem key={r.t} r={r} lang={lang} open={open} />)}</div>
      <div className="card"><h2>{t.liquid}</h2>{sorted((a, b) => b.val - a.val).map(r => <RowItem key={r.t} r={r} lang={lang} open={open} />)}</div>
    </div></>
}

function Market({ d, t, lang, favs, toggle, open, onlyFav }: { d: Data; t: Record<string, string>; lang: string; favs: string[]; toggle: (id: string) => void; open: (r: Row) => void; onlyFav?: boolean }) {
  const [q, setQ] = useState(''); const [sort, setSort] = useState('liquid'); const [sec, setSec] = useState(''); const [view, setView] = useState('stocks')
  const secs = useMemo(() => [...new Set(d.rows.map(secKey).filter(Boolean))].sort((a, b) => secName(a, lang).localeCompare(secName(b, lang))), [d, lang])
  const rows = useMemo(() => {
    let r = d.rows.filter(x => (!onlyFav || favs.includes(x.t)) && (!sec || secKey(x) === sec) && (x.t + x.en + x.ar).toLowerCase().includes(q.toLowerCase()))
    const s: Record<string, (a: Row, b: Row) => number> = { liquid: (a, b) => b.val - a.val, gainers: (a, b) => b.ch - a.ch, losers: (a, b) => a.ch - b.ch, az: (a, b) => a.t.localeCompare(b.t) }
    return r.sort(s[sort])
  }, [d, q, sort, sec, favs, onlyFav, lang])
  const bySec = useMemo(() => { const m = new Map<string, Row[]>(); for (const r of d.rows) { const k = secKey(r); m.set(k, [...(m.get(k) || []), r]) } return [...m.entries()].map(([k, a]) => { const g = a.filter(avgOk); const w = g.reduce((x, y) => x + y.val, 0); return { k, n: a.length, avg: w > 0 ? g.reduce((x, y) => x + y.ch * y.val, 0) / w : 0, val: w } }).sort((a, b) => b.val - a.val) }, [d])
  if (!onlyFav && view !== 'stocks') return <>
    <div className="chips">{(['stocks', 'sectors', 'indices', 'investors'] as const).map(k => <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{t[k + 'Tab']}</button>)}</div>
    {view === 'investors' && <Investors lang={lang} />}
    {view === 'indices' && <div className="card"><div className="grid">{d.indices.map(i => <div className="idx" key={i.t}><small>{i.name}</small><b dir="ltr">{fmt(i.p)}</b>{pc(i.ch)}</div>)}</div></div>}
    {view === 'sectors' && <div className="card">{bySec.map(x => <div className="row" key={x.k} onClick={() => { setSec(x.k); setView('stocks') }}><div className="n"><b>{secName(x.k, lang)}</b><small>{t.cnt}: {x.n} · {t.value}: {big(x.val)}</small></div><div className="p"><b>{pc(x.avg)}</b><small className="mut">{t.avgCh}</small></div></div>)}</div>}</>
  return <>
    {!onlyFav && <div className="chips">{(['stocks', 'sectors', 'indices', 'investors'] as const).map(k => <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{t[k + 'Tab']}</button>)}</div>}
    <input className="search" placeholder={t.search} value={q} onChange={e => setQ(e.target.value)} />
    <div className="chips">{(['liquid', 'gainers', 'losers', 'az'] as const).map(k => <button key={k} className={sort === k ? 'on' : ''} onClick={() => setSort(k)}>{t[k]}</button>)}</div>
    <div className="chips"><button className={!sec ? 'on' : ''} onClick={() => setSec('')}>{t.all}</button>{secs.map(s => <button key={s} className={sec === s ? 'on' : ''} onClick={() => setSec(s)}>{secName(s, lang)}</button>)}</div>
    <div className="card">{onlyFav && !rows.length ? <p className="mut">{t.nofav}</p> : rows.map(r => <RowItem key={r.t} r={r} lang={lang} open={open} fav={favs.includes(r.t)} toggle={() => toggle(r.t)} />)}</div></>
}

function Detail({ r, t, lang, close, addTrade, addAlert }: { addAlert: (a: Alert) => void; r: Row; t: Record<string, string>; lang: string; close: () => void; addTrade: (tr: Trade) => void }) {
  const [ap, setAp] = useState(''); const [qty, setQty] = useState(''); const [bp, setBp] = useState(String(r.p))
  const [scan, setScan] = useState<Scan | null>(null); useEffect(() => { fetch('data/scan.json').then(x => x.json()).then(setScan).catch(() => {}) }, [])
  const pk = scan?.picks.find(x => x.t === r.t)
  return <div className="modal" onClick={close}><div className="sheet" onClick={e => e.stopPropagation()}>
    <div style={{ display: 'flex', justifyContent: 'space-between' }}><div><b style={{ fontSize: 20 }}>{r.t}</b><div className="mut">{nm(r, lang)}</div></div><button className="btn" onClick={close}>✕</button></div>
    <div style={{ fontSize: 28, margin: '10px 0' }} dir="ltr"><b>{fmt(r.p)}</b> {pc(r.ch)}</div>
    {[[t.open, fmt(r.o)], [t.hi, fmt(r.h)], [t.lo, fmt(r.l)], [t.vol, big(r.v)], [t.value, big(r.val)], [t.mcap, r.mc ? big(r.mc) : '-']].map(([a, b]) => <div className="lbl" key={a}><span className="mut">{a}</span><b dir="ltr">{b}</b></div>)}
    <Chart id={r.t} t={t} />
    <h2 style={{ fontSize: 15, marginTop: 14 }}>{t.analysis}</h2>
    {pk ? <><div className="lbl"><span className="mut">{t.opp}</span><b>{pk.score}/100</b></div>
      <div className="lbl"><span className="mut">{t.livePrice}</span><b dir="ltr">{fmt(r.p)} · {r.p < pk.entryLo ? t.zoneBelow : r.p > pk.entryHi ? t.zoneAbove : t.zoneIn}</b></div>
      <div className="lbl"><span className="mut">{t.entry}</span><b dir="ltr">{fmt(pk.entryLo)} - {fmt(pk.entryHi)}</b></div>
      <div className="lbl"><span className="mut">{t.stop}</span><b dir="ltr" className="dn">{fmt(pk.stop)} ({pk.riskPct}%)</b></div>
      <div className="lbl"><span className="mut">{t.tgt} 1 / 2</span><b dir="ltr" className="up">{fmt(pk.t1)} / {fmt(pk.t2)}</b></div>
      <div className="lbl"><span className="mut">RSI / SMA50 / SMA200</span><b dir="ltr">{pk.rsi} / {pk.s50} / {pk.s200}</b></div>
      <p className="note">{pk.tags.map(g => t[g]).join(' · ')}</p></> : <p className="note">{t.noScan}</p>}
    <p className="note">{t.scoreNote}</p>
    <h2 style={{ fontSize: 15, marginTop: 14 }}>{t.ai}</h2>
    <button className="btn" disabled={!import.meta.env.VITE_API_BASE} style={{ opacity: import.meta.env.VITE_API_BASE ? 1 : 0.5 }}>{t.aiBtn}</button><p className="note">{t.aiOff}</p>
    <h2 style={{ fontSize: 15, marginTop: 14 }}>{t.alerts}</h2>
    <div style={{ display: 'flex', gap: 8 }}><input className="search" style={{ margin: 0 }} type="number" inputMode="decimal" placeholder={t.price} value={ap} onChange={e => setAp(e.target.value)} />
      <button className="btn" onClick={() => +ap > 0 && (addAlert({ t: r.t, dir: 'above', px: +ap }), setAp(''))}>▲</button><button className="btn" onClick={() => +ap > 0 && (addAlert({ t: r.t, dir: 'below', px: +ap }), setAp(''))}>▼</button></div>
    <p className="note">{t.alertAbove} ▲ / {t.alertBelow} ▼</p>
    <h2 style={{ fontSize: 15, marginTop: 14 }}>{t.addTrade}</h2>
    <div style={{ display: 'flex', gap: 8 }}><input className="search" style={{ margin: 0 }} type="number" inputMode="decimal" placeholder={t.qty} value={qty} onChange={e => setQty(e.target.value)} /><input className="search" style={{ margin: 0 }} type="number" inputMode="decimal" placeholder={t.buy} value={bp} onChange={e => setBp(e.target.value)} /><button className="btn" onClick={() => +qty > 0 && +bp > 0 && addTrade({ t: r.t, qty: +qty, buy: +bp, at: Date.now() })}>{t.addBtn}</button></div></div></div>
}

const sma = (c: number[], n: number) => c.map((_, i) => i < n - 1 ? NaN : c.slice(i - n + 1, i + 1).reduce((a, b) => a + b, 0) / n)
function Chart({ id, t }: { id: string; t: Record<string, string> }) {
  const [bars, setBars] = useState<number[][] | null | undefined>(undefined)
  const [rng, setRng] = useState(126)
  const [ref, setRef] = useState<HTMLDivElement | null>(null)
  useEffect(() => { setBars(undefined); fetch(`data/h/${id}.json`).then(r => r.ok ? r.json() : null).then(setBars).catch(() => setBars(null)) }, [id])
  useEffect(() => {
    if (!ref || !bars) return
    const dark = document.documentElement.dataset.theme === 'dark'
    const ch = createChart(ref, { height: 300, layout: { background: { color: 'transparent' }, textColor: dark ? '#8ea0b8' : '#64748b' }, grid: { vertLines: { color: dark ? '#1f2b42' : '#eef2f7' }, horzLines: { color: dark ? '#1f2b42' : '#eef2f7' } }, rightPriceScale: { borderVisible: false }, timeScale: { borderVisible: false } })
    const c = ch.addSeries(CandlestickSeries, { upColor: '#16a34a', downColor: '#dc2626', borderVisible: false, wickUpColor: '#16a34a', wickDownColor: '#dc2626' })
    c.setData(bars.map(b => ({ time: b[0] as UTCTimestamp, open: b[1], high: b[2], low: b[3], close: b[4] })))
    const closes = bars.map(b => b[4])
    for (const [n, col] of [[20, '#f59e0b'], [50, '#3b82f6']] as const) { const l = ch.addSeries(LineSeries, { color: col, lineWidth: 1, priceLineVisible: false, lastValueVisible: false }); const m = sma(closes, n); l.setData(bars.map((b, i) => ({ time: b[0] as UTCTimestamp, value: m[i] })).filter(x => !isNaN(x.value))) }
    const v = ch.addSeries(HistogramSeries, { priceFormat: { type: 'volume' }, priceScaleId: 'v' }); ch.priceScale('v').applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } })
    v.setData(bars.map(b => ({ time: b[0] as UTCTimestamp, value: b[5], color: b[4] >= b[1] ? '#16a34a55' : '#dc262655' })))
    ch.timeScale().setVisibleLogicalRange({ from: Math.max(0, bars.length - rng), to: bars.length + 2 })
    const ro = new ResizeObserver(() => ch.applyOptions({ width: ref.clientWidth })); ro.observe(ref)
    return () => { ro.disconnect(); ch.remove() }
  }, [ref, bars, rng])
  if (bars === undefined) return <p className="note">{t.loading}</p>
  if (!bars) return <p className="note">{t.chartNo}</p>
  return <div style={{ marginTop: 12 }}><div className="chips">{[[22, '1M'], [66, '3M'], [126, '6M'], [252, '1Y'], [504, '2Y']].map(([n, l]) => <button key={l} className={rng === n ? 'on' : ''} onClick={() => setRng(n as number)}>{l}</button>)}</div>
    <div ref={setRef} dir="ltr" /><p className="note">{t.lastBar}: {new Date(bars[bars.length - 1][0] * 1000).toISOString().slice(0, 10)} · SMA 20 / 50</p></div>
}

function Opps({ d, t, lang, open }: { d: Data; t: Record<string, string>; lang: string; open: (r: Row) => void }) {
  const [sub, setSub] = useState('setups')
  const bar = <div className="chips">{['setups', 'tmrw', 'scan', 'news'].map(k => <button key={k} className={sub === k ? 'on' : ''} onClick={() => setSub(k)}>{t[k + 'Tab']}</button>)}</div>
  if (sub === 'setups') return <>{bar}<Setups lang={lang} /></>
  if (sub === 'tmrw') return <>{bar}<Tomorrow lang={lang} /></>
  if (sub === 'news') return <>{bar}<NewsList lang={lang} /></>
  return <>{bar}<OppsScan d={d} t={t} lang={lang} open={open} /></>
}
function OppsScan({ d, t, lang, open }: { d: Data; t: Record<string, string>; lang: string; open: (r: Row) => void }) {
  const [scan, setScan] = useState<Scan | null>(null); const [ex, setEx] = useState(false); const [f, setF] = useState('all')
  useEffect(() => { fetch('data/scan.json').then(x => x.json()).then(setScan) }, [])
  if (!scan) return <div className="card">{t.loading}</div>
  const by = Object.fromEntries(d.rows.map(r => [r.t, r]))
  return <>
    <div className="card"><h2>{t.opp} ({scan.picks.length})</h2><p className="note">{t.scoreNote}</p><p className="note">{t.basis} {new Date(scan.asOf * 1000).toISOString().slice(0, 10)}. {t.rulesNote}</p></div>
    <div className="chips">{['all', 'in', 'wait'].map(k => <button key={k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{t[k === 'all' ? 'tabAll' : k === 'in' ? 'tabIn' : 'tabWait']}</button>)}</div>
    {scan.picks.filter(p => by[p.t]).filter(p => { const inZ = by[p.t].p >= p.entryLo && by[p.t].p <= p.entryHi; return f === 'all' || (f === 'in' ? inZ : !inZ) }).map(p => <div className="card" key={p.t} onClick={() => open(by[p.t])} style={{ cursor: 'pointer' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}><div><b>{p.t}</b> <span className="mut">{nm(by[p.t], lang)}</span></div><b style={{ color: 'var(--ac)' }}>{p.score}/100</b></div>
      <div className="note" dir="ltr">{t.basis} {new Date(p.date * 1000).toISOString().slice(5, 10)}: {fmt(p.last)} · {t.nowP}: {fmt(by[p.t].p)} {pc(by[p.t].ch)}</div>
      <div className="grid" style={{ marginTop: 8, gridTemplateColumns: 'repeat(auto-fit,minmax(110px,1fr))' }} dir="ltr">
        <div><small className="mut">{t.entry}</small><br /><b>{fmt(p.entryLo)}-{fmt(p.entryHi)}</b></div>
        <div><small className="mut">{t.stop}</small><br /><b className="dn">{fmt(p.stop)}</b></div>
        <div><small className="mut">{t.tgt} 1</small><br /><b className="up">{fmt(p.t1)}</b></div>
        <div><small className="mut">{t.tgt} 2</small><br /><b className="up">{fmt(p.t2)}</b></div>
        <div><small className="mut">{t.risk}</small><br /><b>{p.riskPct}%</b></div></div>
      <p className="note">{p.tags.map(g => t[g]).join(' · ')}</p></div>)}
    <button className="btn" onClick={() => setEx(!ex)}>{scan.excluded.length} {t.exclN}</button>
    {ex && <div className="card" style={{ marginTop: 10 }}>{scan.excluded.map(e => <div className="lbl" key={e.t}><b>{e.t}</b><span className="mut">{t[e.why[0]]}</span></div>)}</div>}</>
}

function Trades({ d, t, lang, trades, setTrades, open }: { d: Data; t: Record<string, string>; lang: string; trades: Trade[]; setTrades: (f: (x: Trade[]) => Trade[]) => void; open: (r: Row) => void }) {
  const by = Object.fromEntries(d.rows.map(r => [r.t, r]))
  const tot = trades.reduce((s, x) => s + (by[x.t] ? (by[x.t].p - x.buy) * x.qty : 0), 0)
  return <div className="card"><h2>{t.trades}</h2>{!trades.length && <p className="mut">{t.noTrades}</p>}
    {trades.map((x, i) => { const r = by[x.t]; const pl = r ? (r.p - x.buy) * x.qty : 0; return <div className="row" key={i} onClick={() => r && open(r)}>
      <div className="n"><b>{x.t}</b><small>{x.qty} × {fmt(x.buy)}</small></div>
      <div className="p"><b>{r ? fmt(r.p) : '-'}</b><span className={pl >= 0 ? 'up' : 'dn'}>{fmt(pl)} ({fmt(r ? (r.p / x.buy - 1) * 100 : 0)}%)</span></div>
      <button className="btn" onClick={e => { e.stopPropagation(); setTrades(a => a.filter((_, j) => j !== i)) }}>✕</button></div> })}
    {!!trades.length && <div className="lbl"><b>{t.pl}</b><b className={tot >= 0 ? 'up' : 'dn'} dir="ltr">{fmt(tot)} {t.egp}</b></div>}
    <p className="note">{lang === 'ar' ? 'محفوظ على جهازك فقط.' : 'Saved on this device only.'}</p></div>
}
