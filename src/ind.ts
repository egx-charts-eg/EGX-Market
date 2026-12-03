// Technical indicators computed in the browser from verified daily bars. Bars: [time, open, high, low, close, volume].
export type Bar = number[]
export const sma = (c: number[], n: number) => c.map((_, i) => { if (i < n - 1) return NaN; let s = 0; for (let k = i - n + 1; k <= i; k++) s += c[k]; return s / n })
export const ema = (c: number[], n: number) => { const k = 2 / (n + 1); const o: number[] = []; c.forEach((v, i) => o.push(i === 0 ? v : v * k + o[i - 1] * (1 - k))); return o.map((v, i) => i < n - 1 ? NaN : v) }
export function rsi(c: number[], n = 14) {
  const o = c.map(() => NaN); if (c.length <= n) return o
  let g = 0, l = 0; for (let i = 1; i <= n; i++) { const d = c[i] - c[i - 1]; d >= 0 ? g += d : l -= d }
  g /= n; l /= n; o[n] = l === 0 ? 100 : 100 - 100 / (1 + g / l)
  for (let i = n + 1; i < c.length; i++) { const d = c[i] - c[i - 1]; g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l) }
  return o
}
export function macd(c: number[]) {
  const e12 = emaRaw(c, 12), e26 = emaRaw(c, 26); const line = c.map((_, i) => i < 25 ? NaN : e12[i] - e26[i])
  const first = line.findIndex(v => !isNaN(v)); const sig = line.map(() => NaN)
  if (first >= 0) { const sub = emaRaw(line.slice(first), 9); sub.forEach((v, i) => { if (i >= 8) sig[first + i] = v }) }
  return { line, sig, hist: line.map((v, i) => v - sig[i]) }
}
const emaRaw = (c: number[], n: number) => { const k = 2 / (n + 1); const o: number[] = []; c.forEach((v, i) => o.push(i === 0 ? v : v * k + o[i - 1] * (1 - k))); return o }
export function atr(b: Bar[], n = 14) {
  const tr = b.map((x, i) => i === 0 ? x[2] - x[3] : Math.max(x[2] - x[3], Math.abs(x[2] - b[i - 1][4]), Math.abs(x[3] - b[i - 1][4])))
  const o = b.map(() => NaN); if (b.length <= n) return o
  let a = tr.slice(1, n + 1).reduce((s, v) => s + v, 0) / n; o[n] = a
  for (let i = n + 1; i < b.length; i++) { a = (a * (n - 1) + tr[i]) / n; o[i] = a }
  return o
}
export function boll(c: number[], n = 20, k = 2) {
  const m = sma(c, n); const up = m.map((v, i) => { if (isNaN(v)) return NaN; let s = 0; for (let j = i - n + 1; j <= i; j++) s += (c[j] - v) ** 2; return v + k * Math.sqrt(s / n) })
  const lo = m.map((v, i) => isNaN(v) ? NaN : 2 * v - up[i]); return { mid: m, up, lo }
}
export function weekly(b: Bar[]): Bar[] {
  const out: Bar[] = []; let key = ''
  for (const x of b) { const d = new Date(x[0] * 1000); const dow = (d.getUTCDay() + 1) % 7; const k = String(Math.floor(x[0] / 86400) - dow) // week starts Saturday
    if (k !== key) { out.push([x[0], x[1], x[2], x[3], x[4], x[5]]); key = k } else { const w = out[out.length - 1]; w[2] = Math.max(w[2], x[2]); w[3] = Math.min(w[3], x[3]); w[4] = x[4]; w[5] += x[5] } }
  return out
}
export const last = (a: number[]) => { for (let i = a.length - 1; i >= 0; i--) if (!isNaN(a[i])) return a[i]; return NaN }
export function pivots(b: Bar[]) { const x = b[b.length - 1]; const p = (x[2] + x[3] + x[4]) / 3; return { p, r1: 2 * p - x[3], s1: 2 * p - x[2], r2: p + (x[2] - x[3]), s2: p - (x[2] - x[3]), r3: x[2] + 2 * (p - x[3]), s3: x[3] - 2 * (x[2] - p) } }
// Plain-language reading of the indicators. Descriptive only: not a forecast.
export function read(b: Bar[]) {
  const c = b.map(x => x[4]); const n = c.length; const px = c[n - 1]
  const s20 = last(sma(c, 20)), s50 = last(sma(c, 50)), s200 = last(sma(c, 200)), r = last(rsi(c)), m = macd(c), a = last(atr(b))
  const v20 = b.slice(-20).reduce((s, x) => s + x[5], 0) / Math.min(20, n); const rv = v20 ? b[n - 1][5] / v20 : NaN
  const trend = px > s20 && s20 > s50 ? 'up' : px < s20 && s20 < s50 ? 'down' : 'side'
  const mom = r >= 70 ? 'hot' : r <= 30 ? 'cold' : r >= 55 ? 'pos' : r <= 45 ? 'neg' : 'neutral'
  const mh = m.hist[n - 1]
  const hi52 = Math.max(...b.slice(-252).map(x => x[2])), lo52 = Math.min(...b.slice(-252).map(x => x[3]))
  return { px, s20, s50, s200, rsi: r, macd: m.line[n - 1], sig: m.sig[n - 1], hist: mh, atr: a, atrPct: a / px * 100, rvol: rv, trend, mom, hi52, lo52, vol: rv >= 1.5 ? 'high' : rv >= 0.85 ? 'normal' : 'low', piv: pivots(b) }
}
