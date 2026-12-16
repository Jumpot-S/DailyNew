// Elliott Wave แบบอัตโนมัติ (ประมาณการจาก pivot) — ใช้เป็นแนวทางประกอบ ไม่ใช่คำตอบตายตัว
//  1) หา pivot สูง/ต่ำ แล้วเรียงให้สลับ สูง-ต่ำ (zigzag)
//  2) หาคลื่นแรงขับเคลื่อน (Impulse 1-2-3-4-5) ที่ล่าสุดและผ่านกฎของ Elliott:
//       • คลื่น 2 ไม่ย่อเกินจุดเริ่มคลื่น 1
//       • คลื่น 3 ไม่สั้นที่สุดใน 1,3,5
//       • คลื่น 4 ไม่ล้ำเข้าไปในโซนราคาของคลื่น 1
//  3) ถ้าคลื่น 5 จบแล้ว → หาคลื่นแก้ A-B-C ต่อท้าย · ถ้ายังไม่จบ → คำนวณเป้าหมายด้วย Fibonacci

import { findSwings } from '../smc/swings.js';

export function zigzag(bars, depth) {
  const { highs, lows } = findSwings(bars, depth);
  const piv = [
    ...highs.map((p) => ({ index: p.index, price: p.price, type: 'H' })),
    ...lows.map((p) => ({ index: p.index, price: p.price, type: 'L' })),
  ].sort((a, b) => a.index - b.index);
  const out = [];
  for (const p of piv) {
    const last = out[out.length - 1];
    if (last && last.type === p.type) {
      // ติดกันประเภทเดียวกัน → เก็บตัวที่สุดโต่งกว่า
      if ((p.type === 'H' && p.price > last.price) || (p.type === 'L' && p.price < last.price)) out[out.length - 1] = p;
    } else out.push(p);
  }
  // จุดล่าสุดที่ยังไม่ยืนยัน (อยู่ในช่วง depth แท่งท้าย) → ใช้เป็นปลายคลื่นที่กำลังเกิด
  const from = (out[out.length - 1]?.index ?? 0) + 1;
  if (from < bars.length) {
    const lastType = out[out.length - 1]?.type;
    let hi = null;
    let lo = null;
    for (let i = from; i < bars.length; i++) {
      if (!hi || bars[i].high >= hi.price) hi = { index: i, price: bars[i].high, type: 'H', live: true };
      if (!lo || bars[i].low <= lo.price) lo = { index: i, price: bars[i].low, type: 'L', live: true };
    }
    const tail = lastType === 'H' ? lo : lastType === 'L' ? hi : null;
    if (tail && (!out.length || tail.price !== out[out.length - 1].price)) out.push(tail);
  }
  return out;
}

const len = (a, b) => Math.abs(b.price - a.price);

/** ตรวจ p[0..n-1] ว่าเป็นคลื่นแรงขับเคลื่อนทิศ dir (1=ขึ้น, -1=ลง) ตามกฎ */
function isImpulse(p, dir) {
  const up = dir > 0;
  const gt = (a, b) => (up ? a > b : a < b); // a "ไกลกว่า" b ในทิศของเทรนด์
  const n = p.length;
  if (n >= 2 && !gt(p[1].price, p[0].price)) return false;
  if (n >= 3 && !gt(p[2].price, p[0].price)) return false; // 2 ไม่ย่อเกิน 100%
  if (n >= 4 && !gt(p[3].price, p[1].price)) return false; // 3 ทำจุดสูง/ต่ำใหม่
  if (n >= 5 && !gt(p[1].price, p[4].price)) return false; // 4 ไม่ล้ำโซนคลื่น 1
  if (n >= 5 && !gt(p[3].price, p[4].price)) return false;
  if (n >= 6) {
    if (!gt(p[5].price, p[4].price)) return false;
    const w1 = len(p[0], p[1]);
    const w3 = len(p[2], p[3]);
    const w5 = len(p[4], p[5]);
    if (w3 < w1 && w3 < w5) return false; // 3 ห้ามสั้นที่สุด
  }
  return true;
}

export function analyzeElliott(bars, opts = {}) {
  const depth = Math.max(2, opts.depth | 0 || 5);
  if (bars.length < depth * 8) return null;
  const startAt = Math.max(0, bars.length - (opts.lookback || 800));
  const sub = bars.slice(startAt);
  const piv = zigzag(sub, depth).map((p) => ({ ...p, index: p.index + startAt }));
  if (piv.length < 4) return null;

  // ขนาดขั้นต่ำของโครงสร้าง: กันนับคลื่นจิ๋วที่เป็นแค่ noise (เทียบกับช่วงเฉลี่ยของแท่ง)
  const avgRange = sub.reduce((acc, b) => acc + (b.high - b.low), 0) / sub.length;
  const minSpan = avgRange * (opts.minSpanBars || 5);

  // รวบรวมตัวเลือกจาก pivot ท้ายๆ แล้วเลือกโครงสร้าง "ใหญ่สุด" ที่ยังใหม่อยู่
  let best = null;
  let bestScore = -1;
  for (let e = piv.length - 1; e >= Math.max(3, piv.length - 12); e--) {
    for (const n of [6, 5, 4]) {
      const s0 = e - n + 1;
      if (s0 < 0) continue;
      const seg = piv.slice(s0, e + 1);
      const dir = seg[0].type === 'L' ? 1 : -1;
      if (!isImpulse(seg, dir)) continue;
      if (n === 4 && len(seg[2], seg[3]) < len(seg[0], seg[1])) continue;
      const span = len(seg[0], seg[n - 1]);
      if (span < minSpan) continue;
      const score = span * (n === 6 ? 1.15 : 1) * 0.92 ** (piv.length - 1 - e); // ใหญ่กว่า + ใหม่กว่า = ดีกว่า
      if (score > bestScore) {
        bestScore = score;
        best = { seg, dir, n, s: s0, e };
      }
    }
  }
  if (!best) return { piv, impulse: null };

  const { seg, dir, n, e } = best;
  const labels = ['0', '1', '2', '3', '4', '5'];
  const points = seg.map((p, i) => ({ ...p, label: labels[i], kind: 'impulse' }));

  // คลื่นแก้ A-B-C หลังคลื่น 5
  let corrective = [];
  if (n === 6) {
    const after = piv.slice(e + 1, e + 4);
    const cl = ['A', 'B', 'C'];
    const startP = seg[5];
    corrective = after.map((p, i) => ({ ...p, label: cl[i], kind: 'abc' }));
    // B ย่อ/เด้งไม่เกินต้นคลื่น A
    if (corrective[1] && (dir > 0 ? corrective[1].price > startP.price : corrective[1].price < startP.price)) corrective = corrective.slice(0, 1);
  }

  const w1 = len(seg[0], seg[1]);
  const notes = [];
  const ratios = {};
  if (n >= 3) ratios.w2 = len(seg[1], seg[2]) / w1;
  if (n >= 4) ratios.w3 = len(seg[2], seg[3]) / w1;
  if (n >= 5) ratios.w4 = len(seg[3], seg[4]) / len(seg[2], seg[3]);
  if (n >= 6) ratios.w5 = len(seg[4], seg[5]) / w1;

  // เป้าหมาย / จุดยกเลิก
  const targets = [];
  let invalid = null;
  const sgn = dir;
  if (n === 4) {
    // กำลังย่อคลื่น 4 → เป้าคลื่น 4 ที่ 38.2% ของคลื่น 3, 50%
    const w3 = len(seg[2], seg[3]);
    targets.push({ label: 'W4 38.2%', price: seg[3].price - sgn * w3 * 0.382 });
    targets.push({ label: 'W4 50%', price: seg[3].price - sgn * w3 * 0.5 });
    invalid = { label: 'ยกเลิกถ้าหลุด W1', price: seg[1].price };
  } else if (n === 5) {
    const base = seg[4].price;
    targets.push({ label: 'W5 = W1', price: base + sgn * w1 });
    targets.push({ label: 'W5 = 0.618×(W1→W3)', price: base + sgn * len(seg[0], seg[3]) * 0.618 });
    invalid = { label: 'ยกเลิกถ้าหลุด W1', price: seg[1].price };
  } else if (n === 6) {
    const total = len(seg[0], seg[5]);
    const endP = seg[5].price;
    targets.push({ label: 'แก้ 38.2%', price: endP - sgn * total * 0.382 });
    targets.push({ label: 'แก้ 61.8%', price: endP - sgn * total * 0.618 });
    invalid = { label: 'จบคลื่นถ้าทะลุ W5', price: endP };
  }

  const cur = n === 6 ? (corrective.length ? `คลื่นแก้ ${corrective.at(-1).label}` : 'จบคลื่น 5') : `คลื่น ${n - 1}${points.at(-1).live ? ' (กำลังเกิด)' : ''}`;
  const verdict =
    n === 6
      ? dir > 0 ? 'จบ Impulse ขาขึ้น → ระวังคลื่นแก้ลง' : 'จบ Impulse ขาลง → ระวังคลื่นแก้ขึ้น'
      : n === 5
        ? `รอคลื่น 5 ${dir > 0 ? 'ขึ้น' : 'ลง'} ต่อ`
        : n === 4
          ? `ย่อคลื่น 4 แล้วรอคลื่น 5 ${dir > 0 ? 'ขึ้น' : 'ลง'}`
          : '';

  return { piv, impulse: { dir, n, points, corrective, ratios, targets, invalid, cur, verdict, notes } };
}
