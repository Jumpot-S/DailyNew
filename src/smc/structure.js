// Market Structure: BOS (Break of Structure) / CHoCH (Change of Character)
// พร้อมสร้าง Order Block จากแท่งที่เป็นต้นแรงของการเบรก

export function analyzeStructure(bars, swings) {
  const events = [];
  const orderBlocks = [];
  let trend = 0; // 1 = ขาขึ้น, -1 = ขาลง
  let hPtr = 0;
  let lPtr = 0;
  let lastHigh = null;
  let lastLow = null;

  for (let i = 0; i < bars.length; i++) {
    // รับ swing ที่ถูกยืนยันแล้ว ณ แท่งนี้
    while (hPtr < swings.highs.length && swings.highs[hPtr].confirmedAt <= i) {
      lastHigh = { ...swings.highs[hPtr], broken: false };
      hPtr++;
    }
    while (lPtr < swings.lows.length && swings.lows[lPtr].confirmedAt <= i) {
      lastLow = { ...swings.lows[lPtr], broken: false };
      lPtr++;
    }

    const c = bars[i].close;

    if (lastHigh && !lastHigh.broken && c > lastHigh.price) {
      events.push({ type: trend === -1 ? 'CHoCH' : 'BOS', dir: 1, from: lastHigh.index, to: i, price: lastHigh.price });
      lastHigh.broken = true;
      trend = 1;
      // Bullish OB = แท่งที่ low ต่ำสุดช่วงก่อนเบรก
      let idx = lastHigh.index;
      for (let j = lastHigh.index; j < i; j++) if (bars[j].low < bars[idx].low) idx = j;
      orderBlocks.push({ dir: 1, from: idx, created: i, top: bars[idx].high, bottom: bars[idx].low, mitigated: null });
    }

    if (lastLow && !lastLow.broken && c < lastLow.price) {
      events.push({ type: trend === 1 ? 'CHoCH' : 'BOS', dir: -1, from: lastLow.index, to: i, price: lastLow.price });
      lastLow.broken = true;
      trend = -1;
      let idx = lastLow.index;
      for (let j = lastLow.index; j < i; j++) if (bars[j].high > bars[idx].high) idx = j;
      orderBlocks.push({ dir: -1, from: idx, created: i, top: bars[idx].high, bottom: bars[idx].low, mitigated: null });
    }

    // OB ถูกทำลายเมื่อราคาปิดทะลุอีกฝั่ง
    for (const ob of orderBlocks) {
      if (ob.mitigated !== null || i <= ob.created) continue;
      if (ob.dir === 1 && c < ob.bottom) ob.mitigated = i;
      if (ob.dir === -1 && c > ob.top) ob.mitigated = i;
    }
  }

  return { events, orderBlocks, trend };
}
