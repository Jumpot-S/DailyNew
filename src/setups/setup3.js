// Setup 3 — M1 ตั้ง Limit รอที่โซน SMA 720 / SMA 1440 (ตามภาพกติกาของผู้ใช้)
//  Entry: ราคาลงมาหาโซน = BUY LIMIT ที่ขอบบน · ราคาขึ้นไปหาโซน = SELL LIMIT ที่ขอบล่าง
//         ต้องอยู่เลย Swing ก่อนหน้า (Buy ใต้ Swing Low, Sell เหนือ Swing High) · เฉพาะทดสอบครั้งแรก (ไม่เล่น Retest)
//  SL:    เลยขอบโซนอีกด้าน 3×ATR(M1)
//  TP:    1 = SMA13/20 · 2 = SMA55 · 3 = Swing โครงสร้างถัดไป (ค่าราคา ณ ตอนเข้า)
// ผลทดสอบย้อนหลังติดลบ — ดู docs/setup3-backtest.md
export const AWAY = 60; // ต้องไม่แตะโซนมาอย่างน้อยกี่แท่ง จึงนับเป็นทดสอบครั้งแรก
export const SL_ATR = 3;
const SWING = 5;
const NEED = 1440 + AWAY + 2;

const f = (v) => v.toFixed(v < 10 ? 4 : 2);

function smaAt(bars, n, i) {
  let s = 0;
  for (let k = i - n + 1; k <= i; k++) s += bars[k].close;
  return s / n;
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
/** Swing ล่าสุดที่ยืนยันแล้ว ณ แท่ง i */
function lastSwing(bars, i, dir) {
  for (let k = i - SWING; k >= SWING; k--) {
    let ok = true;
    for (let j = k - SWING; j <= k + SWING && ok; j++) if (j !== k) ok = dir > 0 ? bars[j].low > bars[k].low : bars[j].high < bars[k].high;
    if (ok) return dir > 0 ? bars[k].low : bars[k].high;
  }
  return null;
}

export function evaluateSetup3({ bars, tf, want = 'auto' }) {
  const name = 'Setup 3 · M1 Limit SMA 720/1440';
  const wait = (detail) => ({ name, core: 1, dir: 0, word: 'BUY/SELL', items: [{ no: '01', title: 'กราฟ M1', ok: tf === '1m' ? null : false, detail }], ready: false, addOn: false, plan: null, intact: null });
  if (tf !== '1m') return wait('Setup นี้ใช้บนกราฟ 1m เท่านั้น กรุณาสลับกรอบเวลาเป็น 1m');
  const n = bars.length - 1; // แท่งที่กำลังวิ่ง
  if (n + 1 < NEED) return wait(`กำลังโหลดแท่ง M1 (ต้องมี ${NEED} มี ${n + 1})`);

  // เส้นโซนย้อนหลัง AWAY แท่ง (คำนวณแบบเลื่อนหน้าต่าง)
  const i = n - 1; // แท่งปิดล่าสุด
  const zone = [];
  let s7 = smaAt(bars, 720, i - AWAY) * 720;
  let s14 = smaAt(bars, 1440, i - AWAY) * 1440;
  for (let k = i - AWAY; k <= i; k++) {
    if (k > i - AWAY) {
      s7 += bars[k].close - bars[k - 720].close;
      s14 += bars[k].close - bars[k - 1440].close;
    }
    zone.push({ a: s7 / 720, b: s14 / 1440 });
  }
  const zAt = (k) => {
    const z = zone[k - (i - AWAY)];
    return { hi: Math.max(z.a, z.b), lo: Math.min(z.a, z.b) };
  };
  const { hi, lo } = zAt(i);
  const prev = bars[i];
  const dir = prev.close > hi ? 1 : prev.close < lo ? -1 : 0;
  const items = [{ no: '01', title: 'โซน SMA 720 / 1440', ok: dir !== 0, detail: `${f(lo)} – ${f(hi)} · ${dir > 0 ? 'ราคาอยู่เหนือโซน → รอ BUY' : dir < 0 ? 'ราคาอยู่ใต้โซน → รอ SELL' : 'ราคาอยู่ในโซน ห้ามเข้ากลางทาง'}` }];
  if (!dir) return { name, core: 1, dir: 0, word: 'BUY/SELL', items, ready: false, addOn: false, plan: null, intact: null };

  const word = dir > 0 ? 'BUY' : 'SELL';
  const edge = dir > 0 ? hi : lo;
  const far = dir > 0 ? lo : hi;
  // ครั้งแรก: AWAY แท่งก่อนหน้าไม่แตะโซน
  let first = true;
  for (let k = i - AWAY + 2; k <= i && first; k++) {
    const z = zAt(k - 1);
    const b = bars[k];
    const e = dir > 0 ? z.hi : z.lo;
    const crossed = (dir > 0 ? bars[k - 1].close > e && b.low <= e : bars[k - 1].close < e && b.high >= e);
    if (crossed || (b.low <= z.hi && b.high >= z.lo)) first = false;
  }
  items.push({ no: '02', title: 'ทดสอบครั้งแรก (ไม่เล่น Retest)', ok: first, detail: first ? `ไม่ได้แตะโซนมา ${AWAY} แท่งแล้ว` : `เพิ่งแตะโซนใน ${AWAY} แท่งล่าสุด → ข้ามรอบนี้` });
  const sw = lastSwing(bars, i, dir);
  const beyond = sw !== null && (dir > 0 ? edge < sw : edge > sw);
  items.push({ no: '03', title: `Limit อยู่${dir > 0 ? 'ใต้ Swing Low' : 'เหนือ Swing High'}`, ok: beyond, detail: sw === null ? 'ยังไม่พบ Swing' : `Swing ${f(sw)} · Limit ${f(edge)}` });

  const b = bars[n];
  const price = dir > 0 ? Math.min(edge, b.open) : Math.max(edge, b.open);
  const a = atrAt(bars, i);
  const sl = (dir > 0 ? Math.min(far, price) : Math.max(far, price)) - dir * SL_ATR * a;
  const out = (v) => v !== null && (v - price) * dir > 0.2 * a;
  const tps = [];
  const labels = [];
  const add = (v, label) => {
    if (out(v) && (!tps.length || (v - tps[tps.length - 1]) * dir > 0)) {
      tps.push(v);
      labels.push(label);
    }
  };
  const near = [[smaAt(bars, 13, i), 'SMA13'], [smaAt(bars, 20, i), 'SMA20']].filter((x) => out(x[0])).sort((x, y) => (x[0] - y[0]) * dir)[0];
  if (near) add(near[0], near[1]);
  add(smaAt(bars, 55, i), 'SMA55');
  add(lastSwing(bars, i, -dir), 'Swing');

  const allowed = want === 'auto' || (want === 'buy') === dir > 0;
  if (!allowed) items.push({ no: '—', title: 'ทิศทางที่เลือกในตั้งค่า', ok: false, detail: `ตั้งไว้เฉพาะ ${want.toUpperCase()}` });
  const valid = allowed && first && beyond && tps.length > 0;
  const touched = dir > 0 ? b.low <= edge : b.high >= edge;
  const rr = tps.length ? Math.abs(tps[0] - price) / Math.abs(price - sl) : 0;
  items.push({
    no: '04',
    title: `${word} LIMIT`,
    ok: valid,
    detail: `ราคา ${f(edge)} · SL ${f(sl)} · ${tps.map((v, k) => `TP${k + 1} ${f(v)} (${labels[k]})`).join(' · ') || 'ยังไม่มีเป้า'}${tps.length ? ` · TP1 = ${rr.toFixed(2)}R` : ''}`,
  });
  const ready = valid && touched;
  const risk = Math.abs(price - sl);
  const plan = ready ? { dir, limit: true, entry: price, sl, step: risk, tps, slBy: `เลยโซน ${SL_ATR}×ATR`, tpBy: labels.join(' → '), atr: a } : null;
  return { name, core: 4, dir, word, items, ready, addOn: false, plan, intact: null };
}
