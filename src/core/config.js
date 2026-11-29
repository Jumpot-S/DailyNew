// ค่าตั้งต้นทั้งหมดของแอป (ผู้ใช้แก้ได้ในหน้าตั้งค่า แล้วบันทึกลง localStorage)

export const APP_VERSION = '1.0.0';

// แหล่งราคา: Binance (ฟรี ไม่ต้องใช้ key รองรับ CORS)
// PAXG = โทเคนทองคำ 1 ออนซ์ ราคาวิ่งตาม XAU/USD (ต่างจาก spot เล็กน้อย)
export const SYMBOLS = [
  { id: 'PAXGUSDT', label: 'XAU/USD (PAXG)', market: 'spot', group: 'ทองคำ' },
  { id: 'XAUTUSDT', label: 'XAU/USD (XAUT)', market: 'spot', group: 'ทองคำ' },
  { id: 'XAUUSDT', label: 'XAU/USDT Perp', market: 'futures', group: 'ทองคำ' },
  { id: 'BTCUSDT', label: 'BTC/USDT', market: 'spot', group: 'อื่นๆ' },
  { id: 'ETHUSDT', label: 'ETH/USDT', market: 'spot', group: 'อื่นๆ' },
];

export const TIMEFRAMES = [
  { id: '1m', label: '1m' },
  { id: '5m', label: '5m' },
  { id: '15m', label: '15m' },
  { id: '30m', label: '30m' },
  { id: '1h', label: '1H' },
  { id: '4h', label: '4H' },
  { id: '1d', label: '1D' },
  { id: '1w', label: '1W' },
];

export const MA_TYPES = [
  { id: 'SMA', label: 'SMA' },
  { id: 'EMA', label: 'EMA' },
  { id: 'SMMA', label: 'Smooth' },
  { id: 'WMA', label: 'WMA' },
];

export const DEFAULT_SETTINGS = {
  symbol: 'PAXGUSDT',
  timeframe: '1h',
  candles: 1000,
  ma: [
    { enabled: true, type: 'EMA', period: 9, color: '#38bdf8', width: 1 },
    { enabled: true, type: 'EMA', period: 21, color: '#a78bfa', width: 1 },
    { enabled: true, type: 'EMA', period: 50, color: '#f472b6', width: 2 },
    { enabled: true, type: 'SMA', period: 100, color: '#fb923c', width: 2 },
    { enabled: true, type: 'SMA', period: 200, color: '#f5f5f4', width: 2 },
    { enabled: true, type: 'SMMA', period: 13, color: '#4ade80', width: 1 },
  ],
  macd: { enabled: true, fast: 12, slow: 26, signal: 9 },
  rsi: { enabled: true, period: 14, overbought: 70, oversold: 30 },
  stoch: { enabled: true, k: 14, kSmooth: 3, d: 3, overbought: 80, oversold: 20 },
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

export const BINANCE = {
  spot: {
    rest: ['https://api.binance.com', 'https://data-api.binance.vision'],
    ws: ['wss://stream.binance.com:9443/ws', 'wss://data-stream.binance.vision/ws'],
    klinesPath: '/api/v3/klines',
  },
  futures: {
    rest: ['https://fapi.binance.com'],
    ws: ['wss://fstream.binance.com/ws'],
    klinesPath: '/fapi/v1/klines',
  },
};
