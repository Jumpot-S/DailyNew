// Moving Averages: SMA, EMA, SMMA (Smoothed / RMA), WMA
// ทุกฟังก์ชันรับ array ตัวเลข คืน array ยาวเท่ากัน (ค่าที่ยังคำนวณไม่ได้ = null)

export function sma(values, period) {
  const out = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

export function ema(values, period) {
  const out = new Array(values.length).fill(null);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let prev = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out[period - 1] = prev;
  for (let i = period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

// Smoothed MA (Wilder / RMA) — ใช้ใน RSI และเป็น "Smooth MA" บน MT4/MT5
export function smma(values, period) {
  const out = new Array(values.length).fill(null);
  if (values.length < period) return out;
  let prev = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out[period - 1] = prev;
  for (let i = period; i < values.length; i++) {
    prev = (prev * (period - 1) + values[i]) / period;
    out[i] = prev;
  }
  return out;
}

export function wma(values, period) {
  const out = new Array(values.length).fill(null);
  const denom = (period * (period + 1)) / 2;
  for (let i = period - 1; i < values.length; i++) {
    let s = 0;
    for (let j = 0; j < period; j++) s += values[i - j] * (period - j);
    out[i] = s / denom;
  }
  return out;
}

export function movingAverage(type, values, period) {
  switch (type) {
    case 'EMA':
      return ema(values, period);
    case 'SMMA':
      return smma(values, period);
    case 'WMA':
      return wma(values, period);
    default:
      return sma(values, period);
  }
}

// EMA ที่ข้าม null ช่วงต้น (ใช้กับ MACD signal line)
export function emaSparse(values, period) {
  const start = values.findIndex((v) => v !== null);
  const out = new Array(values.length).fill(null);
  if (start < 0) return out;
  const part = ema(values.slice(start), period);
  for (let i = 0; i < part.length; i++) out[start + i] = part[i];
  return out;
}

export function smaSparse(values, period) {
  const start = values.findIndex((v) => v !== null);
  const out = new Array(values.length).fill(null);
  if (start < 0) return out;
  const part = sma(values.slice(start), period);
  for (let i = 0; i < part.length; i++) out[start + i] = part[i];
  return out;
}
