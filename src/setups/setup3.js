// Setup 3 — กำแพง SMA 720 / 1440 + จังหวะตาม SMA 55 (จากภาพอินโฟกราฟิกและสมุดโน้ตของผู้ใช้)
//  เส้น: 13 แดง (TP1) · 253 เหลือง (TP2) · 55 ฟ้า (TP3 / จับจังหวะ) · 720 ชมพู (กำแพงรอง) · 1440 ขาว (กำแพงใหญ่)
//  BUY: ราคาเหนือ 720 และ 1440 · SELL: ราคาใต้ทั้งสองเส้น (กลับด้านทุกข้อ)
//  แบบ A แท่งยืนยัน: SMA55 ชี้ขึ้น → ราคาย่อใกล้ SMA55 → แท่งยืนยัน → BUY หลังแท่งปิด
//  แบบ B Limit: ตั้ง BUY LIMIT ที่เส้นกำแพง ครั้งแรกเท่านั้น (ไม่เล่น Retest) · TP ใต้เส้น 13 → 253 → 55
//  NO TRADE: 55/720/1440 พันกัน หรือราคาแกว่งไปมาที่เส้น
// ตัวเลขระยะต่าง ๆ (×ATR) ภาพไม่ได้กำหนด เป็นค่าที่แอปตั้งเอง
export const SETUP3_REV = 2;
export const SETUP3_WANT = { '1h': 320 };
export const AWAY = 60; // ต้องไม่แตะโซนมาอย่างน้อยกี่แท่ง จึงนับเป็นทดสอบครั้งแรก
const SWING = 5;
const NEED = 1440 + AWAY + 2;
const TANGLE_ATR = 3; // 55/720/1440 ห่างกันรวมน้อยกว่านี้ = พันกัน
const NEAR_ATR = 0.5; // ย่อเข้าใกล้ SMA55
const CHOP_CROSS = 4; // ปิดตัดข้าม SMA55 กี่ครั้งใน 30 แท่ง = แกว่ง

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

/** แท่งยืนยัน: ปิดตามทิศ และ (ทะลุแท่งก่อน / กลืนกิน / ไส้ปฏิเสธยาว) */
function confirmCandle(b, p, dir) {
  if ((b.close - b.open) * dir <= 0) return null;
  if (dir > 0 ? b.close > p.high : b.close < p.low) return `ปิดทะลุ${dir > 0 ? 'ยอด' : 'ก้น'}แท่งก่อน`;
  if ((p.close - p.open) * dir < 0 && (b.close - p.open) * dir >= 0 && (p.close - b.open) * dir >= 0) return 'แท่งกลืนกิน';
  const body = Math.abs(b.close - b.open);
  const wick = dir > 0 ? Math.min(b.open, b.close) - b.low : b.high - Math.max(b.open, b.close);
  if (wick >= 2 * body && wick >= 0.5 * (b.high - b.low)) return 'ไส้ปฏิเสธยาว';
  return null;
}

/** ภาพใหญ่ H1 เทียบ SMA253 (ข้อมูลประกอบ ไม่บังคับ) */
function h1View(h1) {
  if (!h1 || h1.length < 265) return null;
  const i = h1.length - 2;
  const m = smaAt(h1, 253, i);
  return { dir: h1[i].close > m ? 1 : -1, ma: m };
}

const G_TREND = 'ดูทิศก่อน';
const G_A = 'แบบ A · รอแท่งยืนยันที่ SMA 55';
const G_B = 'แบบ B · ตั้ง Limit ที่กำแพง 720 / 1440';

export function evaluateSetup3({ bars, tf, want = 'auto', h1 = null }) {
  const name = 'Setup 3 · กำแพง SMA 720/1440';
  const out0 = { name, core: 1, dir: 0, word: 'BUY/SELL', ready: false, addOn: false, plan: null, intact: null };
  const wait = (detail, ok) => ({ ...out0, items: [{ no: '01', title: 'กราฟ', ok, detail }], status: detail });
  if (!['1m', '5m', '15m'].includes(tf)) return wait('Setup นี้ใช้กับกราฟ M1 / M5 / M15 กรุณาสลับกรอบเวลา', false);
  const n = bars.length - 1; // แท่งที่กำลังวิ่ง
  if (n + 1 < NEED) return wait(`กำลังโหลดแท่ง (ต้องมี ${NEED} มี ${n + 1})`, null);

  // เส้นกำแพงย้อนหลัง AWAY แท่ง (คำนวณแบบเลื่อนหน้าต่าง)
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
  const { a: m720, b: m1440 } = zone[AWAY];
  const { hi, lo } = zAt(i);
  const prev = bars[i];
  const b = bars[n];
  const atr = atrAt(bars, i);
  const m13 = smaAt(bars, 13, i);
  const m55 = smaAt(bars, 55, i);
  const m253 = smaAt(bars, 253, i);
  const dir = prev.close > hi ? 1 : prev.close < lo ? -1 : 0;

  const items = [
    {
      group: G_TREND,
      no: '01',
      title: 'ราคาเทียบกำแพง SMA 720 / 1440',
      ok: dir !== 0,
      detail: `720 = ${f(m720)} · 1440 = ${f(m1440)} · ${dir > 0 ? 'ราคาอยู่เหนือทั้งสองเส้น → หา BUY (ย่อแล้ว BUY)' : dir < 0 ? 'ราคาอยู่ใต้ทั้งสองเส้น → หา SELL (ยกตัวแล้ว SELL)' : 'ราคาอยู่ระหว่างกำแพง ห้ามเข้ากลางทาง'}`,
    },
  ];
  const spread = Math.max(m55, m720, m1440) - Math.min(m55, m720, m1440);
  const tangled = spread < TANGLE_ATR * atr;
  const up = m13 > m55 && m55 > m720 && m720 > m1440;
  const down = m13 < m55 && m55 < m720 && m720 < m1440;
  items.push({
    group: G_TREND,
    no: '02',
    title: 'ไม่ใช่ช่วง NO TRADE (เส้นพันกัน)',
    ok: !tangled,
    detail: tangled
      ? 'SMA 55 / 720 / 1440 พันกัน → ไม่เข้าออเดอร์'
      : `เส้นแยกตัว ${(spread / atr).toFixed(1)}×ATR${up || down ? ` · เรียงตัว${up ? 'ขึ้น' : 'ลง'}: ดู M5 ก่อนแล้วค่อยมา M1` : ''}`,
  });
  const big = h1View(h1);
  items.push({
    group: G_TREND,
    no: '03',
    title: 'ภาพใหญ่ H1 · เส้นเหลือง SMA 253 (ประกอบ)',
    ok: big && dir ? big.dir === dir : null,
    detail: big ? `H1 อยู่${big.dir > 0 ? 'เหนือ' : 'ใต้'} SMA253 (${f(big.ma)})${dir ? (big.dir === dir ? ' · ไปทางเดียวกัน' : ' · สวนทาง ระวัง') : ''}` : 'กำลังโหลดกราฟ H1',
  });
  if (!dir) return { ...out0, items, status: 'ราคาอยู่ระหว่างกำแพง 720/1440 · รอ' };

  const word = dir > 0 ? 'BUY' : 'SELL';
  const allowed = want === 'auto' || (want === 'buy') === dir > 0;
  if (!allowed) items.push({ group: G_TREND, no: '—', title: 'ทิศทางที่เลือกในตั้งค่า', ok: false, detail: `ตั้งไว้เฉพาะ ${want.toUpperCase()}` });
  const gate = allowed && !tangled;

  // ---------- แบบ A: แท่งยืนยันใกล้ SMA55 ----------
  const slope = (m55 - smaAt(bars, 55, i - 10)) * dir;
  let pulled = false;
  let wasAway = false;
  let wick = dir > 0 ? Infinity : -Infinity;
  for (let k = i - 5; k <= i; k++) {
    const x = dir > 0 ? bars[k].low : bars[k].high;
    wick = dir > 0 ? Math.min(wick, x) : Math.max(wick, x);
  }
  pulled = (wick - m55) * dir <= NEAR_ATR * atr && (prev.close - m55) * dir > 0 && (prev.close - m55) * dir <= 2 * atr;
  for (let k = i - 20; k < i - 5 && !wasAway; k++) wasAway = (bars[k].close - m55) * dir > atr;
  let cross = 0;
  let side = 0;
  let r55 = smaAt(bars, 55, i - 30) * 55;
  for (let k = i - 29; k <= i; k++) {
    r55 += bars[k].close - bars[k - 55].close;
    const s = bars[k].close > r55 / 55 ? 1 : -1;
    if (side && s !== side) cross++;
    side = s;
  }
  const chop = cross >= CHOP_CROSS;
  const candle = confirmCandle(prev, bars[i - 1], dir);
  const okA4 = slope > 0;
  const okA5 = pulled && wasAway && !chop;
  items.push({ group: G_A, no: '04', title: `SMA 55 ชี้${dir > 0 ? 'ขึ้น' : 'ลง'}`, ok: okA4, detail: `SMA55 = ${f(m55)}` });
  items.push({
    group: G_A,
    no: '05',
    title: `ราคา${dir > 0 ? 'ย่อ' : 'ดีดขึ้น'}ใกล้ SMA 55`,
    ok: okA5,
    detail: chop ? `ราคาแกว่งตัดเส้นไปมา ${cross} ครั้งใน 30 แท่ง → ไม่เข้า` : okA5 ? 'แตะใกล้เส้นแล้วยังยืนฝั่งเดิมได้' : 'รอราคากลับมาใกล้เส้น',
  });
  items.push({ group: G_A, no: '06', title: 'แท่งเทียนยืนยัน (ปิดแล้ว)', ok: !!candle, detail: candle || `รอแท่ง${dir > 0 ? 'เขียว' : 'แดง'}ปิดยืนยัน` });
  const readyA = gate && okA4 && okA5 && !!candle;

  // ---------- แบบ B: Limit ที่กำแพง ----------
  const edge = dir > 0 ? hi : lo;
  const far = dir > 0 ? lo : hi;
  const edgeName = Math.abs(edge - m720) < 1e-9 ? 'SMA720' : 'SMA1440';
  let first = true;
  for (let k = i - AWAY + 2; k <= i && first; k++) {
    const z = zAt(k - 1);
    const c = bars[k];
    const e = dir > 0 ? z.hi : z.lo;
    const crossed = dir > 0 ? bars[k - 1].close > e && c.low <= e : bars[k - 1].close < e && c.high >= e;
    if (crossed || (c.low <= z.hi && c.high >= z.lo)) first = false;
  }
  items.push({ group: G_B, no: '07', title: 'ทดสอบครั้งแรก (ไม่เล่น Retest)', ok: first, detail: first ? `ไม่ได้แตะกำแพงมา ${AWAY} แท่งแล้ว` : `เพิ่งแตะกำแพงใน ${AWAY} แท่งล่าสุด → ข้ามรอบนี้` });
  const sw = lastSwing(bars, i, dir);
  const beyond = sw !== null && (dir > 0 ? edge < sw : edge > sw);
  items.push({ group: G_B, no: '08', title: `Limit อยู่${dir > 0 ? 'ใต้ Swing Low' : 'เหนือ Swing High'}`, ok: beyond, detail: sw === null ? 'ยังไม่พบ Swing' : `Swing ${f(sw)} · Limit ${f(edge)}` });

  const price = dir > 0 ? Math.min(edge, b.open) : Math.max(edge, b.open);
  const sl1 = price - dir * 2 * atr; // ใต้เส้นที่เข้า
  const sl2 = (dir > 0 ? Math.min(far, sl1) : Math.max(far, sl1)) - dir * atr; // ใต้กำแพงอีกเส้น
  // TP "ใต้เส้น": เผื่อเข้ามา 0.1×ATR · เรียงจากใกล้ไปไกล
  let targets = [[m13, 'SMA13'], [m253, 'SMA253'], [m55, 'SMA55']]
    .map(([v, l]) => [v - dir * 0.1 * atr, l])
    .filter(([v]) => (v - price) * dir > 0.2 * atr)
    .sort((x, y) => (x[0] - y[0]) * dir);
  if (!targets.length) {
    const s = lastSwing(bars, i, -dir);
    if (s !== null && (s - price) * dir > 0.2 * atr) targets = [[s, 'Swing']];
  }
  const tps = targets.map((x) => x[0]);
  const labels = targets.map((x) => x[1]);
  const validB = gate && first && beyond && tps.length > 0;
  items.push({
    group: G_B,
    no: '09',
    title: `${word} LIMIT ที่ ${edgeName}`,
    ok: validB,
    detail: `ราคา ${f(edge)} · SL1 ${f(sl1)} (SL2 ${f(sl2)} ใต้กำแพงอีกเส้น) · ${tps.map((v, k) => `TP${k + 1} ${f(v)} (${labels[k]})`).join(' · ') || 'ยังไม่มีเป้า'} · ไม้ Limit ให้รีบเก็บกำไร`.replace('ใต้กำแพง', dir > 0 ? 'ใต้กำแพง' : 'เหนือกำแพง'),
  });
  const readyB = validB && (dir > 0 ? b.low <= edge : b.high >= edge);

  // ---------- แผนไม้ ----------
  let plan = null;
  if (readyB) {
    plan = { dir, limit: true, entry: price, sl: sl1, step: Math.abs(price - sl1), tps, slBy: `เลยเส้น ${edgeName} 2×ATR`, tpBy: labels.join(' → '), atr };
  } else if (readyA) {
    const entry = b.close;
    let sl = wick - dir * 0.5 * atr; // เลยไส้เทียนของการย่อ
    if ((entry - sl) * dir < atr) sl = entry - dir * atr;
    plan = { dir, entry, sl, step: Math.abs(entry - sl), slBy: 'เลยไส้เทียนที่ย่อ', tpBy: 'ขั้นละ 1R', atr };
  }
  const passA = [okA4, okA5, !!candle].filter(Boolean).length;
  const passB = [first, beyond].filter(Boolean).length;
  const status = plan
    ? `✅ พร้อมเข้า ${word} (${readyB ? 'แบบ B Limit' : 'แบบ A แท่งยืนยัน'})`
    : tangled
      ? '⛔ NO TRADE · เส้นพันกัน'
      : `รอจังหวะ ${word} · แบบ A ผ่าน ${passA}/3 · แบบ B ${passB}/2`;
  return { ...out0, dir, word, core: items.length, items, ready: !!plan, plan, status };
}
