// วาด Elliott Wave บน canvas ซ้อนกราฟหลัก
import { analyzeElliott } from '../elliott/index.js';

const UP = '#38bdf8';
const DOWN = '#fb923c';
const CORR = '#c084fc';

export class ElliottOverlay {
  constructor(container, chart, series) {
    this.chart = chart;
    this.series = series;
    this.container = container;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'smc-overlay';
    this.canvas.style.zIndex = 2;
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.bars = [];
    this.opts = null;
    this.result = null;
    this.sig = '';
    this.lastCalc = 0;
    const loop = () => {
      this.maybeDraw();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /** force = true เมื่อข้อมูลทั้งชุดเปลี่ยน · ระหว่างราคาวิ่งคำนวณใหม่ไม่เกินทุก 2 วินาที */
  set(bars, opts, force = true) {
    this.bars = bars || [];
    this.opts = opts;
    const now = Date.now();
    if (!opts?.enabled) {
      this.result = null;
    } else if (force || now - this.lastCalc > 2000) {
      this.lastCalc = now;
      try {
        // ไม่พบที่ความละเอียดที่ตั้งไว้ → ลองลดความละเอียดลงทีละ 2 (ขั้นต่ำ 3) เพื่อให้ทุก TF มีโอกาสเห็นคลื่น
        let used = opts.depth;
        let res = analyzeElliott(this.bars, { depth: used, lookback: opts.lookback });
        while (!res?.impulse && used > 3) {
          used = Math.max(3, used - 2);
          res = analyzeElliott(this.bars, { depth: used, lookback: opts.lookback });
        }
        if (res) res.depthUsed = used;
        this.result = res;
      } catch (e) {
        console.warn('[elliott]', e);
        this.result = null;
      }
    }
    this.sig = '';
  }

  /** ข้อความสรุปสำหรับแสดงที่อื่น */
  summary() {
    const im = this.result?.impulse;
    return im ? { cur: im.cur, verdict: im.verdict, dir: im.dir } : null;
  }

  maybeDraw() {
    const r = this.chart.timeScale().getVisibleLogicalRange();
    const s = `${r?.from}|${r?.to}|${this.series.priceToCoordinate(1000)}|${this.series.priceToCoordinate(2000)}|${this.container.clientWidth}|${this.container.clientHeight}|${this.bars.length}|${this.result?.piv?.at(-1)?.price}|${!!this.opts?.enabled}`;
    if (s === this.sig) return;
    this.sig = s;
    try {
      this.draw();
    } catch (e) {
      console.warn('[elliott draw]', e);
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
    const o = this.opts;
    if (!o?.enabled || !this.result) return;
    const ts = this.chart.timeScale();
    const X = (i) => ts.logicalToCoordinate(i);
    const Y = (p) => this.series.priceToCoordinate(p);
    let psW = 72;
    try {
      psW = this.chart.priceScale('right').width();
    } catch {
      /* ignore */
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w - psW, h);
    ctx.clip();

    // เส้น zigzag จางๆ ให้เห็นโครงทั้งหมด
    if (o.showZigzag) {
      ctx.strokeStyle = 'rgba(148,163,184,.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      this.result.piv.forEach((p, i) => {
        const x = X(p.index);
        const y = Y(p.price);
        if (x == null || y == null) return;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      });
      ctx.stroke();
    }

    const im = this.result.impulse;
    if (im) {
      const col = im.dir > 0 ? UP : DOWN;
      const path = (pts, color, width, dash = []) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.setLineDash(dash);
        ctx.beginPath();
        let started = false;
        for (const p of pts) {
          const x = X(p.index);
          const y = Y(p.price);
          if (x == null || y == null) continue;
          started ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
          started = true;
        }
        ctx.stroke();
        ctx.setLineDash([]);
      };
      const last = im.points.at(-1);
      path(im.points, col, 2);
      if (im.corrective.length) path([last, ...im.corrective], CORR, 2, [6, 4]);

      const badge = (p, text, color) => {
        const x = X(p.index);
        const y = Y(p.price);
        if (x == null || y == null) return;
        const above = p.type === 'H';
        const by = y + (above ? -14 : 14);
        ctx.fillStyle = 'rgba(15,17,23,.92)';
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, by, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.font = '700 11px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x, by + 0.5);
      };
      im.points.forEach((p) => p.label !== '0' && badge(p, p.label, col));
      im.points[0] && badge(im.points[0], '0', 'rgba(148,163,184,.9)');
      im.corrective.forEach((p) => badge(p, p.label, CORR));

      // เป้าหมาย + จุดยกเลิก (เส้นประสั้นๆ ต่อจากปลายคลื่นล่าสุด)
      if (o.showTargets) {
        const anchor = im.corrective.at(-1) || last;
        const x0 = X(anchor.index);
        const hLine = (price, color, label) => {
          const y = Y(price);
          if (y == null || x0 == null) return;
          ctx.strokeStyle = color;
          ctx.lineWidth = 1;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(Math.max(0, x0), y);
          ctx.lineTo(w - psW, y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = color;
          ctx.font = '10px ui-monospace, monospace';
          ctx.textAlign = 'right';
          ctx.textBaseline = 'bottom';
          ctx.fillText(`${label} ${price.toFixed(price < 10 ? 4 : 2)}`, w - psW - 6, y - 2);
        };
        im.targets.forEach((t) => hLine(t.price, '#22c55e', t.label));
        if (im.invalid) hLine(im.invalid.price, '#ef4444', im.invalid.label);
      }

      // สรุปมุมซ้ายล่างของกราฟ
      const r = im.ratios;
      const fmt = (v) => (v != null ? `${(v * 100).toFixed(0)}%` : '–');
      const narrow = w < 600;
      const lines = [
        narrow ? `Elliott ${im.dir > 0 ? '▲' : '▼'} ${im.cur}` : `Elliott · ${im.dir > 0 ? '▲ Impulse ขึ้น' : '▼ Impulse ลง'} · ${im.cur}`,
        im.verdict,
        `W2 ย่อ ${fmt(r.w2)} · W3 ${r.w3 != null ? r.w3.toFixed(2) + '×W1' : '–'}${r.w4 != null ? ` · W4 ย่อ ${fmt(r.w4)}` : ''}${r.w5 != null ? ` · W5 ${r.w5.toFixed(2)}×W1` : ''}`,
      ].filter(Boolean).slice(0, narrow ? 1 : 3);
      if (this.result.depthUsed && this.result.depthUsed !== o.depth && !narrow) lines.push(`(ความละเอียดอัตโนมัติ = ${this.result.depthUsed})`);
      ctx.font = '11px ui-sans-serif, system-ui, sans-serif';
      const tw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 16;
      const bx = Math.max(8, w - psW - tw - 8); // มุมขวาบน ไม่ชนป้าย SMC/กล่องเครื่องมือฝั่งซ้าย
      const by = narrow ? h - 34 : 8; // มือถือ: ย้ายลงล่างขวา ไม่ทับป้ายราคา/legend
      ctx.fillStyle = 'rgba(15,17,23,.82)';
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect?.(bx, by, tw, lines.length * 15 + 8, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e5e7eb';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      lines.forEach((l, i) => {
        ctx.fillStyle = i === 0 ? col : '#cbd5e1';
        ctx.fillText(l, bx + 8, by + 6 + i * 15);
      });
    } else {
      ctx.font = '11px ui-sans-serif, system-ui, sans-serif';
      ctx.fillStyle = 'rgba(148,163,184,.9)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      // ข้อความสั้น ไม่ทับ legend: วางมุมล่างขวา
      ctx.fillText(w < 600 ? 'Elliott · ไม่พบคลื่นที่ผ่านกฎ' : 'Elliott · ยังไม่พบโครงสร้างคลื่นที่ผ่านกฎ (ลองปรับความละเอียด/TF)', w - psW - 8, h - 12);
    }
    ctx.restore();
  }
}
