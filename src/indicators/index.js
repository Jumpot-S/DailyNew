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
    alligator: settings.alligator?.enabled ? alligator(bars, settings.alligator) : null,
    macd: macd(closes, settings.macd.fast, settings.macd.slow, settings.macd.signal),
    rsi: rsi(closes, settings.rsi.period),
    stoch: stochastic(bars, settings.stoch.k, settings.stoch.kSmooth, settings.stoch.d),
    atr: atr(bars, 14),
  };
}

export * from './movingAverages.js';
export * from './oscillators.js';
