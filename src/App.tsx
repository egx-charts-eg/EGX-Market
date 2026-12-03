import { useEffect, useMemo, useState } from 'react'
import { Investors, NewsList, Setups, Tomorrow } from './Relay'
import { Detail } from './Stock'
import { Pill, big, fmt, nm, type Alert, type Pick, type Row, type Trade } from './util'


type Idx = { t: string; name: string; p: number; ch: number }
type Scan = { asOf: number; picks: Pick[]; excluded: { t: string; why: string[] }[] }
type Data = { updated: string; delayed?: boolean; rows: Row[]; indices: Idx[] }

const T: Record<string, Record<string, string>> = {
  ar: { home: 'الرئيسية', market: 'السوق', opp: 'الفرص', more: 'المزيد', fav: 'المفضلة', indices: 'المؤشرات', breadth: 'اتساع السوق', up: 'صاعد', flat: 'ثابت', down: 'هابط', turnover: 'قيمة التداول', gainers: 'الأكثر ارتفاعا', losers: 'الأكثر انخفاضا', liquid: 'الأكثر سيولة', az: 'أ-ي', search: 'ابحث بالاسم أو الرمز', all: 'الكل', sectors: 'القطاعات', price: 'السعر', vol: 'الحجم', value: 'القيمة', mcap: 'القيمة السوقية', hi: 'أعلى', lo: 'أدنى', open: 'الافتتاح', theme: 'المظهر', lang: 'اللغة', auto: 'تلقائي', dark: 'داكن', light: 'فاتح', delayed: 'الأسعار متأخرة حوالي 15 دقيقة. ليست نصيحة استثمارية. تأكد من السعر في تطبيق شركة الوساطة قبل التداول.', updated: 'آخر تحديث', soon: 'قريبا', nofav: 'ما فيش أسهم في المفضلة. اضغط النجمة جنب أي سهم.', egp: 'ج.م', close: 'إغلاق', tools: 'الأدوات', soonList: 'قريبا: الأخبار الرسمية، ملخص المستثمرين، سجل التحليلات، الحسابات والمزامنة، الإشعارات، التحليل بالذكاء الاصطناعي.', oppSoon: 'سكانر الفرص قيد البناء. هيظهر هنا مع سعر الدخول ووقف الخسارة والهدف، ومعلّم إنه إشارة سعرية مش ضمان.', chart: 'الشارت', chartNo: 'مفيش بيانات تاريخية لهذا السهم', daily: 'شارت يومي', lastBar: 'آخر شمعة',  scoreNote: 'فلتر سعري قائم على قواعد على الشموع اليومية المؤكدة. الدرجة من 100 مجرد تجميع لشروط فنية، مش توقع ومش ضمان. اختبارات سابقة ما أثبتتش ميزة تنبؤية.', asOf: 'بيانات حتى', entry: 'دخول', stop: 'وقف الخسارة', tgt: 'هدف', risk: 'المخاطرة', excl: 'مستبعد', exclN: 'أسهم مستبعدة', trades: 'الصفقات المفتوحة', addTrade: 'إضافة صفقة', qty: 'الكمية', buy: 'سعر الشراء', pl: 'الربح/الخسارة', del: 'حذف', noTrades: 'ما فيش صفقات. أضف صفقة من تفاصيل السهم.', analysis: 'تحليل فني', aboveSma50: 'فوق متوسط 50', sma50AboveSma200: 'متوسط 50 فوق 200', rsiHealthy: 'RSI صحي', near20dHigh: 'قرب أعلى 20 يوم', volumeUp: 'حجم أعلى من المعتاد', near52wHigh: 'قرب أعلى سنة', illiquid: 'سيولة ضعيفة', lowScore: 'درجة أقل من 60', wideStop: 'وقف الخسارة بعيد', stale: 'بيانات قديمة', short: 'تاريخ قصير', mismatch: 'سعر لا يطابق', noScan: 'السهم غير مدرج في الفرص الحالية', basis: 'المستويات محسوبة من إغلاق', nowP: 'السعر الآن', extended: 'مرتفع بالفعل (بعيد عن نقطة الدخول)', rulesNote: 'هذه المستويات تُحسب كل يوم من آخر إغلاق مؤكد بقاعدة بسيطة (ATR)، وهي مختلفة عن سجل التوصيات في موقع الشارتس. قد يختلف السهم بين الاثنين.', addBtn: 'أضف صفقة' , alerts: 'التنبيهات', alertAbove: 'ينبهني لما السعر يعدّي', alertBelow: 'ينبهني لما السعر ينزل عن', addAlert: 'أضف تنبيه', fired: 'اتفعّل', noAlerts: 'ما فيش تنبيهات.', alertNote: 'التنبيهات بتشتغل والتطبيق مفتوح. الإشعار وهو مقفول محتاج سيرفر (مرحلة الحسابات).', zoneBelow: 'السعر تحت منطقة الدخول', zoneIn: 'السعر جوه منطقة الدخول', zoneAbove: 'السعر فوق منطقة الدخول', livePrice: 'السعر الحالي', history: 'سجل التحليلات', noHist: 'ما فيش تحليلات لسه. افتح أي سهم وهيتسجل هنا.', clearHist: 'مسح السجل', ai: 'تحليل بالذكاء الاصطناعي', aiOff: 'غير مفعّل لسه: محتاج مفتاح Gemini على السيرفر. التحليل بالذكاء الاصطناعي رأي آلي مش نصيحة استثمارية.', aiBtn: 'حلّل السهم', tabAll: 'الكل', tabIn: 'جوه منطقة الدخول', tabWait: 'بره المنطقة (انتظار)', sectorsTab: 'القطاعات', investorsTab: 'المستثمرين', newsTab: 'الأخبار', setupsTab: 'فرص اليوم', tmrwTab: 'أفكار الغد', scanTab: 'الفلتر السعري', indicesTab: 'المؤشرات', stocksTab: 'الأسهم', avgCh: 'متوسط التغير', cnt: 'عدد الأسهم', topOpp: 'أفضل الفرص', seeAll: 'عرض الكل',loading: 'جاري التحميل...', err: 'تعذر تحميل البيانات' },
  en: { home: 'Home', market: 'Market', opp: 'Opportunities', more: 'More', fav: 'Favorites', indices: 'Indices', breadth: 'Market breadth', up: 'Up', flat: 'Flat', down: 'Down', turnover: 'Turnover', gainers: 'Top gainers', losers: 'Top losers', liquid: 'Most liquid', az: 'A-Z', search: 'Search name or ticker', all: 'All', sectors: 'Sectors', price: 'Price', vol: 'Volume', value: 'Value', mcap: 'Market cap', hi: 'High', lo: 'Low', open: 'Open', theme: 'Theme', lang: 'Language', auto: 'Auto', dark: 'Dark', light: 'Light', delayed: 'Prices are delayed about 15 minutes. Not investment advice. Check the price on your broker before trading.', updated: 'Updated', soon: 'Soon', nofav: 'No favorites yet. Tap the star next to a stock.', egp: 'EGP', close: 'Close', tools: 'Tools', soonList: 'Coming: official news, investor summary, analysis history, accounts and sync, push, AI analysis.', oppSoon: 'The opportunity scanner is being built. It will show entry, stop and target, labelled as a price signal, not a guarantee.', chart: 'Chart', chartNo: 'No price history for this stock', daily: 'Daily chart', lastBar: 'Last bar',  scoreNote: 'A rule-based price screen on verified daily bars. The score out of 100 only counts technical conditions. It is not a forecast or a guarantee. Past tests found no proven predictive edge.', asOf: 'Data as of', entry: 'Entry', stop: 'Stop', tgt: 'Target', risk: 'Risk', excl: 'Excluded', exclN: 'excluded stocks', trades: 'Open trades', addTrade: 'Add trade', qty: 'Quantity', buy: 'Buy price', pl: 'P/L', del: 'Delete', noTrades: 'No trades yet. Add one from a stock detail.', analysis: 'Technical analysis', aboveSma50: 'Above SMA 50', sma50AboveSma200: 'SMA 50 above 200', rsiHealthy: 'Healthy RSI', near20dHigh: 'Near 20-day high', volumeUp: 'Volume above normal', near52wHigh: 'Near 52-week high', illiquid: 'Low liquidity', lowScore: 'Score below 60', wideStop: 'Stop too wide', stale: 'Stale data', short: 'Short history', mismatch: 'Price mismatch', noScan: 'Not in the current opportunities', basis: 'Levels computed from the close of', nowP: 'Now', extended: 'Already extended (far from an entry)', rulesNote: 'These levels are recalculated daily from the last verified close with a simple ATR rule. They are not the same rule as the picks log on the charts site, so a stock can differ between the two.', addBtn: 'Add trade' , alerts: 'Alerts', alertAbove: 'Alert when price rises above', alertBelow: 'Alert when price falls below', addAlert: 'Add alert', fired: 'Triggered', noAlerts: 'No alerts.', alertNote: 'Alerts work while the app is open. Notifications when closed need the server (accounts phase).', zoneBelow: 'Price is below the entry zone', zoneIn: 'Price is inside the entry zone', zoneAbove: 'Price is above the entry zone', livePrice: 'Current price', history: 'Analysis history', noHist: 'Nothing yet. Open any stock and it is logged here.', clearHist: 'Clear history', ai: 'AI analysis', aiOff: 'Not enabled yet: needs a Gemini key on the server. AI analysis is an automated opinion, not investment advice.', aiBtn: 'Analyze stock', tabAll: 'All', tabIn: 'In entry zone', tabWait: 'Outside zone (wait)', sectorsTab: 'Sectors', investorsTab: 'Investors', newsTab: 'News', setupsTab: 'Today setups', tmrwTab: 'Tomorrow ideas', scanTab: 'Price screen', indicesTab: 'Indices', stocksTab: 'Stocks', avgCh: 'Avg change', cnt: 'Stocks', topOpp: 'Top opportunities', seeAll: 'See all',loading: 'Loading...', err: 'Could not load data' },
}
const ls = <V,>(k: string, d: V): V => { try { return JSON.parse(localStorage.getItem(k) || '') as V } catch { return d } }
const pc = (n: number) => <span className={n > 0 ? 'up' : n < 0 ? 'dn' : 'mut'} dir="ltr">{n > 0 ? '+' : ''}{fmt(n)}%</span>

const H = {
  ar: { status: ['السوق مفتوح', 'السوق مغلق'], qa: ['تحليل سهم', 'الفرص', 'أفكار الغد', 'صفقاتي'], pulse: 'نبض السوق', topOpp: 'أبرز الفرص اليوم', all: 'الكل', movers: 'حركة الأسهم', gain: 'الأعلى ارتفاعا', lose: 'الأكثر تراجعا', liq: 'الأعلى سيولة', prices: 'الأسعار', indices: 'المؤشرات', sectors: 'القطاعات', investors: 'المستثمرون', stocks: 'سهم', trades: 'الصفقات المفتوحة', alerts: 'التنبيهات', hist: 'سجل التحليلات', settings: 'الإعدادات', fontSize: 'حجم الخط', notif: 'إشعارات المتصفح', notifOn: 'مفعّلة', notifOff: 'تفعيل', notifNo: 'غير مدعومة في المتصفح ده', stale: 'الأسعار ممكن تكون قديمة: آخر تحديث من', news: 'أخبار السوق', favOnly: 'المفضلة', sortAll: 'الكل', moreMenu: 'المزيد', back: 'رجوع', open: 'فتح', mkt: 'السوق المصري', about: 'EGX Market - ترادينجو', ver: 'نسخة تجريبية' },
  en: { status: ['Market open', 'Market closed'], qa: ['Analyze stock', 'Opportunities', 'Tomorrow ideas', 'My trades'], pulse: 'Market pulse', topOpp: "Today's top opportunities", all: 'All', movers: 'Movers', gain: 'Top gainers', lose: 'Top losers', liq: 'Most liquid', prices: 'Prices', indices: 'Indices', sectors: 'Sectors', investors: 'Investors', stocks: 'stocks', trades: 'Open trades', alerts: 'Alerts', hist: 'Analysis history', settings: 'Settings', fontSize: 'Font size', notif: 'Browser notifications', notifOn: 'On', notifOff: 'Enable', notifNo: 'Not supported in this browser', stale: 'Prices may be old: last update', news: 'Market news', favOnly: 'Favorites', sortAll: 'All', moreMenu: 'More', back: 'Back', open: 'Open', mkt: 'Egyptian market', about: 'EGX Market - TradinGo', ver: 'Beta' }
}
const cairoNow = () => { const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date()); const g = (k: string) => p.find(x => x.type === k)!.value; return { d: g('weekday'), m: +g('hour') * 60 + +g('minute') } }
const marketOpen = () => { const n = cairoNow(); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'].includes(n.d) && n.m >= 600 && n.m < 870 }
const ICONS: Record<string, React.ReactNode> = {
  home: <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />, market: <><path d="M5 20V10M12 20V4M19 20v-7" /></>, opp: <><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5z" /></>, more: <><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>, spark: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" />, target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>, star: <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z" />,
  bell: <><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15z" /><path d="M10 21h4" /></>, list: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />, gear: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" /></>, clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>, chev: <path d="M15 5l-7 7 7 7" />
}
const Ico = ({ k }: { k: string }) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{ICONS[k]}</svg>

export default function App() {
  const [lang, setLang] = useState<string>(ls('lang', 'ar'))
  const [theme, setTheme] = useState<string>(ls('theme', 'auto'))
  const [fs, setFs] = useState<number>(ls('fs', 100))
  const [tab, setTab] = useState('home')
  const [sub, setSub] = useState('')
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
  useEffect(() => { document.documentElement.style.fontSize = fs + '%'; localStorage.setItem('fs', JSON.stringify(fs)) }, [fs])
  useEffect(() => {
    if (!data) return
    let hit = false
    const next = alerts.map(a => { const r = data.rows.find(x => x.t === a.t); if (a.fired || !r) return a
      if (a.dir === 'above' ? r.p >= a.px : r.p <= a.px) { hit = true; const msg = `${a.t}: ${fmt(r.p)} (${a.dir === 'above' ? '≥' : '≤'} ${fmt(a.px)})`; try { if ('Notification' in window && Notification.permission === 'granted') new Notification('EGX Market', { body: msg }) } catch {} ; return { ...a, fired: Date.now() } } return a })
    if (hit) setAlerts(next)
  }, [data])
  const t = T[lang], h = H[lang as 'ar' | 'en']
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; localStorage.setItem('lang', JSON.stringify(lang)) }, [lang])
  useEffect(() => {
    const apply = () => { const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); document.documentElement.dataset.theme = dark ? 'dark' : 'light' }
    apply(); localStorage.setItem('theme', JSON.stringify(theme)); const m = matchMedia('(prefers-color-scheme: dark)'); m.addEventListener('change', apply); return () => m.removeEventListener('change', apply)
  }, [theme])
  useEffect(() => { localStorage.setItem('favs', JSON.stringify(favs)) }, [favs])
  useEffect(() => {
    const norm = (d: Data, nm0: Record<string, Partial<Row>>): Data => ({ ...d, indices: Array.isArray(d.indices) ? d.indices : [], rows: d.rows.map(r => ({ ...r, ...(nm0[r.t] || {}), p: r.p ?? 0, ch: r.ch ?? 0, v: r.v ?? 0, val: r.val ?? 0, mc: r.mc ?? 0, h: r.h ?? r.p, l: r.l ?? r.p, o: r.o ?? r.p, en: r.en || nm0[r.t]?.en || r.t, ar: r.ar || nm0[r.t]?.ar || r.t, sec: r.sec || nm0[r.t]?.sec || '', secAr: nm0[r.t]?.secAr || r.secAr || '' })) })
    const get = (u: string) => fetch(u + '?' + Date.now()).then(r => { if (!r.ok) throw 0; return r.json() }).then((d: Data) => { if (!d || !Array.isArray(d.rows) || d.rows.length < 50) throw 0; return d })
    const load = async () => { try { const nm0 = await names(); let d: Data; try { d = import.meta.env.VITE_API_BASE ? await get(import.meta.env.VITE_API_BASE + '/api/market') : await get('data/market.json') } catch (e) { if (!import.meta.env.VITE_API_BASE) throw e; d = await get('data/market.json') } // server down or wrong shape: fall back to the static snapshot
      if (!d.indices?.length) { try { const s = await get('data/market.json'); d = { ...d, indices: s.indices } } catch { /* keep empty */ } }
      setData(norm(d, nm0)) } catch { setErr(true) } }
    load(); const i = setInterval(load, 60000); return () => clearInterval(i)
  }, [])
  const openStock = (r: Row) => { setSel(r); setHist(x => [{ t: r.t, p: r.p, at: Date.now() }, ...x.filter(y => !(y.t === r.t && Date.now() - y.at < 3600e3))].slice(0, 100)) }
  const toggle = (id: string) => setFavs(f => f.includes(id) ? f.filter(x => x !== id) : [...f, id])
  const go = (k: string, s = '') => { setTab(k); setSub(s); window.scrollTo(0, 0) }
  const tabs: [string, string, string][] = [['home', 'home', t.home], ['market', 'market', t.market], ['opp', 'opp', t.opp], ['more', 'more', t.more]]
  const isOpen = marketOpen()
  const ageMin = data ? (Date.now() - Date.parse(data.updated)) / 60000 : 0
  return <>
    <header><div className="logo"><svg viewBox="0 0 32 32" width="30" height="30"><rect width="32" height="32" rx="9" fill="var(--ac)" /><path d="M6 22l6-7 4 4 9-10" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /><path d="M20 9h5v5" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg></div>
      <h1>{lang === 'ar' ? 'EGX Market - ترادينجو' : 'EGX Market - TradinGo'}</h1>
      <span className={'status ' + (isOpen ? 'open' : '')}><i />{h.status[isOpen ? 0 : 1]}</span>
      <button className="btn sm" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'EN' : 'عربي'}</button></header>
    <div className="main">
      {!data ? <div className="card">{err ? t.err : t.loading}</div> : <>
        {ageMin > 90 && isOpen && <div className="warn">{h.stale} {Math.round(ageMin)} {lang === 'ar' ? 'دقيقة' : 'min'}</div>}
        {tab === 'home' && <Home d={data} t={t} h={h} lang={lang} open={openStock} go={go} />}
        {tab === 'market' && <Market d={data} t={t} h={h} lang={lang} favs={favs} toggle={toggle} open={openStock} />}
        {tab === 'opp' && <Opps d={data} t={t} lang={lang} open={openStock} />}
        {tab === 'more' && <More d={data} t={t} h={h} lang={lang} sub={sub} setSub={setSub} theme={theme} setTheme={setTheme} setLang={setLang} fs={fs} setFs={setFs} trades={trades} setTrades={setTrades} alerts={alerts} setAlerts={setAlerts} hist={hist} open={openStock} />}
        <p className="foot">{data.delayed === false ? '' : t.delayed + ' · '} {t.updated}: {new Date(data.updated).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo' })}</p>
      </>}
    </div>
    <nav className="tabs">{tabs.map(([k, i, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => go(k)}><Ico k={i} /><span>{l}</span></button>)}</nav>
    {sel && <Detail r={sel} t={t} lang={lang} fav={favs.includes(sel.t)} toggleFav={() => toggle(sel.t)} addAlert={(a) => { setAlerts(x => [...x, a]); try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission() } catch {} }} close={() => setSel(null)} addTrade={(tr) => { setTrades(x => [...x, tr]); setSel(null); go('more', 'trades') }} />}
  </>
}

const SEC_EN: Record<string, string> = { 'بنوك': 'Banks', 'خدمات مالية غير مصرفية': 'Non-bank financial services', 'عقارات': 'Real estate', 'أغذية و مشروبات و تبغ': 'Food, beverages & tobacco', 'مقاولات و إنشاءات هندسية': 'Contracting & engineering', 'موارد أساسية': 'Basic resources', 'مواد البناء': 'Building materials', 'رعاية صحية و ادوية': 'Healthcare & pharma', 'اتصالات و اعلام و تكنولوجيا المعلومات': 'Telecom, media & IT', 'سياحة وترفيه': 'Tourism & leisure', 'خدمات و منتجات صناعية وسيارات': 'Industrial goods, services & autos', 'منسوجات و سلع معمرة': 'Textiles & durables', 'تجارة و موزعون': 'Trade & distributors', 'تجارة وتوزيع': 'Trade & distribution', 'طاقة وخدمات مساندة': 'Energy & support services', 'ورق ومواد تعبئة و تغليف': 'Paper & packaging', 'خدمات تعليمية': 'Education services', 'خدمات النقل والشحن': 'Transport & shipping', 'مرافق': 'Utilities', '': 'Other' }
const avgOk = (r: Row) => r.val > 0 && Math.abs(r.ch) <= 21 && !/^EGS|-/.test(r.t)
const secKey = (r: Row) => /[\u0600-\u06FF]/.test(r.secAr || '') ? r.secAr : ''
const secName = (k: string, lang: string) => lang === 'ar' ? (k || 'أخرى') : (SEC_EN[k] || 'Other')
let _names: Promise<Record<string, Partial<Row>>> | null = null
const names = (): Promise<Record<string, Partial<Row>>> => _names ||= fetch('data/names.json').then(r => r.json()).then((a: Partial<Row>[]) => Object.fromEntries(a.map(x => [x.t!, x])) as Record<string, Partial<Row>>).catch(() => ({} as Record<string, Partial<Row>>))
function RowItem({ r, lang, open, fav, toggle }: { r: Row; lang: string; open: (r: Row) => void; fav?: boolean; toggle?: () => void }) {
  return <div className="row" role="button" tabIndex={0} onClick={() => open(r)} onKeyDown={e => e.key === 'Enter' && open(r)}>
    {toggle && <button className={'star' + (fav ? ' on' : '')} aria-label="favorite" onClick={e => { e.stopPropagation(); toggle() }}>{fav ? '★' : '☆'}</button>}
    <div className="n"><b>{r.t}</b><span>{nm(r, lang)}</span>{toggle && secKey(r) && <small>{secName(secKey(r), lang)}</small>}</div>
    <div className="p"><b>{fmt(r.p)}<small> {lang === 'ar' ? 'ج.م' : 'EGP'}</small></b><Pill n={r.ch} />{r.src && <small className={r.src === 'live' ? 'up' : 'mut'}>{r.src === 'live' ? '● LIVE' : '◷ ' + Math.max(1, Math.round((r.age || 0) / 60)) + 'm'}</small>}</div></div>
}
type RIdx = { symbol: string; nameAr: string; value: number; change: number; changePercent: number }
const useIdx = (d: Data): RIdx[] => { const [x, setX] = useState<RIdx[] | null>(null); useEffect(() => { fetch('data/relay/overview.json').then(r => r.ok ? r.json() : null).then(o => setX(o?.data?.indices || null)).catch(() => {}) }, []); return x && x.length ? x : d.indices.map(i => ({ symbol: i.t, nameAr: i.name, value: i.p, change: 0, changePercent: i.ch })) }
const IDX_EN: Record<string, string> = { EGX30: 'EGX30', EGX70EWI: 'EGX70 EWI', EGX100EWI: 'EGX100 EWI', SHARIAH: 'EGX33 Shariah', EGX30CAPPED: 'EGX30 Capped', 'EGX35-LV': 'EGX35 Low Vol', TAMAYUZ: 'Tamayuz' }
const IDX_AR: Record<string, string> = { EGX30: 'EGX30', EGX70EWI: 'EGX70 EWI', EGX100EWI: 'EGX100 EWI', SHARIAH: 'مؤشر الشريعة EGX33', EGX30CAPPED: 'EGX30 المحدد الأوزان', 'EGX35-LV': 'EGX35 منخفض التقلب', TAMAYUZ: 'تميز' }
const idxName = (i: RIdx, lang: string) => (lang === 'ar' ? IDX_AR : IDX_EN)[i.symbol] || i.symbol
const IdxCard = ({ i, lang }: { i: RIdx; lang: string }) => <div className="idxc"><div className="top"><b dir="ltr">{idxName(i, lang)}</b><Pill n={i.changePercent} /></div><div className="val" dir="ltr">{fmt(i.value)}</div></div>
const Sec = ({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) => <div className="sec"><h2>{title}</h2>{action && <button onClick={onAction}>{action} ‹</button>}</div>

function Home({ d, t, h, lang, open, go }: { d: Data; t: Record<string, string>; h: (typeof H)['ar']; lang: string; open: (r: Row) => void; go: (k: string, s?: string) => void }) {
  const [scan, setScan] = useState<Scan | null>(null); useEffect(() => { fetch('data/scan.json').then(x => x.json()).then(setScan).catch(() => {}) }, [])
  const [mv, setMv] = useState('gain'); const idx = useIdx(d)
  const by0 = Object.fromEntries(d.rows.map(r => [r.t, r]))
  const up = d.rows.filter(r => r.ch > 0.0001).length, dn = d.rows.filter(r => r.ch < -0.0001).length, fl = d.rows.length - up - dn
  const turn = d.rows.reduce((s, r) => s + (r.val || 0), 0)
  const sorted = (f: (a: Row, b: Row) => number) => [...d.rows].filter(r => r.val > 1e6 && avgOk(r)).sort(f).slice(0, 6)
  const list = mv === 'gain' ? sorted((a, b) => b.ch - a.ch) : mv === 'lose' ? sorted((a, b) => a.ch - b.ch) : sorted((a, b) => b.val - a.val)
  const qa: [string, string, () => void][] = [['search', h.qa[0], () => go('market')], ['target', h.qa[1], () => go('opp')], ['spark', h.qa[2], () => go('opp', 'tmrw')], ['list', h.qa[3], () => go('more', 'trades')]]
  return <>
    <div className="qa">{qa.map(([i, l, f]) => <button key={l} onClick={f}><Ico k={i} /><span>{l}</span></button>)}</div>
    <Sec title={t.indices} action={h.all} onAction={() => go('market', 'indices')} />
    <div className="idxg">{idx.slice(0, 4).map(i => <IdxCard key={i.symbol} i={i} lang={lang} />)}</div>
    <Sec title={h.pulse} action={t.sectors} onAction={() => go('market', 'sectors')} />
    <div className="card"><div className="lbl nb"><span className="mut">{t.breadth}</span><b dir="ltr">{big(turn)} {t.egp}</b></div>
      <div className="bar"><i style={{ flex: up, background: 'var(--up)' }} /><i style={{ flex: fl, background: '#94a3b8' }} /><i style={{ flex: dn, background: 'var(--dn)' }} /></div>
      <div className="trio"><span className="up">{t.up} {up}</span><span className="mut">{t.flat} {fl}</span><span className="dn">{t.down} {dn}</span></div></div>
    {scan && <><Sec title={h.topOpp} action={h.all} onAction={() => go('opp')} /><div className="card flush">{scan.picks.filter(p => by0[p.t]).slice(0, 5).map(p => { const r = by0[p.t]; return <div className="row" key={p.t} onClick={() => open(r)}><div className="n"><b>{p.t}</b><span>{nm(r, lang)}</span></div><div className="p"><b className="sc">{p.score}<small>/100</small></b><small className="mut" dir="ltr">{fmt(p.entryLo)} - {fmt(p.entryHi)}</small></div></div> })}</div><p className="note px">{t.scoreNote}</p></>}
    <NewsList lang={lang} limit={4} />
    <Sec title={h.movers} />
    <div className="seg">{([['gain', h.gain], ['lose', h.lose], ['liq', h.liq]] as const).map(([k, l]) => <button key={k} className={mv === k ? 'on' : ''} onClick={() => setMv(k)}>{l}</button>)}</div>
    <div className="card flush">{list.map(r => <RowItem key={r.t} r={r} lang={lang} open={open} />)}</div></>
}

function Market({ d, t, h, lang, favs, toggle, open }: { d: Data; t: Record<string, string>; h: (typeof H)['ar']; lang: string; favs: string[]; toggle: (id: string) => void; open: (r: Row) => void }) {
  const [q, setQ] = useState(''); const [sort, setSort] = useState('liquid'); const [sec, setSec] = useState(''); const [view, setView] = useState('prices'); const [onlyFav, setOnlyFav] = useState(false)
  const [lim, setLim] = useState(60); const idx = useIdx(d)
  const secs = useMemo(() => [...new Set(d.rows.map(secKey).filter(Boolean))].sort((a, b) => secName(a, lang).localeCompare(secName(b, lang))), [d, lang])
  const rows = useMemo(() => {
    const r = d.rows.filter(x => (!onlyFav || favs.includes(x.t)) && (!sec || secKey(x) === sec) && (x.t + x.en + x.ar).toLowerCase().includes(q.toLowerCase()))
    const s: Record<string, (a: Row, b: Row) => number> = { liquid: (a, b) => b.val - a.val, gainers: (a, b) => b.ch - a.ch, losers: (a, b) => a.ch - b.ch, az: (a, b) => a.t.localeCompare(b.t) }
    return r.sort(s[sort])
  }, [d, q, sort, sec, favs, onlyFav, lang])
  const bySec = useMemo(() => { const m = new Map<string, Row[]>(); for (const r of d.rows) { const k = secKey(r); m.set(k, [...(m.get(k) || []), r]) } return [...m.entries()].map(([k, a]) => { const g = a.filter(avgOk); const w = g.reduce((x, y) => x + y.val, 0); return { k, n: a.length, avg: w > 0 ? g.reduce((x, y) => x + y.ch * y.val, 0) / w : 0, val: w } }).sort((a, b) => b.val - a.val) }, [d])
  useEffect(() => { const s = sessionStorage.getItem('mv'); if (s) { setView(s); sessionStorage.removeItem('mv') } }, [])
  const views: [string, string][] = [['prices', h.prices], ['indices', h.indices], ['sectors', h.sectors], ['investors', h.investors]]
  return <>
    <div className="pagehead"><h2>{h.mkt}</h2><span className="count">{d.rows.length} {h.stocks}</span></div>
    <div className="seg">{views.map(([k, l]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}</button>)}</div>
    {view === 'investors' && <Investors lang={lang} />}
    {view === 'indices' && <div className="idxg">{idx.map(i => <IdxCard key={i.symbol} i={i} lang={lang} />)}</div>}
    {view === 'sectors' && <div className="card flush">{bySec.map(x => <div className="row" key={x.k} onClick={() => { setSec(x.k); setView('prices') }}><div className="n"><b>{secName(x.k, lang)}</b><span>{x.n} {h.stocks} · {t.value} {big(x.val)}</span></div><div className="p"><Pill n={x.avg} /><small className="mut">{t.avgCh}</small></div></div>)}</div>}
    {view === 'prices' && <>
      <div className="searchrow"><label className="sbox"><Ico k="search" /><input placeholder={t.search} value={q} onChange={e => { setQ(e.target.value); setLim(60) }} /></label>
        <button className={'ib sq' + (onlyFav ? ' on' : '')} onClick={() => setOnlyFav(!onlyFav)} aria-label={h.favOnly}>{onlyFav ? '★' : '☆'}</button></div>
      <div className="chips">{(['liquid', 'gainers', 'losers', 'az'] as const).map(k => <button key={k} className={sort === k ? 'on' : ''} onClick={() => setSort(k)}>{t[k]}</button>)}</div>
      <div className="chips"><button className={!sec ? 'on' : ''} onClick={() => setSec('')}>{t.all}</button>{secs.map(s => <button key={s} className={sec === s ? 'on' : ''} onClick={() => setSec(s)}>{secName(s, lang)}</button>)}</div>
      <div className="card flush">{onlyFav && !rows.length ? <p className="empty">{t.nofav}</p> : rows.slice(0, lim).map(r => <RowItem key={r.t} r={r} lang={lang} open={open} fav={favs.includes(r.t)} toggle={() => toggle(r.t)} />)}</div>
      {rows.length > lim && <button className="btn wide" onClick={() => setLim(lim + 60)}>{lang === 'ar' ? 'عرض المزيد' : 'Show more'} ({rows.length - lim})</button>}</>}</>
}

function More({ d, t, h, lang, sub, setSub, theme, setTheme, setLang, fs, setFs, trades, setTrades, alerts, setAlerts, hist, open }: { d: Data; t: Record<string, string>; h: (typeof H)['ar']; lang: string; sub: string; setSub: (s: string) => void; theme: string; setTheme: (s: string) => void; setLang: (s: string) => void; fs: number; setFs: (n: number) => void; trades: Trade[]; setTrades: (f: (x: Trade[]) => Trade[]) => void; alerts: Alert[]; setAlerts: (f: (x: Alert[]) => Alert[]) => void; hist: { t: string; p: number; at: number }[]; open: (r: Row) => void }) {
  const [perm, setPerm] = useState<string>('Notification' in window ? Notification.permission : 'unsupported')
  const back = <button className="backb" onClick={() => setSub('')}><Ico k="chev" />{h.back}</button>
  if (sub === 'trades') return <>{back}<Trades d={d} t={t} lang={lang} trades={trades} setTrades={setTrades} open={open} /></>
  if (sub === 'alerts') return <>{back}<div className="card"><h2>{t.alerts}</h2>{!alerts.length && <p className="mut">{t.noAlerts}</p>}{alerts.map((a, i) => <div className="lbl" key={i}><span><b>{a.t}</b> {a.dir === 'above' ? '≥' : '≤'} <span dir="ltr">{fmt(a.px)}</span> {a.fired && <span className="up">· {t.fired}</span>}</span><button className="btn sm" onClick={() => setAlerts(x => x.filter((_, j) => j !== i))}>✕</button></div>)}<p className="note">{t.alertNote}</p></div></>
  if (sub === 'hist') return <>{back}<div className="card flush"><h2 className="ph">{t.history}</h2>{!hist.length && <p className="empty">{t.noHist}</p>}{hist.slice(0, 30).map((x, i) => { const r = d.rows.find(y => y.t === x.t); return <div className="row" key={i} onClick={() => r && open(r)}><div className="n"><b>{x.t}</b><span>{new Date(x.at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo' })}</span></div><div className="p"><b>{fmt(x.p)}</b>{r && <Pill n={r.ch} />}</div></div> })}</div></>
  if (sub === 'settings') return <>{back}<div className="card"><h2>{h.settings}</h2>
    <div className="lbl"><span>{t.theme}</span><div className="seg inline">{['auto', 'light', 'dark'].map(x => <button key={x} className={theme === x ? 'on' : ''} onClick={() => setTheme(x)}>{t[x]}</button>)}</div></div>
    <div className="lbl"><span>{t.lang}</span><div className="seg inline">{[['ar', 'العربية'], ['en', 'English']].map(([k, l]) => <button key={k} className={lang === k ? 'on' : ''} onClick={() => setLang(k)}>{l}</button>)}</div></div>
    <div className="lbl"><span>{h.fontSize}</span><div className="seg inline">{[[90, 'A-'], [100, 'A'], [115, 'A+']].map(([n, l]) => <button key={n} className={fs === n ? 'on' : ''} onClick={() => setFs(n as number)}>{l}</button>)}</div></div>
    <div className="lbl"><span>{h.notif}</span>{perm === 'unsupported' ? <span className="mut">{h.notifNo}</span> : perm === 'granted' ? <span className="up">{h.notifOn}</span> : <button className="btn sm pri" onClick={() => Notification.requestPermission().then(setPerm)}>{h.notifOff}</button>}</div>
    <p className="note">{t.alertNote}</p></div></>
  const items: [string, string, string, string][] = [['trades', 'list', h.trades, String(trades.length)], ['alerts', 'bell', h.alerts, String(alerts.length)], ['hist', 'clock', h.hist, String(hist.length)], ['settings', 'gear', h.settings, '']]
  return <><div className="pagehead"><h2>{h.moreMenu}</h2></div><div className="card flush">{items.map(([k, i, l, n]) => <button className="menu" key={k} onClick={() => setSub(k)}><Ico k={i} /><span>{l}</span>{n && n !== '0' && <em>{n}</em>}<Ico k="chev" /></button>)}</div>
    <div className="card"><b>{h.about}</b><p className="note">{t.soonList}</p><p className="note">{h.ver}</p></div></>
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
