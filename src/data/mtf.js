// ดึงแท่งเทียนหลายกรอบเวลา (ใช้กับ Setup ที่ต้องดูโครงสร้างจาก H1/H4/D1 และยืนยันจาก M1)
import { fetchKlines } from './binance.js';

const cache = new Map(); // `${symbol}|${tf}` → { t, bars }
const TTL = { '1m': 12e3, '5m': 25e3, '15m': 30e3, '30m': 45e3, '1h': 90e3, '4h': 180e3, '1d': 600e3 };

async function one(symbol, tf, limit) {
  const key = `${symbol}|${tf}`;
  const c = cache.get(key);
  if (c && c.limit >= limit && Date.now() - c.t < (TTL[tf] || 30e3)) return c.bars;
  const bars = await fetchKlines(symbol, tf, limit);
  cache.set(key, { t: Date.now(), bars, limit });
  return bars;
}

/** want = { '1h': 500, '4h': 400, ... } → { '1h': bars|null, ... } (พลาดตัวไหนก็ได้ null ไม่ทำให้ตัวอื่นล้ม) */
export async function getMTF(symbol, want) {
  const out = {};
  await Promise.all(
    Object.entries(want).map(async ([tf, limit]) => {
      try {
        out[tf] = await one(symbol, tf, limit);
      } catch {
        out[tf] = cache.get(`${symbol}|${tf}`)?.bars || null;
      }
    }),
  );
  return out;
}
