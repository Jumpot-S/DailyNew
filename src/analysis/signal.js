import { findZones } from '../zones/supplyDemand.js';
// รวมสัญญาณจาก MA / MACD / RSI / Stochastic / SMC / ข่าว เป็นคะแนน -100..100

const clamp = (v, a = -1, b = 1) => Math.max(a, Math.min(b, v));
const last = (arr, back = 0) => {
  if (!arr) return null;
  const v = arr[arr.length - 1 - back];
  return v === undefined ? null : v;
};

export function buildSignal({ bars, ind, smc, settings, news, world }) {
  const close = bars[bars.length - 1].close;
  const parts = [];
  const add = (key, label, score, weight, detail) => {
    if (score === null || Number.isNaN(score)) return;
    parts.push({ key, label, score: clamp(score), weight, detail });
  };

  // ---- Moving Averages ----
  const mas = settings.ma
    .map((m, i) => ({ ...m, value: last(ind.ma[i]) }))
    .filter((m) => m.enabled && m.value !== null);
  if (mas.length) {
    const above = mas.filter((m) => close > m.value).length;
    add('ma', 'ราคาเทียบ MA', (2 * above - mas.length) / mas.length, 2, `ราคาอยู่เหนือ ${above}/${mas.length} เส้น`);
    const sorted = [...mas].sort((a, b) => a.period - b.period);
    if (sorted.length >= 2) {
      const fast = sorted[0];
      const slow = sorted[sorted.length - 1];
      add('maAlign', 'MA เรียงตัว', fast.value > slow.value ? 1 : -1, 1, `${fast.type}${fast.period} ${fast.value > slow.value ? '>' : '<'} ${slow.type}${slow.period}`);
    }
  }

  // ---- MACD ----
  if (settings.macd.enabled) {
    const m = last(ind.macd.macd);
    const s = last(ind.macd.signal);
    const h = last(ind.macd.hist);
    const hPrev = last(ind.macd.hist, 1);
    if (m !== null && s !== null) {
      let sc = (m > s ? 0.5 : -0.5) + (m > 0 ? 0.3 : -0.3);
      if (h !== null && hPrev !== null) sc += h > hPrev ? 0.2 : -0.2;
      add('macd', 'MACD', sc, 1.5, `MACD ${m > s ? 'ตัดขึ้นเหนือ' : 'อยู่ใต้'} Signal, ${m > 0 ? 'เหนือ' : 'ใต้'} 0, Histogram ${h > hPrev ? 'เพิ่มขึ้น' : 'ลดลง'}`);
    }
  }

  // ---- RSI ----
  if (settings.rsi.enabled) {
    const r = last(ind.rsi);
    if (r !== null) {
      let sc;
      let d;
      if (r >= settings.rsi.overbought) {
        sc = -0.6;
        d = `RSI ${r.toFixed(1)} Overbought — ระวังย่อตัว`;
      } else if (r <= settings.rsi.oversold) {
        sc = 0.6;
        d = `RSI ${r.toFixed(1)} Oversold — มีโอกาสเด้ง`;
      } else {
        sc = (r - 50) / 20;
        d = `RSI ${r.toFixed(1)} ${r > 50 ? 'โมเมนตัมบวก' : 'โมเมนตัมลบ'}`;
      }
      add('rsi', 'RSI', sc, 1, d);
    }
  }

  // ---- Stochastic ----
  if (settings.stoch.enabled) {
    const k = last(ind.stoch.k);
    const dd = last(ind.stoch.d);
    if (k !== null && dd !== null) {
      let sc = k > dd ? 0.4 : -0.4;
      let d = `%K ${k.toFixed(1)} ${k > dd ? '>' : '<'} %D ${dd.toFixed(1)}`;
      if (k <= settings.stoch.oversold && k > dd) {
        sc = 1;
        d += ' — ตัดขึ้นในโซน Oversold';
      } else if (k >= settings.stoch.overbought && k < dd) {
        sc = -1;
        d += ' — ตัดลงในโซน Overbought';
      }
      add('stoch', 'Stochastic', sc, 1, d);
    }
  }

  // ---- SMC ----
  if (settings.smc.enabled && smc) {
    if (smc.trend) {
      const ev = smc.lastEvent;
      add('smcTrend', 'SMC โครงสร้าง', smc.trend, 2, ev ? `${ev.type} ${ev.dir > 0 ? 'ขาขึ้น' : 'ขาลง'} ล่าสุดที่ ${ev.price.toFixed(2)}` : '');
    }
    const pd = smc.premiumDiscount;
    if (pd) {
      let sc = 0;
      if (pd.zone === 'discount') sc = smc.trend > 0 ? 1 : 0.4;
      if (pd.zone === 'premium') sc = smc.trend < 0 ? -1 : -0.4;
      add('smcPD', 'Premium/Discount', sc, 1, `ราคาอยู่โซน ${pd.zone === 'premium' ? 'Premium (แพง)' : pd.zone === 'discount' ? 'Discount (ถูก)' : 'Equilibrium'} ${(pd.position * 100).toFixed(0)}%`);
    }
    const inOB = smc.orderBlocks.find((o) => close <= o.top && close >= o.bottom);
    if (inOB) add('smcOB', 'Order Block', inOB.dir, 1, `ราคาอยู่ใน ${inOB.dir > 0 ? 'Bullish' : 'Bearish'} OB ${inOB.bottom.toFixed(2)}–${inOB.top.toFixed(2)}`);
    const inFVG = smc.fvg.find((g) => close <= g.top && close >= g.bottom);
    if (inFVG) add('smcFVG', 'FVG', inFVG.dir * 0.6, 0.5, `ราคาเข้าเติม ${inFVG.dir > 0 ? 'Bullish' : 'Bearish'} FVG`);
  }

  // ---- Alligator (เมื่อเปิดใช้) ----
  if (ind.alligator) {
    const [j, t, l] = [last(ind.alligator.jaws), last(ind.alligator.teeth), last(ind.alligator.lips)];
    if (j != null && t != null && l != null) {
      const sc = l > t && t > j ? 1 : l < t && t < j ? -1 : 0;
      add('gator', 'Alligator', sc, 1, sc > 0 ? 'Lips > Teeth > Jaws (เทรนด์ขึ้น)' : sc < 0 ? 'Lips < Teeth < Jaws (เทรนด์ลง)' : 'เส้นพันกัน (ตลาดหลับ / ไซด์เวย์)');
    }
  }

  // ---- ข่าว ----
  if (settings.news.enabled && news && news.analyzed.length) {
    add('news', 'ข่าว ForexFactory', news.bias, 2, news.bias > 0.1 ? 'ข่าวโดยรวมกดดัน USD → หนุนทอง' : news.bias < -0.1 ? 'ข่าวโดยรวมหนุน USD → กดดันทอง' : 'ข่าวโดยรวมเป็นกลาง');
  }

  // ---- ข่าวเศรษฐกิจโลกวันนี้ (สงคราม น้ำมัน ดอกเบี้ย ฯลฯ) ----
  if (world && world.total >= 3) {
    add('world', 'ข่าวเศรษฐกิจโลก', world.lean, 1, `วันนี้ ${world.total} ข่าว: หนุนทอง ${world.buy} · กดดัน ${world.sell}`);
  }

  const wSum = parts.reduce((s, p) => s + p.weight, 0);
  const score = wSum ? Math.round((parts.reduce((s, p) => s + p.score * p.weight, 0) / wSum) * 100) : 0;

  let verdict = 'NEUTRAL';
  if (score >= 40) verdict = 'STRONG_BUY';
  else if (score >= 15) verdict = 'BUY';
  else if (score <= -40) verdict = 'STRONG_SELL';
  else if (score <= -15) verdict = 'SELL';

  return { score, verdict, parts, plan: tradePlan(verdict, close, last(ind.atr), smc, bars, settings) };
}

// ---------- แผนไม้: SL / TP คำนวณได้หลายแบบ (ตั้งค่าที่ plan.*) ----------
export const SL_MODES = [
  ['atr', 'ATR ล้วน (ห่าง N × ATR)'],
  ['ob', 'ขอบ Order Block'],
  ['sd', 'ขอบโซน Supply / Demand'],
  ['fvg', 'ขอบ FVG'],
  ['swing', 'Swing High / Low ล่าสุด'],
  ['auto', 'อัตโนมัติ: โครงสร้างที่ใกล้สุดจากแหล่งที่เลือก'],
];
export const TP_MODES = [
  ['rr', 'ตามระยะ SL (× R)'],
  ['atr', 'ตาม ATR (N × ATR ต่อขั้น)'],
  ['zone', 'TP1 ที่แนวตรงข้ามถัดไป (โซน/OB/FVG/Swing)'],
];
const SRC_LABEL = { ob: 'Order Block', sd: 'โซน S/D', fvg: 'FVG', swing: 'Swing' };

// ระดับโครงสร้างฝั่ง "รับ" (ใช้วาง SL) และฝั่ง "ต้าน" (ใช้วางเป้า) ของแต่ละแหล่ง
function levels(src, dir, close, smc, zones) {
  const out = [];
  if (src === 'ob') (smc?.orderBlocks || []).forEach((o) => out.push({ dir: o.dir, top: o.top, bottom: o.bottom }));
  if (src === 'fvg') (smc?.fvg || []).forEach((g) => out.push({ dir: g.dir, top: g.top, bottom: g.bottom }));
  if (src === 'sd') (zones || []).forEach((z) => out.push({ dir: z.type === 'demand' ? 1 : -1, top: z.top, bottom: z.bottom }));
  const protect = []; // ระดับที่ใช้เป็น SL: ฝั่งเดียวกับไม้
  const target = []; // ระดับที่ใช้เป็นเป้า: ฝั่งตรงข้าม
  out.forEach((x) => {
    if (x.dir === dir) {
      const lv = dir > 0 ? x.bottom : x.top;
      if (dir > 0 ? lv < close : lv > close) protect.push(lv);
    } else {
      const lv = dir > 0 ? x.bottom : x.top;
      if (dir > 0 ? lv > close : lv < close) target.push(lv);
    }
  });
  if (src === 'swing' && smc?.swings) {
    const lows = smc.swings.lows || [];
    const highs = smc.swings.highs || [];
    const mine = (dir > 0 ? lows : highs).filter((w) => (dir > 0 ? w.price < close : w.price > close)).slice(-3);
    mine.forEach((w) => protect.push(w.price));
    const opp = (dir > 0 ? highs : lows).filter((w) => (dir > 0 ? w.price > close : w.price < close)).slice(-3);
    opp.forEach((w) => target.push(w.price));
  }
  return { protect, target };
}

export function tradePlan(verdict, close, atrVal, smc, bars, settings) {
  if (!atrVal || verdict === 'NEUTRAL') return null;
  const o = { slMode: 'auto', slAtr: 1.5, slBuf: 0.2, slMin: 0.5, slMax: 3, srcOB: true, srcSD: true, srcFVG: false, srcSwing: false, tpMode: 'rr', tpStep: 1, tpAtr: 1.5, ...(settings?.plan || {}) };
  const dir = verdict.includes('BUY') ? 1 : -1;
  const nearest = (arr) => arr.slice().sort((a, b) => Math.abs(close - a) - Math.abs(close - b));
  let zones = [];
  try {
    const zs = settings?.zones || {};
    zones = findZones(bars, { strength: zs.strength || 1.6, lookback: zs.lookback || 600, maxZones: 10, showTested: true, showBroken: false });
  } catch {
    zones = [];
  }
  const srcOn = o.slMode === 'auto' ? ['ob', 'sd', 'fvg', 'swing'].filter((k) => o['src' + ({ ob: 'OB', sd: 'SD', fvg: 'FVG', swing: 'Swing' })[k]]) : o.slMode === 'atr' ? [] : [o.slMode];
  // ---- SL ----
  let sl = close - dir * o.slAtr * atrVal;
  let slBy = `${o.slAtr}×ATR`;
  const cand = [];
  srcOn.forEach((k) => levels(k, dir, close, smc, zones).protect.forEach((lv) => {
    const sLv = lv - dir * o.slBuf * atrVal;
    const d = Math.abs(close - sLv) / atrVal;
    if (d >= o.slMin && d <= o.slMax) cand.push({ sLv, k, d });
  }));
  cand.sort((a, b) => a.d - b.d);
  if (cand[0]) {
    sl = cand[0].sLv;
    slBy = `${SRC_LABEL[cand[0].k]} (${cand[0].d.toFixed(1)}×ATR)`;
  }
  const risk = Math.abs(close - sl);
  // ---- TP (ระยะห่างต่อขั้น) ----
  let step = risk * (Number(o.tpStep) || 1);
  let tpBy = `${Number(o.tpStep) || 1}R`;
  if (o.tpMode === 'atr') {
    step = (Number(o.tpAtr) || 1.5) * atrVal;
    tpBy = `${o.tpAtr}×ATR`;
  } else if (o.tpMode === 'zone') {
    const tg = [];
    ['ob', 'sd', 'fvg', 'swing'].forEach((k) => levels(k, dir, close, smc, zones).target.forEach((lv) => tg.push({ k, d: Math.abs(lv - close) })));
    const ok = tg.filter((x) => x.d >= 0.8 * risk).sort((a, b) => a.d - b.d)[0];
    if (ok) {
      step = ok.d;
      tpBy = `แนว ${SRC_LABEL[ok.k]}`;
    } else tpBy = `${Number(o.tpStep) || 1}R (ไม่พบแนวตรงข้าม)`;
  }
  return { dir, entry: close, sl, step, slBy, tpBy, tp1: close + dir * step, tp2: close + dir * step * 2, atr: atrVal };
}

export const VERDICT_TEXT = {
  STRONG_BUY: { th: 'BUY แรง', cls: 'buy' },
  BUY: { th: 'BUY', cls: 'buy' },
  NEUTRAL: { th: 'รอ / เป็นกลาง', cls: 'neutral' },
  SELL: { th: 'SELL', cls: 'sell' },
  STRONG_SELL: { th: 'SELL แรง', cls: 'sell' },
};
