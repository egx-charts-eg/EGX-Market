export type Row = { t: string; en: string; ar: string; sec: string; secAr: string; p: number; ch: number; v: number; val: number; mc: number; h: number; l: number; o: number; src?: string; age?: number }
export type Pick = { t: string; score: number; tags: string[]; last: number; date: number; entryLo: number; entryHi: number; stop: number; t1: number; t2: number; riskPct: number; rsi: number; s50: number; s200: number }
export type Trade = { t: string; qty: number; buy: number; at: number }
export type Alert = { t: string; dir: 'above' | 'below'; px: number; fired?: number }
export const fmt = (n: number, d = 2) => n?.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d })
export const big = (n: number) => n >= 1e9 ? fmt(n / 1e9) + 'B' : n >= 1e6 ? fmt(n / 1e6) + 'M' : n >= 1e3 ? fmt(n / 1e3, 1) + 'K' : fmt(n, 0)
export const nm = (r: Row, lang: string) => lang === 'ar' ? r.ar : r.en
export const Pill = ({ n }: { n: number }) => <span className={'pill ' + (n > 0 ? 'up' : n < 0 ? 'dn' : 'fl')} dir="ltr">{n > 0 ? '+' : ''}{fmt(n)}%</span>
