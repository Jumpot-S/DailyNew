// หาจุด Swing High / Swing Low แบบ pivot (ต้องรอ length แท่งทางขวาเพื่อยืนยัน)

export function findSwings(bars, length = 5) {
  const highs = [];
  const lows = [];
  for (let i = length; i < bars.length - length; i++) {
    let isHigh = true;
    let isLow = true;
    for (let j = i - length; j <= i + length; j++) {
      if (j === i) continue;
      // ด้านซ้ายใช้ >= ด้านขวาใช้ > เพื่อไม่ให้ยอดเท่ากันนับซ้ำ
      if (j < i ? bars[j].high >= bars[i].high : bars[j].high > bars[i].high) isHigh = false;
      if (j < i ? bars[j].low <= bars[i].low : bars[j].low < bars[i].low) isLow = false;
      if (!isHigh && !isLow) break;
    }
    if (isHigh) highs.push({ index: i, price: bars[i].high, confirmedAt: i + length });
    if (isLow) lows.push({ index: i, price: bars[i].low, confirmedAt: i + length });
  }
  return { highs, lows };
}
