// นับถอยหลังเวลาปิดแท่งเทียน แสดงใต้ป้ายราคาล่าสุดที่แกนราคา (เหมือน TradingView)
const IV = { '1m': 60, '3m': 180, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400, '1d': 86400, '1w': 604800 };

const pad = (n) => String(n).padStart(2, '0');
export function fmtRemain(sec) {
  sec = Math.max(0, Math.floor(sec));
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (d) return `${d}d ${pad(h)}:${pad(m)}`;
  return h ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export class Countdown {
  constructor(container, chart, series) {
    this.chart = chart;
    this.series = series;
    this.container = container;
    this.el = document.createElement('div');
    this.el.className = 'bar-countdown hidden';
    container.appendChild(this.el);
    this.bar = null;
    this.tf = '1h';
    this.enabled = true;
    this.timer = setInterval(() => this.tick(), 500);
  }

  set(bars, tf, enabled) {
    this.bar = bars?.length ? bars[bars.length - 1] : null;
    this.tf = tf;
    this.enabled = enabled !== false;
    this.tick();
  }

  tick() {
    const b = this.bar;
    const iv = IV[this.tf];
    if (!this.enabled || !b || !iv) return this.el.classList.add('hidden');
    // เวลาเปิดแท่ง (ts, มิลลิวินาที) + ความยาวแท่ง − ตอนนี้
    const remain = (b.ts + iv * 1000 - Date.now()) / 1000;
    const y = this.series.priceToCoordinate(b.close);
    if (y == null) return this.el.classList.add('hidden');
    let w = 64;
    try {
      w = this.chart.priceScale('right').width();
    } catch {
      /* ignore */
    }
    const h = this.container.clientHeight;
    this.el.classList.toggle('hidden', y < 0 || y > h - 24);
    this.el.classList.toggle('up', b.close >= b.open);
    this.el.style.width = `${w}px`;
    this.el.style.top = `${y + 11}px`;
    this.el.textContent = fmtRemain(remain);
  }
}
