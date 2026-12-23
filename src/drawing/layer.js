// ชั้นวาดเส้นบนกราฟหลัก: เส้นเทรนด์, Ray, เส้นแนวนอน, แนวตั้ง, กล่อง, Fibonacci
// - เก็บจุดเป็น {t: เวลา, p: ราคา} จึงอยู่ถูกที่แม้เปลี่ยน TF
// - โหมดเคอร์เซอร์: คลิกที่เส้นเพื่อเลือก/ลากย้าย/ลากปลายเส้น, ปุ่ม Delete เพื่อลบ
import { loadDrawings, saveDrawings, newId } from './store.js';
import { dist, distToSegment, rayEnd, FIB_LEVELS } from './geometry.js';

const TWO_POINT = new Set(['trend', 'ray', 'rect', 'fib']);
const HIT = 7;

export class DrawingLayer {
  constructor(container, chart, series, { onChange } = {}) {
    this.container = container;
    container.style.touchAction = 'none'; // นิ้วลากบนกราฟ ไม่ให้เบราว์เซอร์แย่งไปเลื่อนหน้า/ยกเลิก pointer
    this.chart = chart;
    this.series = series;
    this.onChange = onChange || (() => {});
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'draw-layer';
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');

    this.symbol = '';
    this.items = [];
    this.bars = [];
    this.tool = 'cursor';
    this.color = '#e8b84a';
    this.magnet = true;
    this.extend = true; // ยืดกล่อง/เส้นเทรนด์ไปทางขวา ให้เห็นโซนต่อเนื่องทุก TF
    this.selected = null;
    this.pending = null; // วาดค้างอยู่ (จุดแรกแล้ว)
    this.drag = null;
    this.version = 0;
    this.sig = '';

    this.bindEvents();
    const loop = () => {
      const s = this.signature();
      if (s !== this.sig) {
        this.sig = s;
        this.draw();
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  // ---------- ข้อมูล ----------
  setSymbol(symbol) {
    if (symbol === this.symbol) return;
    this.symbol = symbol;
    this.items = loadDrawings(symbol);
    this.selected = null;
    this.pending = null;
    this.touch();
  }

  setBars(bars) {
    this.bars = bars;
    this.touch();
  }

  save() {
    saveDrawings(this.symbol, this.items);
    this.onChange();
  }

  touch() {
    this.version++;
  }

  setTool(tool) {
    this.tool = tool;
    this.pending = null;
    this.canvas.classList.toggle('active', tool !== 'cursor');
    this.touch();
    this.onChange();
  }

  setColor(color) {
    this.color = color;
    const it = this.items.find((x) => x.id === this.selected);
    if (it) {
      it.color = color;
      this.save();
      this.touch();
    }
  }

  deleteSelected() {
    if (!this.selected) return false;
    this.items = this.items.filter((x) => x.id !== this.selected);
    this.selected = null;
    this.save();
    this.touch();
    return true;
  }

  clearAll() {
    this.items = [];
    this.selected = null;
    this.save();
    this.touch();
  }

  // ---------- แปลงพิกัด ----------
  interval() {
    const b = this.bars;
    return b.length > 1 ? b[b.length - 1].time - b[b.length - 2].time : 60;
  }

  tToLogical(t) {
    const b = this.bars;
    const n = b.length;
    if (!n) return 0;
    const iv = this.interval();
    if (t <= b[0].time) return (t - b[0].time) / iv;
    if (t >= b[n - 1].time) return n - 1 + (t - b[n - 1].time) / iv;
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (b[mid].time <= t) lo = mid;
      else hi = mid;
    }
    return lo + (t - b[lo].time) / (b[hi].time - b[lo].time);
  }

  logicalToT(l) {
    const b = this.bars;
    const n = b.length;
    const iv = this.interval();
    if (!n) return 0;
    if (l <= 0) return b[0].time + l * iv;
    if (l >= n - 1) return b[n - 1].time + (l - (n - 1)) * iv;
    const i = Math.floor(l);
    return b[i].time + (l - i) * (b[i + 1].time - b[i].time);
  }

  scale() {
    const ts = this.chart.timeScale();
    const x0 = ts.logicalToCoordinate(0);
    const x1 = ts.logicalToCoordinate(1);
    if (x0 === null || x1 === null) return null;
    return { x0, bs: x1 - x0 || 1 };
  }

  toXY(pt, sc = this.scale()) {
    if (!sc) return null;
    const y = this.series.priceToCoordinate(pt.p);
    if (y === null) return null;
    return { x: sc.x0 + this.tToLogical(pt.t) * sc.bs, y };
  }

  fromXY(x, y, snap = this.magnet) {
    const sc = this.scale();
    if (!sc) return null;
    let l = (x - sc.x0) / sc.bs;
    let p = this.series.coordinateToPrice(y);
    if (p === null) return null;
    if (snap && this.bars.length) {
      const i = Math.max(0, Math.min(this.bars.length - 1, Math.round(l)));
      l = i;
      const bar = this.bars[i];
      let best = null;
      for (const v of [bar.open, bar.high, bar.low, bar.close]) {
        const yy = this.series.priceToCoordinate(v);
        if (yy !== null && Math.abs(yy - y) < 24 && (!best || Math.abs(yy - y) < best.d)) best = { v, d: Math.abs(yy - y) };
      }
      if (best) p = best.v;
    }
    return { t: this.logicalToT(l), p };
  }

  paneSize() {
    let psW = 72;
    try {
      psW = this.chart.priceScale('right').width();
    } catch {
      /* ignore */
    }
    const ts = this.chart.timeScale();
    return {
      w: this.container.clientWidth - psW,
      h: this.container.clientHeight - (ts.options().visible ? ts.height() : 0),
    };
  }

  signature() {
    const r = this.chart.timeScale().getVisibleLogicalRange();
    return `${r?.from}|${r?.to}|${this.series.priceToCoordinate(1000)}|${this.series.priceToCoordinate(2000)}|${this.container.clientWidth}|${this.container.clientHeight}|${this.version}`;
  }

  // ---------- วาด ----------
  draw() {
    const dpr = window.devicePixelRatio || 1;
    const W = this.container.clientWidth;
    const H = this.container.clientHeight;
    if (this.canvas.width !== W * dpr || this.canvas.height !== H * dpr) {
      this.canvas.width = W * dpr;
      this.canvas.height = H * dpr;
      this.canvas.style.width = `${W}px`;
      this.canvas.style.height = `${H}px`;
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!this.bars.length) return;
    const { w, h } = this.paneSize();
    const sc = this.scale();
    if (!sc) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    const list = [...this.items];
    if (this.pending?.cur) list.push({ ...this.pending.draft, p: [this.pending.start, this.pending.cur], preview: true });
    for (const it of list) this.drawItem(ctx, it, sc, w, h);
    this.drawOffscreen(ctx, w, h);
    ctx.restore();
  }

  drawItem(ctx, it, sc, w, h) {
    const col = it.color || '#e8b84a';
    const sel = it.id && it.id === this.selected;
    const pts = it.p.map((pt) => this.toXY(pt, sc));
    if (pts.some((p) => !p)) return;
    ctx.lineWidth = sel ? 2 : 1.4;
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.setLineDash(it.preview ? [5, 4] : []);
    ctx.font = "600 10.5px 'JetBrains Mono', monospace";
    const d = it.p[0].p < 10 ? 4 : 2;
    const label = (text, x, y, align = 'right') => {
      ctx.textAlign = align;
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = col;
      ctx.fillText(text, x, y - 2);
    };

    const [a, b] = pts;
    switch (it.type) {
      case 'trend': {
        line(ctx, a, b);
        const [l, r] = a.x <= b.x ? [a, b] : [b, a];
        if (this.extend && !it.preview && r.x - l.x > 0.5 && r.x < w) {
          // ส่วนต่อขยาย (เส้นประจาง) ตามแนวเดิม
          const k = (r.y - l.y) / (r.x - l.x);
          ctx.save();
          ctx.globalAlpha = 0.55;
          ctx.setLineDash([5, 4]);
          line(ctx, r, { x: w, y: r.y + k * (w - r.x) });
          ctx.restore();
        }
        break;
      }
      case 'ray':
        line(ctx, a, rayEnd(a, b, w, h));
        break;
      case 'hline':
        line(ctx, { x: 0, y: a.y }, { x: w, y: a.y });
        label(it.p[0].p.toFixed(d), w - 4, a.y);
        break;
      case 'vline':
        line(ctx, { x: a.x, y: 0 }, { x: a.x, y: h });
        break;
      case 'rect': {
        const x = Math.min(a.x, b.x);
        const y = Math.min(a.y, b.y);
        const own = Math.max(6, Math.abs(b.x - a.x)); // กว้างขั้นต่ำ ไม่ให้หายบน TF ใหญ่
        const rh = Math.max(2, Math.abs(b.y - a.y));
        const full = this.extend && !it.preview ? Math.max(own, w - x) : own;
        ctx.globalAlpha = 0.14;
        ctx.fillRect(x, y, full, rh);
        ctx.globalAlpha = 1;
        ctx.strokeRect(x, y, own, rh);
        if (full > own) {
          ctx.save();
          ctx.globalAlpha = 0.6;
          ctx.setLineDash([5, 4]);
          line(ctx, { x: x + own, y }, { x: x + full, y });
          line(ctx, { x: x + own, y: y + rh }, { x: x + full, y: y + rh });
          ctx.restore();
        }
        break;
      }
      case 'fib': {
        const x0 = Math.min(a.x, b.x);
        for (const lv of FIB_LEVELS) {
          const price = it.p[1].p + (it.p[0].p - it.p[1].p) * lv.v;
          const y = this.series.priceToCoordinate(price);
          if (y === null) continue;
          ctx.strokeStyle = lv.c;
          ctx.fillStyle = lv.c;
          ctx.lineWidth = sel ? 1.6 : 1;
          line(ctx, { x: x0, y }, { x: w, y });
          ctx.textAlign = 'left';
          ctx.textBaseline = 'bottom';
          ctx.fillText(`${lv.v} (${price.toFixed(d)})`, x0 + 4, y - 2);
        }
        ctx.strokeStyle = col;
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1;
        line(ctx, a, b);
        break;
      }
    }
    ctx.setLineDash([]);
    if (sel || it.preview) {
      for (const p of pts) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#0d0f14';
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  // เส้นที่ราคาอยู่นอกจอ (พบบ่อยเมื่อสลับไป TF เล็ก) → ป้ายบอกที่ขอบบน/ล่าง
  drawOffscreen(ctx, w, h) {
    const up = [];
    const down = [];
    for (const it of this.items) {
      if (it.type === 'vline') continue;
      const ys = it.p.map((pt) => this.series.priceToCoordinate(pt.p));
      if (ys.some((y) => y === null)) continue;
      const list = ys.every((y) => y < 0) ? up : ys.every((y) => y > h) ? down : null;
      if (list) list.push({ price: it.p[0].p, color: it.color || '#e8b84a' });
    }
    ctx.font = "600 10px 'JetBrains Mono', monospace";
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const tag = (arr, arrow, y0, dir) =>
      arr.slice(0, 4).forEach((t, i) => {
        ctx.fillStyle = t.color;
        ctx.fillText(`${arrow} ${t.price.toFixed(t.price < 10 ? 4 : 2)}`, w - 6, y0 + dir * i * 13);
      });
    tag(up, '▲', 10, 1);
    tag(down, '▼', h - 10, -1);
  }

  // ---------- คลิกโดนเส้นไหน ----------
  hitTest(x, y) {
    const sc = this.scale();
    if (!sc) return null;
    const { w, h } = this.paneSize();
    const m = { x, y };
    for (let k = this.items.length - 1; k >= 0; k--) {
      const it = this.items[k];
      const pts = it.p.map((pt) => this.toXY(pt, sc));
      if (pts.some((p) => !p)) continue;
      // จุดปลาย (ลากเพื่อปรับ)
      for (let i = 0; i < pts.length; i++) if (dist(m, pts[i]) <= HIT + 2 && it.type !== 'hline' && it.type !== 'vline') return { it, handle: i };
      const [a, b] = pts;
      let hit = false;
      if (it.type === 'trend') hit = distToSegment(m, a, b) <= HIT;
      else if (it.type === 'ray') hit = distToSegment(m, a, rayEnd(a, b, w, h), true) <= HIT;
      else if (it.type === 'hline') hit = Math.abs(y - a.y) <= HIT;
      else if (it.type === 'vline') hit = Math.abs(x - a.x) <= HIT;
      else if (it.type === 'rect') hit = x >= Math.min(a.x, b.x) - HIT && x <= Math.max(a.x, b.x) + HIT && y >= Math.min(a.y, b.y) - HIT && y <= Math.max(a.y, b.y) + HIT;
      else if (it.type === 'fib') {
        if (x >= Math.min(a.x, b.x) - HIT) {
          for (const lv of FIB_LEVELS) {
            const yy = this.series.priceToCoordinate(it.p[1].p + (it.p[0].p - it.p[1].p) * lv.v);
            if (yy !== null && Math.abs(y - yy) <= HIT) hit = true;
          }
        }
        if (distToSegment(m, a, b) <= HIT) hit = true;
      }
      // ส่วนที่ยืดออกของกล่อง จับได้เฉพาะเส้นขอบบน/ล่าง (กลางโซนยังลากเลื่อนกราฟได้)
      if (!hit && it.type === 'rect' && this.extend && x > Math.max(a.x, b.x)) hit = Math.abs(y - a.y) <= HIT || Math.abs(y - b.y) <= HIT;
      if (hit) return { it, handle: -1 };
    }
    return null;
  }

  // ---------- เหตุการณ์เมาส์/นิ้ว ----------
  local(e) {
    const r = this.container.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  bindEvents() {
    // โหมดวาด: canvas รับเหตุการณ์เอง
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.tool === 'cursor') return;
      e.preventDefault();
      const { x, y } = this.local(e);
      const pt = this.fromXY(x, y);
      if (!pt) return;
      if (!TWO_POINT.has(this.tool)) {
        this.add({ type: this.tool, p: [pt] });
        return;
      }
      if (!this.pending) {
        this.pending = { start: pt, cur: pt, down: { x, y }, draft: { type: this.tool, color: this.color } };
        this.canvas.setPointerCapture?.(e.pointerId);
      } else this.finish(pt);
      this.touch();
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.pending) return;
      const { x, y } = this.local(e);
      const pt = this.fromXY(x, y);
      if (pt) {
        this.pending.cur = pt;
        this.touch();
      }
    });
    this.canvas.addEventListener('pointerup', (e) => {
      if (!this.pending) return;
      const { x, y } = this.local(e);
      // ลากแล้วปล่อย = วาดเสร็จ, แตะครั้งเดียว = รอแตะจุดที่สอง
      if (dist({ x, y }, this.pending.down) > 10) {
        const pt = this.fromXY(x, y);
        if (pt) this.finish(pt);
      }
    });

    // โหมดเคอร์เซอร์: ดักก่อนกราฟ (capture) ถ้าคลิกโดนเส้น → เลือก/ลาก
    this.container.addEventListener(
      'pointerdown',
      (e) => {
        if (this.tool !== 'cursor' || e.target.closest?.('.draw-toolbar')) return;
        const { x, y } = this.local(e);
        const hit = this.hitTest(x, y);
        if (!hit) {
          if (this.selected) {
            this.selected = null;
            this.touch();
            this.onChange();
          }
          return;
        }
        e.stopPropagation();
        e.preventDefault();
        this.lockChart(true);
        this.selected = hit.it.id;
        this.color = hit.it.color || this.color;
        const start = this.fromXY(x, y, false);
        this.drag = { id: hit.it.id, handle: hit.handle, start, orig: hit.it.p.map((p) => ({ ...p })), moved: false };
        this.touch();
        this.onChange();
      },
      true,
    );
    window.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      const it = this.items.find((x) => x.id === this.drag.id);
      if (!it) return;
      const { x, y } = this.local(e);
      const cur = this.fromXY(x, y, this.drag.handle >= 0 && this.magnet);
      if (!cur || !this.drag.start) return;
      this.drag.moved = true;
      if (this.drag.handle >= 0) {
        it.p[this.drag.handle] = cur;
      } else {
        const dl = this.tToLogical(cur.t) - this.tToLogical(this.drag.start.t);
        const dp = cur.p - this.drag.start.p;
        it.p = this.drag.orig.map((p) => ({
          t: it.type === 'hline' ? p.t : this.logicalToT(this.tToLogical(p.t) + dl),
          p: it.type === 'vline' ? p.p : p.p + dp,
        }));
      }
      this.touch();
    });
    const endDrag = () => {
      if (!this.drag) return;
      if (this.drag.moved) this.save();
      this.drag = null;
      this.lockChart(false);
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    // จอสัมผัส/เมาส์ของไลบรารีกราฟฟังเหตุการณ์ touch/mouse ไม่ใช่ pointer → ต้องดักแยก ไม่งั้นลากโหนดแล้วกราฟเลื่อนตามด้วยจนเด้ง
    const guard = (e) => {
      if (this.tool !== 'cursor' || e.target.closest?.('.draw-toolbar')) return;
      const t = e.touches?.[0] || e;
      const { x, y } = this.local(t);
      if (this.hitTest(x, y)) {
        e.stopPropagation();
        if (e.cancelable) e.preventDefault();
      }
    };
    this.container.addEventListener('touchstart', guard, { capture: true, passive: false });
    this.container.addEventListener('mousedown', guard, true);
    window.addEventListener('keydown', (e) => {
      if (/input|select|textarea/i.test(document.activeElement?.tagName || '')) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && this.deleteSelected()) {
        e.preventDefault();
        this.onChange();
      }
      if (e.key === 'Escape') {
        this.selected = null;
        this.setTool('cursor');
      }
    });
  }

  /** ระหว่างลากเส้น/โหนด ปิดการเลื่อน-ซูมของกราฟชั่วคราว */
  lockChart(on) {
    try {
      if (on) {
        if (this._saved) return;
        const o = this.chart.options();
        this._saved = JSON.parse(JSON.stringify({ handleScroll: o.handleScroll, handleScale: o.handleScale }));
        this.chart.applyOptions({ handleScroll: false, handleScale: false });
      } else if (this._saved) {
        this.chart.applyOptions(this._saved);
        this._saved = null;
      }
    } catch {
      /* ignore */
    }
  }

  finish(pt) {
    const { start, draft } = this.pending;
    this.pending = null;
    this.add({ type: draft.type, p: [start, pt] });
  }

  add(obj) {
    const it = { id: newId(), color: this.color, ...obj };
    this.items.push(it);
    this.selected = it.id;
    this.save();
    this.setTool('cursor'); // วาดเสร็จกลับเป็นเคอร์เซอร์ (เหมือน TradingView)
  }
}

function line(ctx, a, b) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}
