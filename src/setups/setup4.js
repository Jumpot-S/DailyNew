// Setup 4 — Scalping ตามเทรนด์: EMA 20 / 50 / 100 + Williams Fractal (ตามภาพของผู้ใช้ · กรอบเวลา 1 นาที)
//  BUY : 20 > 50 > 100 ไม่พันกัน → ย่อมาที่ EMA20/50 → เกิด Fractal ขาขึ้น → เข้า · SL ใต้ EMA100 · TP 1.5R
//  SELL: กลับด้าน
//  ปิดเหนือ/ใต้ EMA100 สวนทาง = แนวโน้มเดิมล้มเหลว → ตัดขาดทุนทันที
// ตัวเลขเผื่อระยะ (×ATR, จำนวนแท่ง) ภาพไม่ได้กำหนด เป็นค่าที่แอปตั้งเอง
import { isFractal, FRACTAL_N } from '../analysis/fractal.js';

export const RR = 1.5;
const HOLD = 10; // เส้นต้องเรียงต่อเนื่องกี่แท่ง
const GAP_ATR = 0.1; // ระยะห่างขั้นต่ำระหว่างเส้น
const SL_PAD = 0.2;
const NEED = 300;

const f = (v) => v.toFixed(v < 10 ? 4 : 2);

function ema(bars, n) {
  const k = 2 / (n + 1);
  const out = new Array(bars.length);
  let p = bars[0].close;
  for (let i = 0; i < bars.length; i++) out[i] = p = i ? bars[i].close * k + p * (1 - k) : p;
  return out;
}
function atrAt(bars, i) {
  const from = Math.max(1, i - 200);
  let p = bars[from - 1].high - bars[from - 1].low;
  for (let k = from; k <= i; k++) {
    const b = bars[k];
    const c = bars[k - 1].close;
    p = (p * 13 + Math.max(b.high - b.low, Math.abs(b.high - c), Math.abs(b.low - c))) / 14;
  }
  return p;
}

export function evaluateSetup4({ bars, tf, want = 'auto' }) {
  const name = 'Setup 4 · EMA 20/50/100 + Fractal';
  const out0 = { name, core: 0, dir: 0, word: 'BUY/SELL', ready: false, addOn: false, plan: null, intact: null, cut: null };
  if (bars.length < NEED) return { ...out0, items: [{ no: '01', title: 'ข้อมูลกราฟ', ok: null, detail: `กำลังโหลดแท่ง (ต้องมี ${NEED} มี ${bars.length})` }], status: 'กำลังโหลดข้อมูล' };

  const n = bars.length - 1; // แท่งที่กำลังวิ่ง
  const i = n - 1; // แท่งปิดล่าสุด
  const e20 = ema(bars, 20);
  const e50 = ema(bars, 50);
  const e100 = ema(bars, 100);
  const atr = atrAt(bars, i);
  // แท่งปิดสวนฝั่ง EMA100 → ไม้ฝั่งนั้นต้องตัด
  const cut = { 1: bars[i].close < e100[i], '-1': bars[i].close > e100[i] };

  const stacked = (k, d) => (e20[k] - e50[k]) * d > 0 && (e50[k] - e100[k]) * d > 0;
  const dir = stacked(i, 1) ? 1 : stacked(i, -1) ? -1 : 0;
  const lines = `EMA20 ${f(e20[i])} · EMA50 ${f(e50[i])} · EMA100 ${f(e100[i])}`;
  const items = [
    {
      no: '01',
      title: 'EMA 20 / 50 / 100 เรียงตัว',
      ok: dir !== 0,
      detail: `${lines} · ${dir > 0 ? 'ขาขึ้น → หา BUY' : dir < 0 ? 'ขาลง → หา SELL' : 'ยังไม่เรียงตัว ห้ามเทรด'}`,
    },
  ];
  if (!dir) return { ...out0, cut, items, status: '⛔ เส้น EMA ไม่เรียงตัว · รอ' };

  const word = dir > 0 ? 'BUY' : 'SELL';
  const allowed = want === 'auto' || (want === 'buy') === dir > 0;

  let clean = (e20[i] - e50[i]) * dir >= GAP_ATR * atr && (e50[i] - e100[i]) * dir >= GAP_ATR * atr;
  for (let k = i - HOLD + 1; k <= i && clean; k++) clean = stacked(k, dir);
  items.push({ no: '02', title: 'เส้นไม่พันกัน', ok: clean, detail: clean ? `เรียงต่อเนื่องอย่างน้อย ${HOLD} แท่ง` : 'เส้นชิดกันหรือเพิ่งตัดกัน → เลี่ยงการเทรด' });

  // Fractal ล่าสุดตามทิศ (ยืนยันแล้วด้วยแท่งปิด)
  let k = i - FRACTAL_N;
  const view = bars.slice(0, n);
  while (k > i - 40 && !isFractal(view, k, dir)) k--;
  const found = k > i - 40;
  const tip = found ? (dir > 0 ? bars[k].low : bars[k].high) : null;
  const pulled = found && (tip - e20[k]) * dir <= 0;
  let held = found;
  for (let j = k; j <= i && held; j++) held = (bars[j].close - e100[j]) * dir > 0;
  const fresh = found && k === i - FRACTAL_N;

  items.push({ no: '03', title: `ราคา${dir > 0 ? 'ย่อลง' : 'ดีดขึ้น'}มาที่ EMA 20 / 50`, ok: pulled, detail: pulled ? `ปลาย Fractal ${f(tip)} ถึงแนว EMA20` : 'รอราคากลับมาที่เส้น' });
  items.push({ no: '04', title: 'ไม่ปิดทะลุ EMA 100', ok: held && !cut[dir], detail: held && !cut[dir] ? 'ทิศทางเดิมยังอยู่' : 'ราคาปิดสวนฝั่ง EMA100 → ไม่เข้า' });
  items.push({
    no: '05',
    title: `Williams Fractal ${dir > 0 ? 'ขาขึ้น (ลูกศรเขียว)' : 'ขาลง (ลูกศรแดง)'}`,
    ok: fresh && pulled,
    detail: fresh ? 'เพิ่งยืนยัน (แท่งที่ 2 หลังจุดกลับตัวปิดแล้ว)' : found ? `อันล่าสุดผ่านมา ${i - k} แท่ง รออันใหม่` : 'ยังไม่เกิด',
  });
  if (!allowed) items.push({ no: '—', title: 'ทิศทางที่เลือกในตั้งค่า', ok: false, detail: `ตั้งไว้เฉพาะ ${want.toUpperCase()}` });

  const entry = bars[n].close;
  const base = found ? (dir > 0 ? Math.min(tip, e100[i]) : Math.max(tip, e100[i])) : e100[i];
  const sl = base - dir * SL_PAD * atr;
  const risk = (entry - sl) * dir;
  const tp = entry + dir * RR * risk;
  const ready = allowed && clean && pulled && held && fresh && !cut[dir] && risk > 0;
  items.push({
    no: '06',
    title: `SL พ้น EMA 100 · TP ${RR} เท่า`,
    ok: ready ? true : null,
    detail: `${ready ? 'เข้า' : 'ถ้าเข้าตอนนี้'} ${f(entry)} · SL ${f(sl)} · TP ${f(tp)}${tf === '1m' ? '' : ' · ภาพกำหนดให้ใช้กราฟ 1m'}`,
  });
  const plan = ready ? { dir, entry, sl, step: risk * RR, tps: [tp], cutEma: true, slBy: 'พ้น EMA100', tpBy: `${RR}R`, atr } : null;
  const done = [clean, pulled, held, fresh].filter(Boolean).length;
  const status = plan ? `✅ พร้อมเข้า ${word}` : !clean ? '⛔ เส้นพันกัน · รอ' : `รอจังหวะ ${word} · ผ่าน ${done}/4`;
  return { ...out0, cut, dir, word, items, ready, plan, status };
}
