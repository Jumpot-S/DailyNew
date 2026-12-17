// วาดโซน Supply / Demand บนกราฟหลัก
import { findZones } from '../zones/supplyDemand.js';

export class ZoneOverlay {
  constructor(container, chart, series) {
    this.chart = chart;
    this.series = series;
    this.container = container;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'smc-overlay';
    this.canvas.style.zIndex = 1;
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.bars = [];
    this.opts = null;
    this.zones = [];
    this.sig = '';
    this.lastCalc = 0;
    const loop = () => {
      this.maybeDraw();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  set(bars, opts, force = true) {
    this.bars = bars || [];
    this.opts = opts;
    const now = Date.now();
    if (!opts?.enabled) this.zones = [];
    else if (force || now - this.lastCalc > 2000) {
      this.lastCalc = now;
      try {
        this.zones = findZones(this.bars, opts);
      } catch (e) {
        console.warn('[zones]', e);
        this.zones = [];
      }
    }
    this.sig = '';
  }

  maybeDraw() {
    const r = this.chart.timeScale().getVisibleLogicalRange();
    const s = `${r?.from}|${r?.to}|${this.series.priceToCoordinate(1000)}|${this.series.priceToCoordinate(2000)}|${this.container.clientWidth}|${this.container.clientHeight}|${this.bars.length}|${this.zones.length}|${!!this.opts?.enabled}`;
    if (s === this.sig) return;
    this.sig = s;
    try {
      this.draw();
    } catch (e) {
      console.warn('[zones draw]', e);
    }
  }

  draw() {
    const dpr = window.devicePixelRatio || 1;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (this.canvas.width !== w * dpr || this.canvas.height !== h * dpr) {
      this.canvas.width = w * dpr;
      this.canvas.height = h * dpr;
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!this.opts?.enabled || !this.zones.length) return;
    let psW = 72;
    try {
      psW = this.chart.priceScale('right').width();
    } catch {
      /* ignore */
    }
    const right = w - psW;
    const ts = this.chart.timeScale();
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, right, h);
    ctx.clip();
    for (const z of this.zones) {
      const x0 = Math.max(0, ts.logicalToCoordinate(z.from) ?? 0);
      const yT = this.series.priceToCoordinate(z.top);
      const yB = this.series.priceToCoordinate(z.bottom);
      if (yT == null || yB == null || x0 > right) continue;
      const demand = z.type === 'demand';
      const rgb = demand ? '34,197,94' : '239,68,68';
      const fresh = z.tested === 0;
      ctx.fillStyle = `rgba(${rgb},${z.broken ? 0.05 : fresh ? 0.2 : 0.11})`;
      ctx.fillRect(x0, yT, right - x0, yB - yT);
      ctx.strokeStyle = `rgba(${rgb},${z.broken ? 0.3 : 0.85})`;
      ctx.lineWidth = 1;
      ctx.setLineDash(fresh ? [] : [4, 3]);
      ctx.strokeRect(x0 + 0.5, yT + 0.5, right - x0, yB - yT);
      ctx.setLineDash([]);
      ctx.fillStyle = `rgba(${rgb},1)`;
      ctx.font = '10px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      const tag = `${demand ? 'DEMAND' : 'SUPPLY'} · ${z.broken ? 'พังแล้ว' : fresh ? 'สด' : `ทดสอบ ${z.tested}`} · ${z.strength.toFixed(1)}×ATR`;
      if (yB - yT > 13) ctx.fillText(tag, right - 6, yT + 3);
    }
    ctx.restore();
  }
}
