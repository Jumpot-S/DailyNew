// Fair Value Gap (Imbalance) — ช่องว่างราคา 3 แท่ง

export function findFVG(bars, atrValues, minAtrRatio = 0.15) {
  const gaps = [];
  for (let i = 2; i < bars.length; i++) {
    const a = atrValues[i] ?? 0;
    const minSize = a * minAtrRatio;
    if (bars[i].low > bars[i - 2].high && bars[i].low - bars[i - 2].high >= minSize) {
      gaps.push({ dir: 1, from: i - 1, top: bars[i].low, bottom: bars[i - 2].high, filled: null });
    } else if (bars[i].high < bars[i - 2].low && bars[i - 2].low - bars[i].high >= minSize) {
      gaps.push({ dir: -1, from: i - 1, top: bars[i - 2].low, bottom: bars[i].high, filled: null });
    }
  }
  // ตรวจการเติมช่องว่าง (ลดขนาดเมื่อถูกเติมบางส่วน)
  for (const g of gaps) {
    for (let j = g.from + 2; j < bars.length; j++) {
      if (g.dir === 1) {
        if (bars[j].low <= g.bottom) {
          g.filled = j;
          break;
        }
        g.top = Math.min(g.top, bars[j].low);
      } else {
        if (bars[j].high >= g.top) {
          g.filled = j;
          break;
        }
        g.bottom = Math.max(g.bottom, bars[j].high);
      }
    }
  }
  return gaps;
}
