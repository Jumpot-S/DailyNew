// Setup 2 — Trend Breakout: เบรกจุดสูง/ต่ำ 5 วัน ตามเทรนด์รายวัน
//  เทรนด์ (D1):  ปิด > EMA50 > EMA200 = ซื้อเท่านั้น · ปิด < EMA50 < EMA200 = ขายเท่านั้น
//  เข้า (H1):    แท่ง H1 "ปิด" ทะลุ High (Low) สูงสุดของ 120 แท่งก่อนหน้า
//  กรอง (H1):    SMA60 อยู่เหนือ Smoothed200 = ซื้อ · อยู่ใต้ = ขาย (ปิดได้ที่ setup.maFilter)
//  ออก:          SL/TP ตามตั้งค่า "เส้น Entry / TP / SL" (ค่าตั้งต้น: โครงสร้าง OB/S-D/Swing, ขั้นละ 1R)
// กติกานี้เลือกจากการทดสอบย้อนหลังทอง XAUUSD ปี 2015–2021 แล้วตรวจกับ 2022–ม.ค.2026 (ดู docs/setup2-backtest.md)
import { atr as atrFn } from '../indicators/oscillators.js';
import { analyzeSMC } from '../smc/index.js';
import { tradePlan } from '../analysis/signal.js';

export const BREAK_N = 120;
export const MIN_D1 = 220;
export const SETUP2_WANT = { '1h': 1500, '1d': 600 }; // H1 ยาวพอให้ Smoothed200 นิ่ง
const STRUCT_N = 600; // จำนวนแท่ง H1 ที่ใช้หาโครงสร้างสำหรับ SL (ตรงกับที่ทดสอบ)

/** SMA60 เทียบ Smoothed200 ของแท่ง H1 ที่ปิดแล้ว */
export function maTrend(h1Closed) {
  const c = h1Closed.map((b) => b.close);
  const sma60 = c.slice(-60).reduce((a, b) => a + b, 0) / Math.min(60, c.length);
  let smma200 = c[0];
  for (let i = 1; i < c.length; i++) smma200 = (smma200 * 199 + c[i]) / 200;
  return { dir: sma60 > smma200 ? 1 : sma60 < smma200 ? -1 : 0, sma60, smma200 };
}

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
  const useMA = settings.setup?.maFilter !== false;
  const m = maTrend(hc);
  const maOk = !!want && m.dir === want;
  if (useMA) items.push({ no: '03', title: 'SMA60 / Smoothed200 (H1)', ok: maOk, detail: `SMA60 ${f(m.sma60)} ${m.sma60 > m.smma200 ? '>' : '<'} SMMA200 ${f(m.smma200)}${want ? (maOk ? ' → ตรงทิศ' : ' → ยังสวนทิศ') : ''}` });
  const ready = trendOk && broke && (!useMA || maOk);

  // SL/TP: ใช้ตัวคำนวณเดียวกับแผนไม้ปกติ บนแท่ง H1
  const w = hc.slice(-STRUCT_N);
  const atrW = atrFn(w, 14);
  const a = atrW[atrW.length - 1];
  const calc = want ? tradePlan(want > 0 ? 'BUY' : 'SELL', price, a, analyzeSMC(w, atrW, settings.smc), w, settings) : null;
  items.push({ no: useMA ? '04' : '03', title: 'ความเสี่ยง (SL / TP)', ok: calc ? true : null, detail: calc ? `SL ${f(calc.sl)} จาก ${calc.slBy} · TP ขั้นละ ${f(calc.step)} · เสี่ยงต่อไม้ไม่เกิน 1% ของพอร์ต` : 'รอทิศเทรนด์' });
  const plan = ready ? calc : null;
  return { name, core: useMA ? 3 : 2, dir: want, word, items, ready, addOn: false, plan, intact: want ? t.dir === want : null };
}
