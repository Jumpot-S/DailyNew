// วาด SMC (Order Block, FVG, BOS/CHoCH, Liquidity, Premium/Discount) บน canvas ซ้อนกราฟ
// ใช้ logicalToCoordinate/priceToCoordinate ของ Lightweight Charts เพื่อแปลงพิกัด

export class SmcOverlay {
  constructor(container, chart, series) {
    this.chart = chart;
    this.series = series;
    this.container = container;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'smc-overlay';
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.data = null;
    this.opts = null;
    this.barCount = 0;
    this.sig = '';
    this.running = true;
    const loop = () => {
      if (!this.running) return;
      this.maybeDraw();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  set(smc, opts, barCount) {
    this.data = smc;
    this.opts = opts;
    this.barCount = barCount;
    this.sig = '';
  }

  destroy() {
    this.running = false;
    this.canvas.remove();
  }

  signature() {
    const ts = this.chart.timeScale();
    const r = ts.getVisibleLogicalRange();
    const y1 = this.series.priceToCoordinate(1000);
    const y2 = this.series.priceToCoordinate(2000);
    return `${r?.from}|${r?.to}|${y1}|${y2}|${this.container.clientWidth}|${this.container.clientHeight}`;
  }

  maybeDraw() {
    const s = this.signature();
    if (s === this.sig) return;
    this.sig = s;
    this.draw();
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
    if (!this.data || !this.opts?.enabled) return;

    const ts = this.chart.timeScale();
    let psW = 72;
    try {
      psW = this.chart.priceScale('right').width();
    } catch {
      /* ignore */
    }
    const paneW = w - psW;
    const paneH = h - (ts.options().visible ? ts.height() : 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, paneW, paneH);
    ctx.clip();

    const X = (i) => ts.logicalToCoordinate(i);
    const Y = (p) => this.series.priceToCoordinate(p);
    const rightX = paneW;
    const o = this.opts;
    const d = this.data;
    ctx.font = "600 10px 'JetBrains Mono', monospace";
    ctx.textBaseline = 'middle';

    // Premium / Discount
    if (o.premiumDiscount && d.premiumDiscount) {
      const pd = d.premiumDiscount;
      const x0 = X(pd.from);
      const yT = Y(pd.top);
      const yE = Y(pd.eq);
      const yB = Y(pd.bottom);
      if (x0 !== null && yT !== null && yB !== null) {
        const gP = ctx.createLinearGradient(0, yT, 0, yE);
        gP.addColorStop(0, 'rgba(239,68,68,0.10)');
        gP.addColorStop(1, 'rgba(239,68,68,0)');
        ctx.fillStyle = gP;
        ctx.fillRect(x0, yT, rightX - x0, yE - yT);
        const gD = ctx.createLinearGradient(0, yE, 0, yB);
        gD.addColorStop(0, 'rgba(34,197,94,0)');
        gD.addColorStop(1, 'rgba(34,197,94,0.10)');
        ctx.fillStyle = gD;
        ctx.fillRect(x0, yE, rightX - x0, yB - yE);
        ctx.strokeStyle = 'rgba(232,184,74,0.45)';
        ctx.setLineDash([2, 4]);
        ctx.beginPath();
        ctx.moveTo(x0, yE);
        ctx.lineTo(rightX, yE);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(239,68,68,0.7)';
        ctx.textAlign = 'right';
        ctx.fillText('PREMIUM', rightX - 6, yT + 9);
        ctx.fillStyle = 'rgba(232,184,74,0.8)';
        ctx.fillText('EQ', rightX - 6, yE - 7);
        ctx.fillStyle = 'rgba(34,197,94,0.7)';
        ctx.fillText('DISCOUNT', rightX - 6, yB - 9);
      }
    }

    const box = (from, top, bottom, fill, stroke, label) => {
      const x0 = X(from);
      const y0 = Y(top);
      const y1 = Y(bottom);
      if (x0 === null || y0 === null || y1 === null) return;
      ctx.fillStyle = fill;
      ctx.fillRect(x0, y0, rightX - x0, Math.max(1, y1 - y0));
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.strokeRect(x0 + 0.5, y0 + 0.5, rightX - x0, Math.max(1, y1 - y0));
      if (label) {
        ctx.fillStyle = stroke;
        ctx.textAlign = 'left';
        ctx.fillText(label, Math.max(x0, 0) + 4, (y0 + y1) / 2);
      }
    };

    if (o.fvg) {
      for (const g of d.fvg) {
        box(g.from, g.top, g.bottom, g.dir > 0 ? 'rgba(56,189,248,0.10)' : 'rgba(244,114,182,0.10)', g.dir > 0 ? 'rgba(56,189,248,0.55)' : 'rgba(244,114,182,0.55)', 'FVG');
      }
    }

    if (o.orderBlocks) {
      for (const ob of d.orderBlocks) {
        box(ob.from, ob.top, ob.bottom, ob.dir > 0 ? 'rgba(34,197,94,0.16)' : 'rgba(239,68,68,0.16)', ob.dir > 0 ? 'rgba(34,197,94,0.8)' : 'rgba(239,68,68,0.8)', ob.dir > 0 ? 'Bull OB' : 'Bear OB');
      }
    }

    if (o.liquidity) {
      for (const l of d.liquidity) {
        const x0 = X(l.from);
        const y = Y(l.price);
        if (x0 === null || y === null) continue;
        ctx.strokeStyle = 'rgba(232,184,74,0.85)';
        ctx.setLineDash([1, 3]);
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(rightX, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(232,184,74,0.95)';
        ctx.textAlign = 'left';
        ctx.fillText(`$$ ${l.label}`, X(l.to) + 4, y + (l.dir > 0 ? -7 : 7));
      }
    }

    if (o.structure) {
      const evs = d.events.slice(-14);
      for (const e of evs) {
        const x0 = X(e.from);
        const x1 = X(e.to);
        const y = Y(e.price);
        if (x0 === null || x1 === null || y === null) continue;
        const col = e.dir > 0 ? '#22c55e' : '#ef4444';
        ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        ctx.setLineDash(e.type === 'CHoCH' ? [4, 3] : []);
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x1, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = col;
        ctx.textAlign = 'center';
        ctx.fillText(e.type, (x0 + x1) / 2, y + (e.dir > 0 ? -8 : 8));
      }
    }

    ctx.restore();
  }
}
