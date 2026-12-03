import { refresh } from './combiner.mjs';
import assert from 'assert';
const U = Array.from({ length: 298 }, (_, i) => 'S' + i);
const mock = (url, opt) => { 
  if (url.includes('tradingview')) return Promise.resolve({ ok: true, json: async () => ({ data: U.map(t => ({ d: [t, 10, 1, 100, 1000, 11, 9, 10] })) }) });
  if (url.includes('/api/price/')) return Promise.resolve({ ok: true, status: 200, json: async () => ({ price: 12.5, open: 12, high: 13, low: 11.9, volume: 5, prev_close: 12 }) });
  return Promise.resolve({ ok: false, status: 404 }); };
const env = { RAPIDAPI_KEY: 'test', EGXLIVE_PER_HOUR: '900', REQ_PER_RUN: '15' };
// simulate one hour of 1-minute ticks
let state = {}, t0 = Date.parse('2026-12-06T08:00:00Z'), maxLive = 0, calls = 0;
for (let m = 0; m < 60; m++) { const r = await refresh({ env, state, universe: U, hot: U.slice(0, 5), now: t0 + m * 60000, f: mock }); state = r.state; maxLive = Math.max(maxLive, r.liveCount); }
const used = state.quotas.egxlive.log.length;
console.log({ maxLive, usedInHour: used, delayedRows: Object.values(state.table).filter(r => r.src === 'delayed').length });
assert(used <= 900, 'quota respected'); assert(Object.values(state.table).every(r => r.src && r.age != null), 'every row labelled');
// failure: live provider 429 -> falls back to delayed, cools down
const bad = (u, o) => u.includes('/api/price/') ? Promise.resolve({ ok: false, status: 429 }) : mock(u, o);
const r2 = await refresh({ env, state: {}, universe: U, now: t0, f: bad });
console.log(r2.report, 'live', r2.liveCount); assert(r2.liveCount === 0 && Object.keys(r2.state.table).length === 298);
// no keys at all -> delayed only, no live calls
const r3 = await refresh({ env: {}, state: {}, universe: U, now: t0, f: mock }); console.log(r3.report); assert(r3.liveCount === 0);
console.log('ok');
