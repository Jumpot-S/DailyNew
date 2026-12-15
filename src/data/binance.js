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
  buyVol: +k[9], // ปริมาณที่ผู้ซื้อ "ตีราคา" (taker buy) จริงจาก Binance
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

async function fetchPage(symbol, interval, limit, endTime) {
  const m = marketOf(symbol);
  const qs = `?symbol=${symbol}&interval=${interval}&limit=${limit}${endTime ? `&endTime=${endTime}` : ''}`;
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

/** โหลดแท่งเทียนย้อนหลัง limit แท่ง (เกินหน้าละ 1000/1500 → ดึงหลายหน้าต่อกันด้วย endTime) */
export async function fetchKlines(symbol, interval, limit = 1000) {
  const m = marketOf(symbol);
  const page = m === BINANCE.futures ? 1500 : 1000;
  let all = await fetchPage(symbol, interval, Math.min(limit, page));
  // หน้าเก่ากว่านี้ดึงแบบพยายามเต็มที่ — พลาดก็ใช้เท่าที่ได้ (ไม่ให้กราฟทั้งตัวล่ม)
  while (all.length < limit) {
    try {
      const older = await fetchPage(symbol, interval, Math.min(limit - all.length, page), all[0].ts - 1);
      const firstTs = all[0].ts;
      const fresh = older.filter((b) => b.ts < firstTs); // ป้องกันแท่งซ้ำ/เรียงผิด (ต้องเก่ากว่าชุดที่มีอยู่เท่านั้น)
      if (fresh.length < 2) break;
      all = fresh.concat(all);
    } catch {
      break;
    }
  }
  return all;
}

const wsBar = (k) => ({
  time: Math.floor(k.t / 1000) + TZ_OFFSET,
  ts: k.t,
  open: +k.o,
  high: +k.h,
  low: +k.l,
  close: +k.c,
  volume: +k.v,
  buyVol: +k.V,
});

/**
 * อัปเดตแท่งเทียนแบบเรียลไทม์ คืนค่าฟังก์ชันสำหรับปิด
 * - หลัก: WebSocket (อัปเดตทุก ~1 วินาที)
 * - สำรอง: ถ้า WebSocket ไม่ส่งข้อมูลเกิน 6 วินาที (ต่อติดแต่เงียบ / มือถือพักการเชื่อมต่อ)
 *   จะดึงราคาผ่าน REST ทุก 2 วินาทีแทน จนกว่า WebSocket จะกลับมา
 * onBar({bar, closed}) · onStatus('live' | 'poll' | 'reconnecting')
 */
export function streamKlines(symbol, interval, onBar, onStatus = () => {}) {
  const m = marketOf(symbol);
  let ws = null;
  let stopped = false;
  let urlIdx = 0;
  let retryTimer = null;
  let lastMsg = 0;
  let lastWsMsg = 0;
  let polling = false;
  let lastPollCur = 0;
  let status = '';
  const setStatus = (s) => {
    if (s !== status) onStatus((status = s));
  };

  const connect = () => {
    if (stopped) return;
    const base = m.ws[urlIdx % m.ws.length];
    const opened = Date.now();
    let got = false;
    ws = new WebSocket(`${base}/${symbol.toLowerCase()}@kline_${interval}`);
    ws.onmessage = (ev) => {
      try {
        const { k } = JSON.parse(ev.data);
        if (!k) return;
        got = true;
        lastMsg = lastWsMsg = Date.now();
        setStatus('live');
        onBar({ bar: wsBar(k), closed: !!k.x });
      } catch {
        /* ignore malformed */
      }
    };
    ws.onclose = () => {
      if (stopped) return;
      if (!got) urlIdx++; // ที่อยู่นี้ไม่ส่งข้อมูล → ลองที่อยู่ถัดไป
      retryTimer = setTimeout(connect, got ? 1000 : 3000);
    };
    ws.onerror = () => ws.close();
    ws._opened = opened;
    // เชื่อมต่อไม่สำเร็จใน 5 วินาที (พอร์ต/เครือข่ายถูกบล็อกแล้วค้าง) → ปิดแล้วลองที่อยู่ถัดไป
    const sock = ws;
    setTimeout(() => {
      if (!stopped && sock === ws && sock.readyState === WebSocket.CONNECTING) sock.close();
    }, 5000);
  };

  // ตัวเฝ้าระวัง: ตรวจทุก 2 วินาที
  const watchdog = setInterval(async () => {
    if (stopped) return;
    const now = Date.now();
    // WebSocket เปิดอยู่แต่เงียบเกิน 12 วินาที → ปิดแล้วต่อใหม่
    if (ws && ws.readyState === WebSocket.OPEN && now - Math.max(lastWsMsg, ws._opened) > 12000) ws.close();
    // ไม่มีข้อมูลใหม่เกิน 6 วินาที → ดึงผ่าน REST
    if (now - lastMsg > 6000 && !polling) {
      polling = true;
      try {
        const bars = await fetchKlines(symbol, interval, 2);
        if (stopped) return;
        lastMsg = Date.now() - 5000; // ให้ดึงซ้ำทุก ~2 วินาที ถ้า WS ยังไม่กลับมา
        const cur = bars[bars.length - 1];
        // แท่งก่อนหน้าส่งเป็น "ปิดแล้ว" เฉพาะตอนที่เพิ่งขึ้นแท่งใหม่ (ไม่ต้องคำนวณ SMC ใหม่ทุก 2 วินาที)
        if (bars.length > 1 && lastPollCur && cur.time !== lastPollCur) onBar({ bar: bars[bars.length - 2], closed: true });
        lastPollCur = cur.time;
        onBar({ bar: cur, closed: false });
        if (Date.now() - lastWsMsg > 6000) setStatus('poll');
      } catch {
        setStatus('reconnecting');
      } finally {
        polling = false;
      }
    }
  }, 2000);

  connect();
  return () => {
    stopped = true;
    clearTimeout(retryTimer);
    clearInterval(watchdog);
    if (ws) {
      ws.onclose = null;
      ws.onmessage = null;
      ws.close();
    }
  };
}
