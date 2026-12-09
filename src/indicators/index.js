// รวมการคำนวณ indicator ทั้งหมดตามค่าตั้งค่า
import { movingAverage } from './movingAverages.js';
import { macd, rsi, stochastic, atr } from './oscillators.js';

// ราคาที่ใช้คำนวณ (Apply to)
const PRICE = {
  close: (b) => b.close,
  open: (b) => b.open,
  high: (b) => b.high,
  low: (b) => b.low,
  hl2: (b) => (b.high + b.low) / 2,
  hlc3: (b) => (b.high + b.low + b.close) / 3,
  hlcc4: (b) => (b.high + b.low + 2 * b.close) / 4,
};

const shiftFwd = (arr, n) => {
  const out = new Array(arr.length).fill(null);
  for (let i = 0; i + n < arr.length; i++) out[i + n] = arr[i];
  return out;
};

/** VWAP รายวัน: สะสม (HLC/3 × volume) / volume รีเซ็ตเมื่อขึ้นวัน UTC ใหม่ */
export function vwap(bars) {
  const out = new Array(bars.length).fill(null);
  let day = -1;
  let pv = 0;
  let vv = 0;
  bars.forEach((b, i) => {
    const d = Math.floor(b.time / 86400);
    if (d !== day) {
      day = d;
      pv = 0;
      vv = 0;
    }
    const v = b.volume || 0;
    pv += ((b.high + b.low + b.close) / 3) * v;
    vv += v;
    out[i] = vv > 0 ? pv / vv : null;
  });
  return out;
}

export function alligator(bars, a) {
  const v = priceSeries(bars, a.source || 'hl2');
  const line = (l) => shiftFwd(movingAverage(a.type || 'SMMA', v, Math.max(1, l.period | 0)), Math.max(0, l.shift | 0));
  return { jaws: line(a.jaws), teeth: line(a.teeth), lips: line(a.lips) };
}

export const priceSeries = (bars, source = 'close') => bars.map(PRICE[source] || PRICE.close);

export function computeIndicators(bars, settings) {
  const closes = bars.map((b) => b.close);
  const cache = { close: closes };
  const src = (k) => (cache[k] ??= priceSeries(bars, k));
  return {
    ma: settings.ma.map((m) => (m.enabled ? movingAverage(m.type, src(m.source || 'close'), Math.max(1, m.period | 0)) : null)),
    vwap: settings.vwap?.enabled ? vwap(bars) : null,
    alligator: settings.alligator?.enabled ? alligator(bars, settings.alligator) : null,
    macd: macd(closes, settings.macd.fast, settings.macd.slow, settings.macd.signal),
    rsi: rsi(closes, settings.rsi.period),
    stoch: stochastic(bars, settings.stoch.k, settings.stoch.kSmooth, settings.stoch.d),
    atr: atr(bars, 14),
  };
}

export * from './movingAverages.js';
export * from './oscillators.js';
