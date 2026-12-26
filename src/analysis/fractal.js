// Williams Fractal (Period 2): จุดต่ำ/สูงที่ต่ำ/สูงกว่า 2 แท่งซ้ายและ 2 แท่งขวา
export const FRACTAL_N = 2;

/** dir = 1 → Fractal ขาขึ้น (ก้น) · dir = -1 → Fractal ขาลง (ยอด) */
export function isFractal(bars, k, dir) {
  if (k < FRACTAL_N || k + FRACTAL_N >= bars.length) return false;
  for (let j = k - FRACTAL_N; j <= k + FRACTAL_N; j++) {
    if (j !== k && !(dir > 0 ? bars[j].low > bars[k].low : bars[j].high < bars[k].high)) return false;
  }
  return true;
}

/** ลูกศรบนกราฟ เฉพาะที่ยืนยันด้วยแท่งปิดแล้ว (ไม่ใช้แท่งที่กำลังวิ่ง) */
export function fractalMarkers(bars) {
  const closed = bars.slice(0, -1);
  const out = [];
  for (let k = FRACTAL_N; k < closed.length - FRACTAL_N; k++) {
    if (isFractal(closed, k, 1)) out.push({ time: closed[k].time, position: 'belowBar', shape: 'arrowUp', color: '#22c55e' });
    if (isFractal(closed, k, -1)) out.push({ time: closed[k].time, position: 'aboveBar', shape: 'arrowDown', color: '#ef4444' });
  }
  return out;
}
