// Liquidity: Equal Highs / Equal Lows (EQH / EQL) และ Premium / Discount zone

export function findLiquidity(bars, swings, atrValues, tolerance = 0.1) {
  const pools = [];
  const scan = (list, dir) => {
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1];
      const b = list[i];
      const tol = (atrValues[b.index] ?? 0) * tolerance;
      if (tol && Math.abs(a.price - b.price) <= tol) {
        const price = dir === 1 ? Math.max(a.price, b.price) : Math.min(a.price, b.price);
        let swept = null;
        for (let j = b.index + 1; j < bars.length; j++) {
          if ((dir === 1 && bars[j].high > price) || (dir === -1 && bars[j].low < price)) {
            swept = j;
            break;
          }
        }
        pools.push({ dir, from: a.index, to: b.index, price, swept, label: dir === 1 ? 'EQH' : 'EQL' });
      }
    }
  };
  scan(swings.highs, 1);
  scan(swings.lows, -1);
  return pools;
}

export function premiumDiscount(bars, lookback = 150) {
  if (!bars.length) return null;
  const start = Math.max(0, bars.length - lookback);
  let top = -Infinity;
  let bottom = Infinity;
  let topIdx = start;
  let botIdx = start;
  for (let i = start; i < bars.length; i++) {
    if (bars[i].high > top) {
      top = bars[i].high;
      topIdx = i;
    }
    if (bars[i].low < bottom) {
      bottom = bars[i].low;
      botIdx = i;
    }
  }
  const eq = (top + bottom) / 2;
  const price = bars[bars.length - 1].close;
  const pos = top === bottom ? 0.5 : (price - bottom) / (top - bottom);
  return { from: Math.min(topIdx, botIdx), top, bottom, eq, position: pos, zone: pos > 0.55 ? 'premium' : pos < 0.45 ? 'discount' : 'equilibrium' };
}
