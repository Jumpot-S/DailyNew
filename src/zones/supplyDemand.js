// Supply & Demand zone (แนวรับ-ต้านแบบโซนจากจุดเริ่มแรงซื้อ/ขายใหญ่)
//  - Base  = แท่งเล็ก 1–3 แท่งที่ราคาพักตัว (ช่วงสะสมคำสั่ง)
//  - Impulse = แท่งถัดมาพุ่งออกแรงมาก (ช่วงกว้างเทียบ ATR) และปิดทะลุกรอบ base
//  - Demand: base ก่อนพุ่งขึ้น (โซนรอซื้อ) · Supply: base ก่อนพุ่งลง (โซนรอขาย)
//  - โซนจะ "ถูกทดสอบ" เมื่อราคากลับมาแตะ และ "พัง" เมื่อราคาปิดทะลุหลุดโซน (ตัดออก)

function atrSeries(bars, n = 14) {
  const tr = bars.map((b, i) => (i ? Math.max(b.high - b.low, Math.abs(b.high - bars[i - 1].close), Math.abs(b.low - bars[i - 1].close)) : b.high - b.low));
  const out = new Array(bars.length).fill(null);
  let sum = 0;
  for (let i = 0; i < bars.length; i++) {
    sum += tr[i];
    if (i >= n) sum -= tr[i - n];
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}

export function findZones(bars, o = {}) {
  const k = o.strength || 1.6; // ความแรงของ impulse (เท่าของ ATR)
  const maxBase = 3;
  const n = bars.length;
  if (n < 40) return [];
  const atr = atrSeries(bars);
  const start = Math.max(16, n - (o.lookback || 600));
  const zones = [];

  for (let b = start; b < n - 1; b++) {
    const a = atr[b];
    if (!a) continue;
    // base: แท่งเล็กต่อเนื่องจบที่ b
    let len = 0;
    while (len < maxBase && b - len >= 0) {
      const c = bars[b - len];
      if (c.high - c.low > 1.1 * a || Math.abs(c.close - c.open) > 0.6 * (c.high - c.low) + 0.35 * a) break;
      len++;
    }
    if (!len) continue;
    const base = bars.slice(b - len + 1, b + 1);
    const bHigh = Math.max(...base.map((c) => c.high));
    const bLow = Math.min(...base.map((c) => c.low));
    const imp = bars[b + 1];
    const body = Math.abs(imp.close - imp.open);
    const rng = imp.high - imp.low;
    if (rng < k * a || body < 0.55 * rng) continue; // impulse ต้องใหญ่และเป็นแท่งทึบ
    let dir = 0;
    if (imp.close > imp.open && imp.close > bHigh) dir = 1;
    else if (imp.close < imp.open && imp.close < bLow) dir = -1;
    if (!dir) continue;

    const bodyTop = Math.max(...base.map((c) => Math.max(c.open, c.close)));
    const bodyBot = Math.min(...base.map((c) => Math.min(c.open, c.close)));
    const z = {
      type: dir > 0 ? 'demand' : 'supply',
      from: b - len + 1,
      top: dir > 0 ? bodyTop : bHigh,
      bottom: dir > 0 ? bLow : bodyBot,
      strength: rng / a,
      tested: 0,
      broken: false,
    };
    if (z.top <= z.bottom) continue;
    // ติดตามชะตากรรมของโซนหลัง impulse
    let inside = false;
    for (let i = b + 2; i < n; i++) {
      const c = bars[i];
      if (dir > 0 ? c.close < z.bottom : c.close > z.top) {
        z.broken = true;
        break;
      }
      const touch = dir > 0 ? c.low <= z.top : c.high >= z.bottom;
      if (touch && !inside) z.tested++;
      inside = touch;
    }
    zones.push(z);
  }

  // รวมโซนที่ซ้อนกัน (ชนิดเดียวกัน) เก็บอันที่ใหม่กว่า
  const out = [];
  for (const z of zones.sort((x, y) => y.from - x.from)) {
    const dup = out.some((q) => q.type === z.type && Math.min(q.top, z.top) - Math.max(q.bottom, z.bottom) > 0.5 * Math.min(q.top - q.bottom, z.top - z.bottom));
    if (!dup) out.push(z);
  }
  const last = bars[n - 1].close;
  const live = out.filter((z) => (o.showBroken ? true : !z.broken) && (o.showTested !== false || z.tested === 0));
  // เลือกใกล้ราคาปัจจุบันที่สุดฝั่งละ maxZones
  const per = o.maxZones || 3;
  const dist = (z) => Math.min(Math.abs(last - z.top), Math.abs(last - z.bottom), last >= z.bottom && last <= z.top ? 0 : Infinity);
  const pick = (t) => live.filter((z) => z.type === t).sort((x, y) => dist(x) - dist(y)).slice(0, per);
  return [...pick('demand'), ...pick('supply')];
}
