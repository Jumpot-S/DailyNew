// ค่าตั้งต้นทั้งหมดของแอป (ผู้ใช้แก้ได้ในหน้าตั้งค่า แล้วบันทึกลง localStorage)

export const APP_VERSION = '1.1.0';
export const SETTINGS_SCHEMA = 2;

// แหล่งราคา: Binance (ฟรี ไม่ต้องใช้ key รองรับ CORS)
// XAUUSDT = สัญญา Perpetual ทองคำของ Binance Futures อ้างอิงราคา spot XAU/USD (ใกล้ TradingView ที่สุด)
// PAXG / XAUT = โทเคนทองคำ ซื้อขายในตลาดคริปโต มักมีส่วนต่าง (premium) จาก spot หลายดอลลาร์
export const SYMBOLS = [
  { id: 'XAUUSDT', label: 'XAU/USD (ทองคำ)', market: 'futures', group: 'ทองคำ' },
  { id: 'PAXGUSDT', label: 'PAXG (โทเคนทอง)', market: 'spot', group: 'ทองคำ' },
  { id: 'XAUTUSDT', label: 'XAUT (โทเคนทอง)', market: 'spot', group: 'ทองคำ' },
  { id: 'XAGUSDT', label: 'XAG/USD (Silver Perp)', market: 'futures', group: 'โลหะ' },
  { id: 'BTCUSDT', label: 'BTC/USDT (Perp)', market: 'futures', group: 'อื่นๆ' },
  { id: 'ETHUSDT', label: 'ETH/USDT (Perp)', market: 'futures', group: 'อื่นๆ' },
  { id: 'BNBUSDT', label: 'BNB/USDT (Perp)', market: 'futures', group: 'อื่นๆ' },
];

export const TIMEFRAMES = [
  { id: '1m', label: '1m' },
  { id: '3m', label: '3m' },
  { id: '5m', label: '5m' },
  { id: '15m', label: '15m' },
  { id: '30m', label: '30m' },
  { id: '1h', label: '1H' },
  { id: '4h', label: '4H' },
  { id: '1d', label: '1D' },
  { id: '1w', label: '1W' },
];

// วิธีคำนวณ MA (ตรงกับ MT4/MT5)
export const MA_TYPES = [
  { id: 'SMA', label: 'Simple', short: 'SMA' },
  { id: 'EMA', label: 'Exponential', short: 'EMA' },
  { id: 'SMMA', label: 'Smoothed', short: 'SMMA' },
  { id: 'WMA', label: 'Linear Weighted', short: 'LWMA' },
];

// ราคาที่ใช้คำนวณ (ใช้กับ / Apply to แบบ MT4/MT5)
export const PRICE_SOURCES = [
  { id: 'close', label: 'Close', short: 'C' },
  { id: 'open', label: 'Open', short: 'O' },
  { id: 'high', label: 'High', short: 'H' },
  { id: 'low', label: 'Low', short: 'L' },
  { id: 'hl2', label: 'Median Price (HL/2)', short: 'HL/2' },
  { id: 'hlc3', label: 'Typical Price (HLC/3)', short: 'HLC/3' },
  { id: 'hlcc4', label: 'Weighted Close (HLCC/4)', short: 'HLCC/4' },
];

export const DEFAULT_SETTINGS = {
  schema: SETTINGS_SCHEMA,
  symbol: 'XAUUSDT',
  timeframe: '1h',
  candles: 1000,
  ma: [
    { enabled: true, type: 'EMA', period: 9, source: 'close', color: '#38bdf8', width: 1 },
    { enabled: true, type: 'EMA', period: 21, source: 'close', color: '#a78bfa', width: 1 },
    { enabled: true, type: 'EMA', period: 50, source: 'close', color: '#f472b6', width: 2 },
    { enabled: true, type: 'SMA', period: 100, source: 'close', color: '#fb923c', width: 2 },
    { enabled: true, type: 'SMA', period: 200, source: 'close', color: '#f5f5f4', width: 2 },
    { enabled: true, type: 'SMMA', period: 13, source: 'close', color: '#4ade80', width: 1 },
  ],
  // Alligator (Bill Williams): 3 เส้น MA ที่เลื่อนไปข้างหน้า (shift)
  alligator: {
    enabled: false, placement: 'own', type: 'SMMA', source: 'hl2', width: 1, // placement: main | macd | rsi | stoch | own
    jaws: { period: 13, shift: 8, color: '#3b82f6' },
    teeth: { period: 8, shift: 5, color: '#ef4444' },
    lips: { period: 5, shift: 3, color: '#22c55e' },
  },
  macd: {
    enabled: true, fast: 12, slow: 26, signal: 9,
    lines: { macd: true, signal: true, hist: true, macdColor: '#38bdf8', signalColor: '#fb923c' },
    levels: { show: true, values: '0', color: '#8b93a7', style: 'dashed' } },
  rsi: { enabled: true, period: 14, overbought: 70, oversold: 30, levels: { show: true, values: '70,50,30', color: '#8b93a7', style: 'dashed' } },
  stoch: {
    enabled: true, k: 14, kSmooth: 3, d: 3, overbought: 80, oversold: 20,
    lines: { k: true, d: true, kColor: '#38bdf8', dColor: '#f472b6' },
    levels: { show: true, values: '80,20', color: '#8b93a7', style: 'dashed' } },
  // โซน Supply / Demand (base ก่อนแรงพุ่งใหญ่) strength = ความแรง impulse เป็นเท่าของ ATR
  zones: { enabled: false, strength: 1.6, maxZones: 3, showTested: true, showBroken: false, lookback: 600 },
  // Elliott Wave อัตโนมัติ (Impulse 1-2-3-4-5 + แก้ A-B-C) จาก pivot — depth = ความละเอียด (ยิ่งมากยิ่งเป็นคลื่นใหญ่)
  elliott: { enabled: false, depth: 6, lookback: 800, showZigzag: true, showTargets: true },
  // Volume Profile (VPVR) ชิดซ้ายของกราฟ คำนวณจากช่วงที่มองเห็น
  volumeProfile: { enabled: true, rows: 48, widthPct: 28, hvnPct: 70, showPOC: true, showVA: true },
  // VWAP รายวัน (รีเซ็ตทุก 00:00 UTC) — ใช้กับ TF ต่ำกว่า 1D
  vwap: { enabled: false, color: '#2563eb', width: 2 },
  fractal: { enabled: false },
  smc: {
    enabled: true,
    swingLength: 5,
    structure: true,
    orderBlocks: true,
    fvg: true,
    liquidity: true,
    premiumDiscount: true,
    maxZones: 4,
  },
  // เส้น Entry / TP / SL ที่ระบบแนะนำ
  // เครื่องมือวาด (เส้นเทรนด์ แนวนอน แนวตั้ง Fibo กล่อง)
  countdown: true, // นับถอยหลังปิดแท่ง ใต้ป้ายราคา
  drawing: { showToolbar: true, magnet: true, extend: true },
  plan: { showLines: true, showEntry: true, showTP: true, showSL: true, tpStep: 1, slMode: 'auto', slAtr: 1.5, slBuf: 0.2, slMin: 0.5, slMax: 3, srcOB: true, srcSD: true, srcFVG: false, srcSwing: false, tpMode: 'rr', tpAtr: 1.5 },
  // Setup สำเร็จรูป: none | setup1 (เลือกแล้วแอปตั้งค่าให้ + แสดงเช็กลิสต์ 7 ข้อ) · dir: sell | buy | auto
  setup: { active: 'none', dir: 'sell', backup: null, rev: 0 },
  // ปรับราคาให้ตรงกับโบรกของคุณ (+/- ดอลลาร์) แยกตามสินทรัพย์
  priceOffset: {},
  news: {
    enabled: true,
    currencies: ['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'CHF', 'AUD', 'CAD', 'NZD'],
    minImpact: 'Medium',
  },
};

// แหล่งข่าว ForexFactory (ปฏิทินเศรษฐกิจ)
// 1) ลองดึงสดจาก faireconomy (feed ทางการของ ForexFactory)
// 2) ใช้ไฟล์ snapshot ที่ GitHub Actions ดึงมาให้ทุก 30 นาที (data/news/)
// 3) ลองผ่าน CORS proxy สาธารณะ
export const NEWS_SOURCES = {
  live: 'https://nfs.faireconomy.media/ff_calendar_thisweek.json',
  snapshot: './data/news/ff_calendar_thisweek.json',
  proxies: [
    (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
    (u) => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
  ],
};

// ข่าวเศรษฐกิจโลก (แปลไทย) — GitHub Actions รวบรวมทุก 30 นาที แยกไฟล์รายวัน
export const WORLD_NEWS = {
  index: './data/world-news/index.json',
  day: (date) => `./data/world-news/${date}.json`,
};

export const LINE_STYLES = [
  { id: 'solid', label: 'เส้นทึบ' },
  { id: 'dashed', label: 'เส้นประ' },
  { id: 'dotted', label: 'จุด' },
];

export const BINANCE = {
  spot: {
    rest: ['https://api.binance.com', 'https://data-api.binance.vision'],
    // พอร์ต 9443 มักถูกบล็อกบนมือถือ/เครือข่ายบางแห่ง → ใช้ 443 ก่อน
    ws: ['wss://stream.binance.com:443/ws', 'wss://data-stream.binance.vision/ws', 'wss://stream.binance.com:9443/ws'],
    klinesPath: '/api/v3/klines',
  },
  futures: {
    rest: ['https://fapi.binance.com'],
    // Binance ย้าย market stream ของ Futures ไปที่ /market ตั้งแต่ 2026-04-23 (ที่อยู่เดิม /ws ต่อติดแต่ไม่ส่งข้อมูล kline)
    ws: ['wss://fstream.binance.com/market/ws', 'wss://fstream.binance.com/ws'],
    klinesPath: '/fapi/v1/klines',
  },
};
