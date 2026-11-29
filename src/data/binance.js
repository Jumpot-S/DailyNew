// ดึงแท่งเทียนจาก Binance REST + อัปเดตแบบเรียลไทม์ผ่าน WebSocket
import { BINANCE, SYMBOLS } from '../core/config.js';

// Lightweight Charts แสดงเวลาเป็น UTC จึงเลื่อนเวลาเป็นเวลาท้องถิ่นของเครื่อง
export const TZ_OFFSET = -new Date().getTimezoneOffset() * 60;

const toBar = (k) => ({
  time: Math.floor(k[0] / 1000) + TZ_OFFSET,
  ts: k[0],
  open: +k[1],
  high: +k[2],
  low: +k[3],
  close: +k[4],
  volume: +k[5],
});

function marketOf(symbol) {
  return BINANCE[SYMBOLS.find((s) => s.id === symbol)?.market || 'spot'];
}

async function fetchWithTimeout(url, ms = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

export async function fetchKlines(symbol, interval, limit = 1000) {
  const m = marketOf(symbol);
  const qs = `?symbol=${symbol}&interval=${interval}&limit=${Math.min(limit, m === BINANCE.futures ? 1500 : 1000)}`;
  let lastErr;
  for (const base of m.rest) {
    try {
      const data = await fetchWithTimeout(base + m.klinesPath + qs);
      if (!Array.isArray(data) || !data.length) throw new Error('ไม่มีข้อมูล');
      return data.map(toBar);
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error(`โหลดราคา ${symbol} ไม่สำเร็จ (${lastErr?.message || 'network'})`);
}

/**
 * เปิด stream แท่งเทียน คืนค่าฟังก์ชันสำหรับปิด
 * onBar({bar, closed})
 */
export function streamKlines(symbol, interval, onBar, onStatus = () => {}) {
  const m = marketOf(symbol);
  let ws = null;
  let stopped = false;
  let attempt = 0;
  let retryTimer = null;

  const connect = () => {
    if (stopped) return;
    const base = m.ws[attempt % m.ws.length];
    ws = new WebSocket(`${base}/${symbol.toLowerCase()}@kline_${interval}`);
    ws.onopen = () => {
      attempt = 0;
      onStatus('live');
    };
    ws.onmessage = (ev) => {
      try {
        const { k } = JSON.parse(ev.data);
        if (!k) return;
        onBar({
          bar: {
            time: Math.floor(k.t / 1000) + TZ_OFFSET,
            ts: k.t,
            open: +k.o,
            high: +k.h,
            low: +k.l,
            close: +k.c,
            volume: +k.v,
          },
          closed: !!k.x,
        });
      } catch {
        /* ignore malformed */
      }
    };
    ws.onclose = () => {
      if (stopped) return;
      onStatus('reconnecting');
      attempt++;
      retryTimer = setTimeout(connect, Math.min(30000, 1000 * 2 ** Math.min(attempt, 5)));
    };
    ws.onerror = () => ws.close();
  };

  connect();
  return () => {
    stopped = true;
    clearTimeout(retryTimer);
    if (ws) {
      ws.onclose = null;
      ws.close();
    }
  };
}
