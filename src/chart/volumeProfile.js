// Volume Profile (แบบ VPVR) วาดชิดขอบซ้ายของกราฟหลัก — คำนวณจากแท่งที่มองเห็นอยู่ ณ ตอนนั้น
//  - แท่งแนวนอนยาวตามปริมาณซื้อขายที่แต่ละระดับราคา
//  - HVN (High Volume Node) = ระดับที่ปริมาณสูง ≥ hvnPct% ของ POC → สีทอง
//  - POC = ระดับที่ปริมาณสูงสุด · VAH/VAL = ขอบ Value Area (70% ของปริมาณ)
//  - ปริมาณของแต่ละแท่งกระจายไปตามช่วง High–Low ของแท่งนั้น

export function computeProfile(bars, from, to, rows) {
  const lo = Math.max(0, Math.floor(from));
  const hi = Math.min(bars.length - 1, Math.ceil(to));
  if (hi < lo) return null;
  let min = Infinity;
  let max = -Infinity;
  for (let i = lo; i <= hi; i++) {
    if (bars[i].low < min) min = bars[i].low;
    if (bars[i].high > max) max = bars[i].high;
  }
  if (!(max > min)) return null;
  const step = (max - min) / rows;
  const vol = new Array(rows).fill(0);
  const up = new Array(rows).fill(0); // ปริมาณจากแท่งขึ้น (ฝั่งซื้อ)
  for (let i = lo; i <= hi; i++) {
    const b = bars[i];
    const v = b.volume || 0;
    if (!v) continue;
    const r0 = Math.min(rows - 1, Math.floor((b.low - min) / step));
    const r1 = Math.min(rows - 1, Math.floor((b.high - min) / step));
    const n = r1 - r0 + 1;
    // ปริมาณซื้อจริง = taker buy volume จาก Binance (ฝั่งขาย = ที่เหลือ) · ไม่มีข้อมูล → ประมาณจากทิศทางแท่ง
    const buy = Number.isFinite(b.buyVol) ? Math.min(v, Math.max(0, b.buyVol)) : b.close >= b.open ? v : 0;
    for (let r = r0; r <= r1; r++) {
      vol[r] += v / n;
      up[r] += buy / n;
    }
  }
  let poc = 0;
  for (let r = 1; r < rows; r++) if (vol[r] > vol[poc]) poc = r;
  const total = vol.reduce((a, b) => a + b, 0);
  // Value Area: ขยายจาก POC ออกไปทีละฝั่ง จนครบ 70%
  let a = poc;
  let b = poc;
  let acc = vol[poc];
  while (acc < total * 0.7 && (a > 0 || b < rows - 1)) {
    const up = b < rows - 1 ? vol[b + 1] : -1;
    const dn = a > 0 ? vol[a - 1] : -1;
    if (up >= dn) acc += vol[++b];
    else acc += vol[--a];
  }
  return { min, max, step, vol, up, poc, vah: b, val: a, maxVol: vol[poc] };
}

export class VolumeProfile {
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
    this.sig = '';
    const loop = () => {
      this.maybeDraw();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  set(bars, opts) {
    this.bars = bars || [];
    this.opts = opts;
    this.sig = '';
  }

  maybeDraw() {
    const r = this.chart.timeScale().getVisibleLogicalRange();
    const s = `${r?.from}|${r?.to}|${this.series.priceToCoordinate(1000)}|${this.series.priceToCoordinate(2000)}|${this.container.clientWidth}|${this.container.clientHeight}|${this.bars.length}|${this.bars.at(-1)?.volume}|${this.bars.at(-1)?.high}|${this.bars.at(-1)?.low}`;
    if (s === this.sig) return;
    this.sig = s;
    try {
      this.draw(r);
    } catch (e) {
      console.warn('[vp]', e);
    }
  }

  draw(range) {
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
    if (!o?.enabled || !range || !this.bars.length) return;

    const rows = Math.max(10, Math.min(200, o.rows | 0 || 48));
    const prof = computeProfile(this.bars, range.from, range.to, rows);
    if (!prof) return;

    let psW = 72;
    try {
      psW = this.chart.priceScale('right').width();
    } catch {
      /* ignore */
    }
    const paneW = w - psW;
    const maxW = paneW * ((o.widthPct || 28) / 100);
    const hvn = (o.hvnPct || 70) / 100;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, paneW, h);
    ctx.clip();

    for (let r = 0; r < rows; r++) {
      const v = prof.vol[r];
      if (!v) continue;
      const yTop = this.series.priceToCoordinate(prof.min + (r + 1) * prof.step);
      const yBot = this.series.priceToCoordinate(prof.min + r * prof.step);
      if (yTop == null || yBot == null) continue;
      const bw = (v / prof.maxVol) * maxW;
      const isHvn = v / prof.maxVol >= hvn;
      const inVA = r >= prof.val && r <= prof.vah;
      const rh = Math.max(1, yBot - yTop - 1);
      if (isHvn) {
        // HVN = เหลืองทั้งแท่ง
        ctx.fillStyle = 'rgba(250,204,21,.6)';
        ctx.fillRect(0, yTop + 0.5, bw, rh);
      } else {
        // ที่เหลือแยกสี: เขียว = ปริมาณซื้อ · แดง = ปริมาณขาย
        const bw1 = (prof.up[r] / v) * bw;
        const a = inVA ? 0.62 : 0.4;
        ctx.fillStyle = `rgba(34,197,94,${a})`;
        ctx.fillRect(0, yTop + 0.5, bw1, rh);
        ctx.fillStyle = `rgba(239,68,68,${a})`;
        ctx.fillRect(bw1, yTop + 0.5, bw - bw1, rh);
      }
    }

    const line = (price, color, label, dash) => {
      const y = this.series.priceToCoordinate(price);
      if (y == null) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(paneW, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.font = '10px ui-monospace, monospace';
      ctx.fillText(label, maxW + 6, y - 3);
    };
    if (o.showPOC) line(prof.min + (prof.poc + 0.5) * prof.step, 'rgba(250,204,21,.9)', 'POC', [6, 4]);
    if (o.showVA) {
      line(prof.min + (prof.vah + 1) * prof.step, 'rgba(147,197,253,.7)', 'VAH', [2, 4]);
      line(prof.min + prof.val * prof.step, 'rgba(147,197,253,.7)', 'VAL', [2, 4]);
    }
    ctx.restore();
  }
}
