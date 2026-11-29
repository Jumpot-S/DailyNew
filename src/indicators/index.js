// รวมการคำนวณ indicator ทั้งหมดตามค่าตั้งค่า
import { movingAverage } from './movingAverages.js';
import { macd, rsi, stochastic, atr } from './oscillators.js';

export function computeIndicators(bars, settings) {
  const closes = bars.map((b) => b.close);
  return {
    ma: settings.ma.map((m) => (m.enabled ? movingAverage(m.type, closes, Math.max(1, m.period | 0)) : null)),
    macd: macd(closes, settings.macd.fast, settings.macd.slow, settings.macd.signal),
    rsi: rsi(closes, settings.rsi.period),
    stoch: stochastic(bars, settings.stoch.k, settings.stoch.kSmooth, settings.stoch.d),
    atr: atr(bars, 14),
  };
}

export * from './movingAverages.js';
export * from './oscillators.js';
