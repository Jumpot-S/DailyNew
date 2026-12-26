// Setup 3 — "เส้นพระเจ้า" SMA 1440 (ขาว) / 720 (ม่วง) / 253 (เหลือง) ตามวิธีที่ผู้ใช้สรุป
//  1) เช็กเทรนด์ด้วย SMA253 บน H1: ราคาเหนือเส้น = ย่อ Buy · ต่ำกว่า = ยกตัว Sell
//     ตามเทรนด์ = TP ไกล (ขั้นบันได) · สวนเทรนด์ = เก็บสั้น (TP เดียว 1R)
//  2) ไล่ 1h → 30m → 15m → 5m → 1m หา TF ที่ราคาใกล้เส้น 720/1440 ที่สุด แล้ววางออเดอร์รอที่เส้น
//     จังหวะคม: 13 / 36 / 55 ตัดเรียงกันแล้ว ราคาย่อลงมาแตะเส้น
//  3) SL พ้น High / Low ของ TF ที่เข้า
//  + คงกติกา NO TRADE จากสมุดโน้ต: 55 / 720 / 1440 พันกันไม่เข้า
// ตัวเลขระยะต่าง ๆ (×ATR, จำนวนแท่ง) เป็นค่าที่แอปตั้งเอง
export const SETUP3_REV = 3;
export const SCAN_TFS = ['1h', '30m', '15m', '5m', '1m'];
export const SETUP3_WANT = Object.fromEntries(SCAN_TFS.map((t) => [t, 1500]));
const NEED = 1442;
const SWING = 5;
const QUIET = 10; // ก่อนแตะรอบนี้ต้องไม่แตะเส้นมากี่แท่ง (กันเปิดไม้ซ้ำขณะราคาเกาะเส้น)
const TANGLE_ATR = 3;
const TF_NAME = { '1h': '1H', '30m': '30m', '15m': '15m', '5m': '5m', '1m': '1m' };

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
/** Swing ล่าสุดที่อยู่เลยระดับ limit (Buy: Low ต่ำกว่า · Sell: High สูงกว่า) ภายใน 200 แท่ง */
function swingBeyond(bars, i, dir, limit) {
  for (let k = i - SWING; k >= Math.max(SWING, i - 200); k--) {
    const v = dir > 0 ? bars[k].low : bars[k].high;
    if ((limit - v) * dir <= 0) continue;
    let ok = true;
    for (let j = k - SWING; j <= k + SWING && ok; j++) if (j !== k) ok = dir > 0 ? bars[j].low > v : bars[j].high < v;
    if (ok) return v;
  }
  return null;
}

/** ระยะจากราคาถึงเส้น 720/1440 ที่ใกล้สุดของ TF หนึ่ง (ดอลลาร์) */
function distance(bars, price) {
  if (!bars || bars.length < NEED) return null;
  const i = bars.length - 2;
  const lines = [
    { name: '720', v: smaAt(bars, 720, i) },
    { name: '1440', v: smaAt(bars, 1440, i) },
  ].sort((a, b) => Math.abs(price - a.v) - Math.abs(price - b.v));
  return { line: lines[0].name, v: lines[0].v, gap: Math.abs(price - lines[0].v) };
}

/** 13 > 36 > 55 (Sell กลับด้าน) และเพิ่งตัดเรียงกันภายใน 60 แท่ง */
function crossed133655(bars, i, dir) {
  const stacked = (k) => (smaAt(bars, 13, k) - smaAt(bars, 36, k)) * dir > 0 && (smaAt(bars, 36, k) - smaAt(bars, 55, k)) * dir > 0;
  // ย่อ/ยกตัวเข้าหาเส้นอาจทำให้ 13 หลุดเรียงชั่วคราว จึงดูว่า 36/55 ยังอยู่ฝั่งเดิม และเคยเรียงครบในช่วงที่ดู
  if ((smaAt(bars, 36, i) - smaAt(bars, 55, i)) * dir <= 0) return false;
  let was = false;
  let before = false;
  for (let k = i; k >= i - 60; k -= 2) {
    if (stacked(k)) was = true;
    else if (was) before = true;
  }
  return was && before;
}

export function evaluateSetup3({ bars, tf, want = 'auto', tfs = {} }) {
  const name = 'Setup 3 · เส้นพระเจ้า 1440/720/253';
  const out0 = { name, core: 0, dir: 0, word: 'BUY/SELL', ready: false, addOn: false, plan: null, intact: null };
  const n = bars.length - 1; // แท่งที่กำลังวิ่ง
  const price = bars[n].close;

  // ---------- 1) เทรนด์ H1 เทียบ SMA253 ----------
  const h1 = tf === '1h' ? bars : tfs['1h'];
  let trend = 0;
  let m253 = null;
  if (h1 && h1.length >= 255) {
    m253 = smaAt(h1, 253, h1.length - 2);
    trend = price > m253 ? 1 : -1;
  }
  const items = [
    {
      group: '1 · เช็กเทรนด์',
      no: '01',
      title: 'ราคาเทียบเส้นเหลือง SMA 253 (H1)',
      ok: trend ? true : null,
      detail: trend ? `SMA253 = ${f(m253)} · ${trend > 0 ? 'ราคาเหนือเส้น = ขาขึ้น เน้นย่อ BUY' : 'ราคาต่ำกว่าเส้น = ขาลง เน้นยกตัว SELL'}` : 'กำลังโหลดกราฟ H1',
    },
  ];

  // ---------- 2) ไล่หา TF ที่ใกล้เส้นที่สุด ----------
  const rows = SCAN_TFS.map((t) => ({ tf: t, d: distance(t === tf ? bars : tfs[t], price) }));
  const ranked = rows.filter((r) => r.d).sort((a, b) => a.d.gap - b.d.gap);
  const best = ranked[0]?.tf;
  items.push({
    group: '2 · หา TF ที่ใกล้เส้นที่สุด',
    no: '02',
    title: best ? `โฟกัสกราฟ ${TF_NAME[best]}${best === tf ? ' (กำลังดูอยู่)' : ' · แตะปุ่มเพื่อสลับ'}` : 'กำลังโหลดกราฟทุกกรอบเวลา',
    ok: best ? (best === tf ? true : null) : null,
    detail: best ? 'ตัวเลขคือระยะห่างจากเส้น 720/1440 ที่ใกล้สุด (ดอลลาร์)' : '',
    tfs: rows.map((r) => ({ tf: r.tf, label: TF_NAME[r.tf], txt: r.d ? `${f(r.d.gap)} (เส้น ${r.d.line})` : '…', best: r.tf === best, cur: r.tf === tf })),
  });

  const G3 = '3 · วางออเดอร์รอ + SL';
  const stop = (detail, status) => {
    items.push({ group: G3, no: '03', title: 'ออเดอร์รอ', ok: false, detail });
    return { ...out0, items, status };
  };
  if (!SCAN_TFS.includes(tf)) return stop('Setup นี้ใช้กับกราฟ 1m ถึง 1H กรุณาสลับกรอบเวลา', 'สลับไปกราฟ 1m – 1H');
  if (n + 1 < NEED) return stop(`กำลังโหลดแท่ง (ต้องมี ${NEED} มี ${n + 1})`, 'กำลังโหลดข้อมูล');

  // ---------- 3) ออเดอร์รอที่เส้นของกราฟที่ดูอยู่ ----------
  const i = n - 1; // แท่งปิดล่าสุด
  const prev = bars[i];
  const b = bars[n];
  const atr = atrAt(bars, i);
  const m55 = smaAt(bars, 55, i);
  const m720 = smaAt(bars, 720, i);
  const m1440 = smaAt(bars, 1440, i);
  const lines = [
    { name: 'SMA720 (ม่วง)', v: m720 },
    { name: 'SMA1440 (ขาว)', v: m1440 },
  ];
  // BUY = เส้นที่ใกล้สุดใต้ราคา · SELL = เส้นที่ใกล้สุดเหนือราคา
  const below = lines.filter((l) => prev.close > l.v).sort((a, c) => c.v - a.v)[0];
  const above = lines.filter((l) => prev.close < l.v).sort((a, c) => a.v - c.v)[0];
  const cands = [below && { dir: 1, ...below }, above && { dir: -1, ...above }].filter(Boolean).filter((c) => want === 'auto' || (want === 'buy') === c.dir > 0);
  if (!cands.length) return stop(`ตั้งไว้เฉพาะ ${want.toUpperCase()} แต่ตอนนี้ไม่มีเส้นให้รอฝั่งนั้น`, `รอราคา (เลือกเฉพาะ ${want.toUpperCase()})`);
  // ราคาเพิ่งวิ่งมาแตะเส้นในแท่งนี้ก่อน แล้วจึงเลือกฝั่งตามเทรนด์
  const touch = (c) => (c.dir > 0 ? b.low <= c.v : b.high >= c.v);
  const c = cands.find(touch) || cands.find((x) => x.dir === trend) || cands[0];
  const { dir, v: edge } = c;
  const word = dir > 0 ? 'BUY' : 'SELL';
  const follow = trend === dir;
  const kind = !trend ? '' : follow ? 'ตามเทรนด์' : 'สวนเทรนด์';

  const entry = dir > 0 ? Math.min(edge, b.open) : Math.max(edge, b.open);
  const sw = swingBeyond(bars, i, dir, entry - dir * 0.5 * atr);
  let sl = sw === null ? null : sw - dir * 0.3 * atr;
  const bySwing = sl !== null && Math.abs(entry - sl) <= 6 * atr;
  if (!bySwing) sl = entry - dir * 2 * atr;
  const risk = Math.abs(entry - sl);

  const spread = Math.max(m55, m720, m1440) - Math.min(m55, m720, m1440);
  const tangled = spread < TANGLE_ATR * atr;
  let quiet = true;
  for (let k = i - QUIET + 1; k <= i && quiet; k++) if (bars[k].low <= edge && bars[k].high >= edge) quiet = false;
  const sharp = crossed133655(bars, i, dir);

  items.push({
    group: G3,
    no: '03',
    title: `${word} LIMIT ที่ ${c.name}${kind ? ` · ${kind}` : ''}`,
    ok: !tangled && !!trend,
    detail: `ราคา ${f(edge)} (ห่างราคาปัจจุบัน ${f(Math.abs(price - edge))})${quiet ? '' : ` · ราคาเพิ่งแตะเส้นใน ${QUIET} แท่ง รอออกห่างก่อน`}`,
  });
  items.push({
    group: G3,
    no: '04',
    title: `SL พ้น ${dir > 0 ? 'Low' : 'High'} ของ ${TF_NAME[tf]}`,
    ok: true,
    detail: `SL ${f(sl)} (${bySwing ? `เลย Swing ${f(sw)}` : 'ไม่มี Swing ในระยะ ใช้ 2×ATR'}) · เสี่ยง ${f(risk)} · ${follow ? `TP ลุ้นไกล ขั้นละ 1R เริ่ม ${f(entry + dir * risk)}` : `เก็บสั้น TP ${f(entry + dir * risk)} (1R)`}`,
  });
  items.push({ group: G3, no: '05', title: 'จังหวะคม: 13 / 36 / 55 ตัดเรียงแล้วย่อมาหาเส้น', ok: sharp ? true : null, detail: sharp ? 'ตรงเงื่อนไข' : 'ยังไม่เกิด (ไม่บังคับ)' });
  if (tangled) items.push({ group: G3, no: '⚠', title: 'NO TRADE: เส้น 55 / 720 / 1440 พันกัน', ok: false, detail: 'รอเส้นแยกตัวก่อน' });

  const touched = touch(c) && (dir > 0 ? prev.close > edge : prev.close < edge);
  const ready = !!trend && !tangled && quiet && touched;
  const plan = ready
    ? { dir, limit: true, entry, sl, step: risk, tps: follow ? null : [entry + dir * risk], slBy: bySwing ? 'พ้น Swing' : '2×ATR', tpBy: follow ? 'ตามเทรนด์ ขั้นละ 1R' : 'สวนเทรนด์ เก็บสั้น 1R', atr }
    : null;
  const status = plan ? `✅ ถึงเส้นแล้ว เข้า ${word} (${kind})` : tangled ? '⛔ NO TRADE · เส้นพันกัน' : `รอ ${word} LIMIT ที่ ${f(edge)}${kind ? ` · ${kind}` : ''}`;
  return { ...out0, dir, word, items, ready, plan, status };
}
