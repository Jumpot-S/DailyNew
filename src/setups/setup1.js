// Setup 1 — Trend-following SELL (ปรับเป็นฝั่ง BUY ได้): กระบวนการคิดเป็นลำดับ 7 ข้อ
//  01 Market Structure H1/H4/D1  → ทิศหลัก
//  02 EMA 20/50/200              → ยืนยันเทรนด์
//  03 Resistance & Supply        → ไม่ไล่ราคา รอราคากลับมาที่โซน
//  04 Price Action (M1)          → Engulfing / แท่งถอดไส้ ยืนยันจุดเข้า
//  05 Breakout & Retest          → trendline M5 + M15 (ผ่านเมื่อกรอบใดกรอบหนึ่งเจอ) ใช้ "เติมออเดอร์"
//  06 S/R Flip                   → แนวรับเดิมกลายเป็นแนวต้าน ใช้ "เติมออเดอร์"
//  07 Run Trend                  → ถือต่อตราบโครงสร้างยังไม่เสีย
// เงื่อนไขเปิดไม้แรก = ข้อ 01–04 ผ่านครบ · ข้อ 05/06 = สัญญาณเติมไม้ · ข้อ 07 = ตัดสินใจถือ/ปิด
import { analyzeSMC } from '../smc/index.js';
import { findSwings } from '../smc/swings.js';
import { atr as atrFn } from '../indicators/oscillators.js';
import { findZones } from '../zones/supplyDemand.js';
import { SETUP3_REV } from './setup3.js';

export const SETUPS = [
  { id: 'none', label: 'ไม่ใช้ Setup (ตั้งค่าเอง)' },
  { id: 'setup1', label: 'Setup 1 · Trend Sell (โครงสร้าง + EMA + Supply + Price Action)' },
  { id: 'setup2', label: 'Setup 2 · SMA 60 + Smoothed 200 (สัญญาณจากระบบ)' },
  { id: 'setup3', label: 'Setup 3 · เส้นพระเจ้า SMA 1440 / 720 / 253' },
  { id: 'setup4', label: 'Setup 4 · Scalping EMA 20/50/100 + Williams Fractal (1m)' },
  { id: 'setup5', label: 'Setup 5 · ตามเทรนด์วัน + เบรก H1 (Claude เลือก)' },
];
export const SETUP_DIRS = [
  ['sell', 'เฉพาะ SELL (ค่าเริ่มต้น Setup 1)'],
  ['buy', 'เฉพาะ BUY (กลับด้าน)'],
  ['auto', 'อัตโนมัติ ตามเทรนด์'],
];
/** ข้อมูลหลายกรอบเวลาที่ Setup 1 ต้องใช้ */
export const SETUP1_WANT = { '1m': 200, '5m': 400, '15m': 400, '1h': 500, '4h': 400, '1d': 300 };

const last = (a) => a[a.length - 1];
const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
const ema = (a, n) => {
  const k = 2 / (n + 1);
  const o = [];
  a.forEach((v, i) => o.push(i ? o[i - 1] + k * (v - o[i - 1]) : v));
  return o;
};
const NAME = { 1: 'ขาขึ้น', '-1': 'ขาลง', 0: 'ไม่ชัด' };

// ---------- preset: ตั้งค่าแอปตาม Setup ----------
export const SETUP2_REV = 3; // เพิ่มเลขเมื่อค่าของ Setup 2 เปลี่ยน → ผู้ที่ใช้อยู่จะได้ค่าใหม่อัตโนมัติ
export const SETUP1_REV = 2;
/** การแสดงผลบนกราฟของ Setup 1 (ตามภาพตั้งค่าของผู้ใช้) · ไม่มีผลต่อการตรวจเช็กลิสต์ */
export function setup1Display(s) {
  if (s.setup.backup && !('vwap' in s.setup.backup)) s.setup.backup.vwap = { ...s.vwap };
  Object.assign(s.elliott, { enabled: true, showTargets: true, showZigzag: true, depth: 6, lookback: 800 });
  s.vwap.enabled = false;
  Object.assign(s.smc, { enabled: true, structure: true, orderBlocks: false, fvg: false, liquidity: true, premiumDiscount: false, swingLength: 5, maxZones: 4 });
  s.setup.rev1 = SETUP1_REV;
}
export function applyPreset(s, id = 'setup1') {
  const keep = ['ma', 'smc', 'zones', 'plan', 'elliott', 'alligator', 'timeframe', 'macd', 'rsi', 'stoch', 'vwap', 'news', 'fractal'];
  // สำรองค่าเดิมครั้งแรก (สำรองจากรุ่นก่อนอาจยังไม่มีบางหัวข้อ → เติมให้ครบ)
  if (!s.setup.backup) s.setup.backup = {};
  keep.forEach((k) => {
    if (!(k in s.setup.backup)) s.setup.backup[k] = JSON.parse(JSON.stringify(s[k]));
  });
  if (id === 'setup2') {
    // ค่าตามภาพหน้าตั้งค่าของผู้ใช้ · สัญญาณ BUY/SELL และ SL/TP ใช้การคำนวณปกติของระบบ
    [
      [false, 'EMA', 20, '#ef5350'],
      [false, 'EMA', 50, '#f9fb89'],
      [false, 'EMA', 200, '#38bdf8'],
      [false, 'SMA', 720, '#bc39f9'],
      [true, 'SMA', 60, '#c85fdd'],
      [true, 'SMMA', 200, '#44d67a'],
    ].forEach(([enabled, type, period, color], i) => Object.assign(s.ma[i], { enabled, type, period, source: 'close', color, width: 2 }));
    s.alligator.enabled = false;
    Object.assign(s.macd, { enabled: true, fast: 12, slow: 26, signal: 9 });
    Object.assign(s.macd.lines, { macd: false, signal: false, hist: true });
    Object.assign(s.macd.levels, { show: true, values: '0', style: 'dashed' });
    Object.assign(s.rsi, { enabled: false, period: 14, overbought: 70, oversold: 30 });
    Object.assign(s.rsi.levels, { show: true, values: '70,50,30', style: 'dashed' });
    Object.assign(s.stoch, { enabled: true, k: 14, kSmooth: 3, d: 3, overbought: 80, oversold: 20 });
    Object.assign(s.stoch.lines, { k: true, d: false });
    Object.assign(s.stoch.levels, { show: true, values: '85,80,50,15,10', style: 'dashed' });
    Object.assign(s.plan, { showLines: true, showEntry: true, showTP: true, showSL: true, slMode: 'auto', srcOB: true, srcSD: true, srcFVG: false, srcSwing: false, slAtr: 1.5, slBuf: 0.2, slMin: 0.5, slMax: 3, tpMode: 'rr', tpStep: 1, tpAtr: 1.5 });
    Object.assign(s.zones, { enabled: true, showTested: true, showBroken: false, strength: 1.6, maxZones: 3 });
    Object.assign(s.elliott, { enabled: true, showTargets: true, showZigzag: true, depth: 6, lookback: 800 });
    s.vwap.enabled = false;
    Object.assign(s.smc, { enabled: true, structure: true, orderBlocks: false, fvg: false, liquidity: true, premiumDiscount: false, swingLength: 5, maxZones: 4 });
    Object.assign(s.news, { enabled: true, minImpact: 'Medium', currencies: ['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'CHF', 'AUD', 'CAD', 'NZD'] });
    s.setup.rev = SETUP2_REV;
    return;
  }
  // Fractal ใช้เฉพาะ Setup 4
  s.fractal.enabled = id === 'setup4';
  if (id === 'setup4') {
    [[20, '#22c55e'], [50, '#fde047'], [100, '#ef4444']].forEach(([period, color], i) => Object.assign(s.ma[i], { enabled: true, type: 'EMA', period, source: 'close', color, width: 2 }));
    for (let i = 3; i < s.ma.length; i++) s.ma[i].enabled = false;
    Object.assign(s.plan, { showLines: true, showEntry: true, showTP: true, showSL: true });
    for (const k of ['smc', 'zones', 'elliott', 'alligator', 'vwap']) s[k].enabled = false;
    s.timeframe = '1m';
    return;
  }
  if (id === 'setup5') {
    // ค่าเดียวกับที่ใช้ทดสอบ (docs/setup5-backtest.md)
    [[60, 'SMA', '#a78bfa'], [200, 'SMMA', '#81c784']].forEach(([period, type, color], i) => Object.assign(s.ma[i], { enabled: true, type, period, source: 'close', color, width: 2 }));
    for (let i = 2; i < s.ma.length; i++) s.ma[i].enabled = false;
    Object.assign(s.plan, { showLines: true, showEntry: true, showTP: true, showSL: true, slMode: 'auto', srcOB: true, srcSD: true, srcFVG: false, srcSwing: true, slAtr: 1.5, slBuf: 0.2, slMin: 0.5, slMax: 3, tpMode: 'rr', tpStep: 1 });
    s.smc.swingLength = 5;
    s.zones.strength = 1.6;
    s.elliott.enabled = false;
    s.alligator.enabled = false;
    s.timeframe = '1h';
    return;
  }
  if (id === 'setup3') {
    // 13 แดง · 36 ส้ม · 55 ฟ้า · 253 เหลือง · 720 ม่วง · 1440 ขาว
    [[13, '#ef4444', 1], [36, '#fb923c', 1], [55, '#38bdf8', 1], [253, '#fde047', 2], [720, '#a855f7', 2], [1440, '#ffffff', 2]].forEach(([period, color, width], i) =>
      Object.assign(s.ma[i], { enabled: true, type: 'SMA', period, source: 'close', color, width }));
    Object.assign(s.plan, { showLines: true, showEntry: true, showTP: true, showSL: true });
    s.elliott.enabled = false;
    s.alligator.enabled = false;
    if (!['1m', '5m', '15m', '30m', '1h'].includes(s.timeframe)) s.timeframe = '1h';
    s.setup.rev3 = SETUP3_REV;
    return;
  }
  const base = s.ma;
  const set = (i, period, color, width) => Object.assign(base[i], { enabled: true, type: 'EMA', period, source: 'close', color, width });
  set(0, 20, '#38bdf8', 1);
  set(1, 50, '#f472b6', 2);
  set(2, 200, '#f5f5f4', 2);
  for (let i = 3; i < base.length; i++) base[i].enabled = false;
  setup1Display(s);
  Object.assign(s.zones, { enabled: true, strength: 1.5, showBroken: false });
  Object.assign(s.plan, { showLines: true, showEntry: true, showTP: true, showSL: true, tpStep: 1 });
  s.alligator.enabled = false;
  if (!['5m', '15m'].includes(s.timeframe)) s.timeframe = '15m'; // เทรดหา retest ที่ M5/M15
}
export function restorePreset(s) {
  const b = s.setup.backup;
  if (b) Object.keys(b).forEach((k) => (s[k] = b[k]));
  s.setup.backup = null;
}

// ---------- โครงสร้างกรอบใหญ่ ----------
export function analyzeHTF(bars, swingLength = 5) {
  if (!bars || bars.length < 40) return null;
  const b = bars.slice(0, -1); // เฉพาะแท่งที่ปิดแล้ว
  const smc = analyzeSMC(b, atrFn(b, 14), { swingLength, maxZones: 4 });
  const closes = b.map((x) => x.close);
  const e = [20, 50, 200].map((n) => last(ema(closes, n)));
  const sw = findSwings(b, Math.max(3, swingLength));
  return { trend: smc.trend, ev: smc.lastEvent, price: last(b).close, ema: e, atr: last(atrFn(b, 14)), smc, zones: findZones(b, { strength: 1.4, maxZones: 6, showTested: true, showBroken: false }), highs: sw.highs.slice(-3), lows: sw.lows.slice(-3), bars: b };
}

// ---------- Price Action (M1) ----------
function priceAction(m1, dir) {
  if (!m1 || m1.length < 10) return null;
  const b = m1.slice(0, -1).slice(-8);
  for (let i = b.length - 1; i >= 1; i--) {
    const c = b[i];
    const p = b[i - 1];
    const body = Math.abs(c.close - c.open) || 1e-9;
    const rng = c.high - c.low || 1e-9;
    const ago = b.length - 1 - i;
    if (ago > 2) break; // ต้องเพิ่งเกิด (ไม่เกิน 3 แท่งล่าสุด)
    if (dir < 0) {
      if (p.close > p.open && c.close < c.open && c.open >= p.close && c.close <= p.open && body >= Math.abs(p.close - p.open)) return { what: 'Bearish Engulfing', ago };
      const up = c.high - Math.max(c.open, c.close);
      if (up >= 2 * body && up >= 0.55 * rng) return { what: 'แท่งถอดไส้บนยาว (Rejection)', ago };
    } else {
      if (p.close < p.open && c.close > c.open && c.open <= p.close && c.close >= p.open && body >= Math.abs(p.close - p.open)) return { what: 'Bullish Engulfing', ago };
      const dn = Math.min(c.open, c.close) - c.low;
      if (dn >= 2 * body && dn >= 0.55 * rng) return { what: 'แท่งถอดไส้ล่างยาว (Rejection)', ago };
    }
  }
  return { what: null };
}

// ---------- Trendline Breakout & Retest ----------
function breakRetest(bars, dir, a) {
  const sw = findSwings(bars, 3);
  const pts = (dir < 0 ? sw.lows : sw.highs).slice(-2);
  if (pts.length < 2) return { ok: false, detail: 'ยังไม่พบเส้นแนวโน้ม (swing ไม่พอ)' };
  const [p1, p2] = pts;
  const slope = (p2.price - p1.price) / (p2.index - p1.index);
  const at = (i) => p2.price + slope * (i - p2.index);
  const n = bars.length - 1;
  let br = -1;
  for (let i = p2.index + 1; i <= n; i++) if (dir < 0 ? bars[i].close < at(i) : bars[i].close > at(i)) { br = i; break; }
  if (br < 0 || n - br > 50) return { ok: false, detail: br < 0 ? `เส้นแนวโน้ม${dir < 0 ? 'รับ' : 'ต้าน'}ยังไม่ถูกเบรก` : 'เบรกไปนานแล้ว ไม่ใช่ retest ล่าสุด' };
  let touched = false;
  for (let i = Math.max(br + 1, n - 12); i <= n; i++) {
    const near = dir < 0 ? bars[i].high >= at(i) - 0.35 * a : bars[i].low <= at(i) + 0.35 * a;
    if (near) touched = true;
  }
  const now = dir < 0 ? bars[n].close < at(n) + 0.1 * a : bars[n].close > at(n) - 0.1 * a;
  return touched && now ? { ok: true, detail: `เบรกเส้นแนวโน้มแล้วกลับมาเทสต์ที่ ~${at(n).toFixed(2)}` } : { ok: false, detail: touched ? 'เทสต์แล้วแต่ราคากลับเข้าเส้น (ไม่ผ่าน)' : 'เบรกแล้ว รอราคากลับมาเทสต์เส้น' };
}

// ---------- S/R Flip ----------
function srFlip(bars, dir, a) {
  const sw = findSwings(bars, 3);
  const arr = (dir < 0 ? sw.lows : sw.highs).slice(-6).reverse();
  const n = bars.length - 1;
  for (const L of arr) {
    let br = -1;
    for (let j = L.confirmedAt; j <= n; j++) if (dir < 0 ? bars[j].close < L.price : bars[j].close > L.price) { br = j; break; }
    if (br < 0 || n - br > 80) continue;
    let touched = false;
    for (let i = Math.max(br + 1, n - 10); i <= n; i++) if (dir < 0 ? bars[i].high >= L.price - 0.35 * a : bars[i].low <= L.price + 0.35 * a) touched = true;
    const now = dir < 0 ? bars[n].close < L.price + 0.1 * a : bars[n].close > L.price - 0.1 * a;
    if (touched && now) return { ok: true, detail: `${dir < 0 ? 'แนวรับ' : 'แนวต้าน'}เดิม ${L.price.toFixed(2)} กลายเป็น${dir < 0 ? 'แนวต้าน' : 'แนวรับ'} (retest)` };
  }
  return { ok: false, detail: `ยังไม่พบ${dir < 0 ? 'แนวรับ' : 'แนวต้าน'}เดิมที่ถูกหักแล้วกลับมาเทสต์` };
}

/** ประเมิน Setup 1 ทั้ง 7 ข้อ → { dir, items[], ready, plan } */
export function evaluateSetup1({ bars, ind, smc, settings, tf, htf, m1, m5, m15 }) {
  const items = [];
  const price = last(bars).close;
  const a = last(ind.atr) || 1;
  const { h1, h4, d1 } = htf || {};

  // ทิศ
  const cfg = settings.setup?.dir || 'sell';
  let dir = cfg === 'sell' ? -1 : cfg === 'buy' ? 1 : sign(h4?.trend || h1?.trend || 0);
  if (!dir) dir = -1;
  const word = dir < 0 ? 'SELL' : 'BUY';

  // 01
  if (!h1 || !h4 || !d1) {
    items.push({ no: '01', title: 'Market Structure H1/H4/D1', ok: null, detail: 'กำลังโหลดข้อมูลหลายกรอบเวลา…' });
  } else {
    const agree = [h1, h4, d1].filter((x) => x.trend === dir).length;
    const ok = agree >= 2 && h4.trend === dir;
    items.push({ no: '01', title: 'Market Structure H1/H4/D1', ok, detail: `H1 ${NAME[h1.trend]} · H4 ${NAME[h4.trend]} · D1 ${NAME[d1.trend]} → ${ok ? 'ตรงกับทิศ ' + word : 'ยังไม่ชัดว่าเป็นทิศ ' + word}` });
  }
  // 02
  if (!h1) items.push({ no: '02', title: 'EMA 20/50/200', ok: null, detail: 'รอข้อมูล H1…' });
  else {
    const [e20, e50, e200] = h1.ema;
    const ok = dir < 0 ? e20 < e50 && e50 < e200 && h1.price < e50 : e20 > e50 && e50 > e200 && h1.price > e50;
    const ce = [20, 50, 200].map((n) => last(ema(bars.map((x) => x.close), n)));
    const cok = dir < 0 ? price < ce[1] && ce[1] < ce[2] : price > ce[1] && ce[1] > ce[2];
    items.push({ no: '02', title: 'EMA 20/50/200', ok, detail: `H1: EMA20 ${e20 < e50 ? '<' : '>'} EMA50 ${e50 < e200 ? '<' : '>'} EMA200 · กราฟ ${tf}: ${cok ? 'เรียงตัวตรงทิศ' : 'ยังไม่เรียงตัว'}` });
  }
  // 03 โซนที่รอ (ไม่ไล่ราคา)
  const want = dir < 0 ? 'supply' : 'demand';
  const cand = [];
  const addZ = (zs, src) => (zs || []).filter((z) => z.type === want).forEach((z) => cand.push({ top: z.top, bottom: z.bottom, src }));
  addZ(findZones(bars, { strength: 1.4, maxZones: 6, showTested: true, showBroken: false }), `Supply/Demand ${tf}`);
  addZ(h1?.zones, 'Supply/Demand H1');
  (smc?.orderBlocks || []).filter((o) => o.dir === -dir).forEach((o) => cand.push({ top: o.top, bottom: o.bottom, src: `Order Block ${tf}` }));
  (dir < 0 ? h1?.highs : h1?.lows)?.forEach((w) => cand.push({ top: w.price + 0.15 * a, bottom: w.price - 0.15 * a, src: `${dir < 0 ? 'แนวต้าน' : 'แนวรับ'} H1 ${w.price.toFixed(2)}` }));
  const inside = cand.filter((z) => price >= z.bottom - 0.3 * a && price <= z.top + 0.3 * a).sort((x, y) => x.top - x.bottom - (y.top - y.bottom))[0];
  let nearTxt = '';
  if (!inside) {
    const ahead = cand.filter((z) => (dir < 0 ? z.bottom > price : z.top < price)).sort((x, y) => Math.abs((dir < 0 ? x.bottom : x.top) - price) - Math.abs((dir < 0 ? y.bottom : y.top) - price))[0];
    nearTxt = ahead ? ` · โซนถัดไปที่ ${(dir < 0 ? ahead.bottom : ahead.top).toFixed(2)} (${ahead.src}) รอราคามา อย่าไล่` : ' · ยังไม่พบโซนด้านบน/ล่างที่รอได้';
  }
  items.push({ no: '03', title: dir < 0 ? 'Resistance & Supply' : 'Support & Demand', ok: !!inside, detail: inside ? `ราคาอยู่ในโซน ${inside.src} ${inside.bottom.toFixed(2)}–${inside.top.toFixed(2)}` : `ราคายังไม่อยู่ในโซนที่เหมาะ${nearTxt}` });
  // 04
  const pa = priceAction(m1, dir);
  items.push({ no: '04', title: 'Price Action (M1)', ok: pa === null ? null : !!pa.what, detail: pa === null ? 'รอข้อมูล M1…' : pa.what ? `${pa.what} บน M1 (${pa.ago === 0 ? 'แท่งล่าสุดที่ปิด' : pa.ago + ' แท่งก่อน'})` : `ยังไม่มี ${dir < 0 ? 'Bearish Engulfing / ถอดไส้บน' : 'Bullish Engulfing / ถอดไส้ล่าง'} ใน M1` });
  // 05/06 (M5/M15)
  // M5 และ M15 ตรวจพร้อมกัน — ผ่านเมื่อกรอบใดกรอบหนึ่งเจอ และบอกว่าเจอจากกรอบไหน
  const frames = [
    ['M5', tf === '5m' ? bars : m5],
    ['M15', tf === '15m' ? bars : m15],
  ];
  const scan = (fn) => {
    const res = frames.map(([name, b]) => {
      if (!b || b.length < 30) return { name, ok: null, detail: 'รอข้อมูล…' };
      const fa = last(atrFn(b, 14)) || a;
      return { name, ...fn(b, dir, fa) };
    });
    const hit = res.filter((r) => r.ok === true);
    if (hit.length) return { ok: true, detail: `พบที่ ${hit.map((r) => r.name).join(' + ')}: ${hit[0].detail}` };
    if (res.every((r) => r.ok === null)) return { ok: null, detail: 'รอข้อมูล M5/M15…' };
    return { ok: false, detail: res.map((r) => `${r.name}: ${r.detail}`).join(' · ') };
  };
  items.push({ no: '05', title: 'Breakout & Retest (M5/M15)', ...scan(breakRetest), addon: true });
  items.push({ no: '06', title: 'S/R Flip (M5/M15)', ...scan(srFlip), addon: true });
  // 07
  let intact = null;
  if (h1 && h4) {
    const bad = [h1, h4].find((x) => x.ev && x.ev.type === 'CHoCH' && x.ev.dir === -dir);
    intact = h4.trend === dir && h1.trend === dir && !bad;
    items.push({ no: '07', title: 'Run Trend', ok: intact, detail: intact ? 'โครงสร้างกรอบใหญ่ยังไม่เสีย → มีเหตุผลถือออเดอร์ต่อ ตามแผน SL/TP' : 'โครงสร้างกรอบใหญ่เริ่มเปลี่ยน (CHoCH/สวนทิศ) → พิจารณาปิดไม้/ไม่เติมไม้', runtrend: true });
  } else items.push({ no: '07', title: 'Run Trend', ok: null, detail: 'รอข้อมูลโครงสร้างกรอบใหญ่…', runtrend: true });

  const entryOk = items.slice(0, 4).every((i) => i.ok === true);
  const addOn = items.slice(4, 6).some((i) => i.ok === true);
  let plan = null;
  if (entryOk) {
    const zTop = inside ? (dir < 0 ? inside.top : inside.bottom) : price - dir * a;
    let sl = dir < 0 ? zTop + 0.2 * a : zTop - 0.2 * a; // เผื่อ 0.2 ATR หลังโซน
    // กัน SL ชิดเกินไป/อยู่ผิดด้าน
    if (Math.abs(price - sl) < 0.5 * a || (dir < 0 ? sl <= price : sl >= price)) sl = dir < 0 ? price + 0.5 * a : price - 0.5 * a;
    const risk = Math.abs(price - sl);
    const k = Number(settings.plan.tpStep) || 1;
    plan = { dir, entry: price, sl, step: risk * k, slBy: `หลังโซน ${inside?.src || ''}`.trim(), tpBy: `${k}R ต่อขั้น (Run Trend)`, tp1: price + dir * risk * k, tp2: price + dir * risk * k * 2, atr: a };
  }
  return { name: `Setup 1 · Trend ${word}`, core: 4, dir, word, items, ready: entryOk, addOn, plan, intact };
}
