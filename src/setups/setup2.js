// Setup 2 — Trend Breakout: เบรกจุดสูง/ต่ำ 5 วัน ตามเทรนด์รายวัน
//  เทรนด์ (D1):  ปิด > EMA50 > EMA200 = ซื้อเท่านั้น · ปิด < EMA50 < EMA200 = ขายเท่านั้น
//  เข้า (H1):    แท่ง H1 "ปิด" ทะลุ High (Low) สูงสุดของ 120 แท่งก่อนหน้า
//  ออก:          SL = 2×ATR(H1) · TP ขั้นบันไดขั้นละ 2×ATR (กติกาตัวติดตามไม้ของแอป)
// กติกานี้เลือกจากการทดสอบย้อนหลังทอง XAUUSD ปี 2015–2021 แล้วตรวจกับ 2022–ม.ค.2026 (ดู docs/setup2-backtest.md)
import { atr as atrFn } from '../indicators/oscillators.js';

export const BREAK_N = 120;
export const SL_ATR = 2;
export const MIN_D1 = 220;
export const SETUP2_WANT = { '1h': 600, '1d': 600 };

const emaLast = (a, n) => {
  const k = 2 / (n + 1);
  let v = a[0];
  for (let i = 1; i < a.length; i++) v += k * (a[i] - v);
  return v;
};

/** เทรนด์รายวันจากแท่งที่ปิดแล้ว: 1 ขึ้น, -1 ลง, 0 ไม่ชัด */
export function dailyTrend(d1Closed) {
  const c = d1Closed.map((b) => b.close);
  const last = c[c.length - 1];
  const e50 = emaLast(c, 50);
  const e200 = emaLast(c, 200);
  const dir = last > e50 && e50 > e200 ? 1 : last < e50 && e50 < e200 ? -1 : 0;
  return { dir, close: last, e50, e200 };
}

/** ระดับเบรกเอาต์ของแท่ง H1 ที่ปิดล่าสุด */
export function breakout(h1Closed) {
  const n = h1Closed.length - 1;
  let hi = -Infinity;
  let lo = Infinity;
  for (let i = n - BREAK_N; i < n; i++) {
    hi = Math.max(hi, h1Closed[i].high);
    lo = Math.min(lo, h1Closed[i].low);
  }
  const close = h1Closed[n].close;
  return { hi, lo, close, dir: close > hi ? 1 : close < lo ? -1 : 0 };
}

const f = (v) => v.toFixed(v < 10 ? 4 : 2);

export function evaluateSetup2({ bars, settings, h1, d1 }) {
  const name = 'Setup 2 · Trend Breakout';
  const price = bars[bars.length - 1].close;
  const cfg = settings.setup?.dir || 'auto';
  const hc = h1 ? h1.slice(0, -1) : [];
  const dc = d1 ? d1.slice(0, -1) : [];
  const enough = hc.length > BREAK_N + 20 && dc.length >= MIN_D1;
  if (!enough) {
    const why = !h1 || !d1 ? 'กำลังโหลดข้อมูล H1/D1…' : `ข้อมูลย้อนหลังไม่พอ (ต้องมีรายวันอย่างน้อย ${MIN_D1} แท่ง มี ${dc.length})`;
    return { name, core: 2, dir: 0, word: 'BUY/SELL', items: [{ no: '01', title: 'ข้อมูล', ok: null, detail: why }], ready: false, addOn: false, plan: null, intact: null };
  }
  const t = dailyTrend(dc);
  const bo = breakout(hc);
  const want = cfg === 'buy' ? 1 : cfg === 'sell' ? -1 : t.dir;
  const word = want > 0 ? 'BUY' : want < 0 ? 'SELL' : 'BUY/SELL';
  const trendOk = !!want && t.dir === want;
  const items = [
    { no: '01', title: 'เทรนด์รายวัน (D1)', ok: trendOk, detail: `ปิด ${f(t.close)} · EMA50 ${f(t.e50)} · EMA200 ${f(t.e200)} → ${t.dir > 0 ? 'ขาขึ้น (ซื้อเท่านั้น)' : t.dir < 0 ? 'ขาลง (ขายเท่านั้น)' : 'ไม่ชัด งดเทรด'}` },
  ];
  const level = want < 0 ? bo.lo : bo.hi;
  const broke = !!want && bo.dir === want;
  items.push({
    no: '02',
    title: 'เบรก 5 วัน (H1 ปิดแท่ง)',
    ok: broke,
    detail: !want ? `กรอบ 5 วัน ${f(bo.lo)} – ${f(bo.hi)}` : broke ? `H1 ปิด ${f(bo.close)} ทะลุ ${f(level)}` : `รอ H1 ปิด${want > 0 ? 'เหนือ' : 'ใต้'} ${f(level)} (ห่าง ${f(Math.abs(level - price))})`,
  });
  const a = atrFn(hc, 14)[hc.length - 1];
  items.push({ no: '03', title: 'ความเสี่ยง', ok: true, detail: `SL = ${SL_ATR}×ATR H1 = ${f(SL_ATR * a)} · TP ขั้นละเท่ากัน · เสี่ยงต่อไม้ไม่เกิน 1% ของพอร์ต` });
  const ready = trendOk && broke;
  const risk = SL_ATR * a;
  const plan = ready ? { dir: want, entry: price, sl: price - want * risk, step: risk, slBy: `${SL_ATR}×ATR H1`, tpBy: '1R ต่อขั้น', tp1: price + want * risk, tp2: price + want * risk * 2, atr: a } : null;
  return { name, core: 2, dir: want, word, items, ready, addOn: false, plan, intact: want ? t.dir === want : null };
}
