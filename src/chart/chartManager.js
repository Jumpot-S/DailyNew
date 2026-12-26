// จัดการกราฟหลัก (แท่งเทียน + MA 6 เส้น + SMC) และกราฟย่อย (MACD / RSI / Stochastic)
import { createChart, LineStyle } from '../vendor/lightweight-charts/lightweight-charts.standalone.production.mjs';
import { baseChartOptions, palette } from './theme.js';
import { SmcOverlay } from './smcOverlay.js';
import { VolumeProfile } from './volumeProfile.js';
import { Countdown } from './countdown.js';
import { ElliottOverlay } from './elliottOverlay.js';
import { ZoneOverlay } from './zoneOverlay.js';
import { fmtPrice } from '../core/format.js';
import { MA_TYPES, PRICE_SOURCES } from '../core/config.js';
import { stopPrice, tpPrice } from '../analysis/tradeTracker.js';
import { fractalMarkers } from '../analysis/fractal.js';

export const maLabel = (m) =>
  `${MA_TYPES.find((t) => t.id === m.type)?.short || m.type}${m.period}${m.source && m.source !== 'close' ? `(${PRICE_SOURCES.find((p) => p.id === m.source)?.short || m.source})` : ''}`;

const STYLE = { solid: LineStyle.Solid, dashed: LineStyle.Dashed, dotted: LineStyle.Dotted };

export function parseLevels(str) {
  return String(str ?? '')
    .split(/[,\s]+/)
    .map(Number)
    .filter((v, i, a) => v !== null && Number.isFinite(v) && a.indexOf(v) === i)
    .slice(0, 10);
}

function setLevels(series, store, cfg) {
  store.forEach((l) => series.removePriceLine(l));
  store.length = 0;
  if (!cfg?.show) return;
  for (const v of parseLevels(cfg.values)) {
    store.push(
      series.createPriceLine({
        price: v,
        color: cfg.color || '#8b93a7',
        lineWidth: 1,
        lineStyle: STYLE[cfg.style] ?? LineStyle.Dashed,
        axisLabelVisible: true,
        axisLabelColor: 'rgba(42,47,59,0.9)',
        axisLabelTextColor: cfg.color || '#8b93a7',
        title: '',
      }),
    );
  }
}

const pt = (bars, values, i) => (values && values[i] !== null && values[i] !== undefined ? { time: bars[i].time, value: values[i] } : { time: bars[i].time });

export class ChartManager {
  constructor(els) {
    this.els = els; // { main, macd, rsi, stoch, legend }
    const p = palette();
    this.p = p;

    // ---------- กราฟหลัก ----------
    this.main = createChart(els.main, baseChartOptions());
    this.candles = this.main.addCandlestickSeries({
      upColor: p.up,
      downColor: p.down,
      borderUpColor: p.up,
      borderDownColor: p.down,
      wickUpColor: p.up,
      wickDownColor: p.down,
      priceLineColor: p.gold,
    });
    this.maSeries = Array.from({ length: 6 }, () =>
      this.main.addLineSeries({ lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }),
    );
    this.vwapSeries = this.main.addLineSeries({ lineWidth: 2, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false, visible: false, title: 'VWAP' });
    this.vp = new VolumeProfile(els.main, this.main, this.candles);
    this.countdown = new Countdown(els.main, this.main, this.candles);
    this.zones = new ZoneOverlay(els.main, this.main, this.candles);
    this.elliott = new ElliottOverlay(els.main, this.main, this.candles);
    this.overlay = new SmcOverlay(els.main, this.main, this.candles);
    this.planLines = [];

    // ---------- MACD ----------
    this.macdChart = createChart(els.macd, baseChartOptions({ showTime: false }));
    this.macdHist = this.macdChart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
    this.macdLine = this.macdChart.addLineSeries({ color: '#38bdf8', lineWidth: 1, priceLineVisible: false });
    this.macdSignal = this.macdChart.addLineSeries({ color: '#fb923c', lineWidth: 1, priceLineVisible: false });

    // ---------- RSI ----------
    this.rsiChart = createChart(els.rsi, baseChartOptions({ showTime: false }));
    this.rsiLine = this.rsiChart.addLineSeries({ color: '#a78bfa', lineWidth: 1.5, priceLineVisible: false });
    this.rsiLevels = [];

    // ---------- Stochastic ----------
    this.stochChart = createChart(els.stoch, baseChartOptions({ showTime: false }));
    this.stochK = this.stochChart.addLineSeries({ color: '#38bdf8', lineWidth: 1.5, priceLineVisible: false });
    this.stochD = this.stochChart.addLineSeries({ color: '#f472b6', lineWidth: 1, priceLineVisible: false });
    this.stochLevels = [];

    // ---------- Alligator (แยกกราฟย่อยด้านล่าง) ----------
    this.gatorChart = createChart(els.gator, baseChartOptions({ showTime: false }));
    // Alligator วางได้ 5 ที่: กราฟหลัก / MACD / RSI / Stochastic / กราฟย่อยแยก
    // บนกราฟย่อยที่ไม่ใช่ของตัวเอง จะใช้แกนราคาด้านซ้ายแยกต่างหาก (ไม่ปนกับสเกลของ indicator นั้น)
    const mk = (chart, scaleId) =>
      ['jaws', 'teeth', 'lips'].map(() =>
        chart.addLineSeries({ lineWidth: 1, priceLineVisible: false, lastValueVisible: scaleId !== 'right' || chart === this.gatorChart, crosshairMarkerVisible: false, visible: false, ...(scaleId ? { priceScaleId: scaleId } : {}) }),
      );
    this.gatorSets = {
      main: mk(this.main),
      macd: mk(this.macdChart, 'left'),
      rsi: mk(this.rsiChart, 'left'),
      stoch: mk(this.stochChart, 'left'),
      own: mk(this.gatorChart),
    };
    this.gator = this.gatorSets.own;

    for (const c of [this.rsiChart, this.stochChart, this.gatorChart]) {
      c.priceScale('right').applyOptions({ autoScale: true, scaleMargins: { top: 0.08, bottom: 0.08 } });
    }

    this.charts = [
      { chart: this.main, series: this.candles, key: 'main' },
      { chart: this.macdChart, series: this.macdLine, key: 'macd' },
      { chart: this.rsiChart, series: this.rsiLine, key: 'rsi' },
      { chart: this.stochChart, series: this.stochK, key: 'stoch' },
      { chart: this.gatorChart, series: this.gator[0], key: 'gator' },
    ];
    this.syncTimeScales();
    this.syncCrosshair();
    this.setupLegend();
  }

  /** กราฟย่อยที่ถูกซ่อน (กว้าง 0) ห้ามร่วมซิงค์ — ไม่งั้นมันส่งช่วงเริ่มต้นของตัวเอง (ซ้ายสุด) กลับมาทำให้กราฟหลักเด้งย้อนหลัง */
  _shown(c) {
    return c.key === 'main' || !this.els[c.key]?.parentElement?.classList.contains('hidden');
  }

  // ซิงค์การเลื่อน/ซูมทุกกราฟ
  syncTimeScales() {
    this._syncLock = false;
    for (const src of this.charts) {
      src.chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        // ระหว่างใส่ข้อมูลใหม่ กราฟย่อยแต่ละตัวจะส่ง range แปลกๆ ออกมา → ห้ามซิงค์ (ไม่งั้นกราฟเด้งไปซ้ายสุด)
        if (this._syncLock || this.busy || !range || !this._shown(src)) return;
        this._syncLock = true;
        try {
          for (const dst of this.charts) if (dst !== src && this._shown(dst)) dst.chart.timeScale().setVisibleLogicalRange(range);
        } finally {
          this._syncLock = false;
        }
      });
    }
  }

  syncCrosshair() {
    for (const src of this.charts) {
      src.chart.subscribeCrosshairMove((param) => {
        // ระหว่างกำลังใส่ข้อมูลใหม่ อย่าซิงค์ crosshair (กราฟย่อยอาจยังว่าง → ไลบรารีโยน "Value is null")
        if (this.busy || !this.lastData) return;
        for (const dst of this.charts) {
          if (dst === src) continue;
          if (!param.time) {
            dst.chart.clearCrosshairPosition();
            continue;
          }
          const d = this.lastData;
          const idx = d ? d.timeIndex.get(param.time) : undefined;
          let v = null;
          if (idx !== undefined) {
            if (dst.key === 'main') v = d.bars[idx].close;
            if (dst.key === 'macd') v = d.ind.macd.macd[idx];
            if (dst.key === 'rsi') v = d.ind.rsi[idx];
            if (dst.key === 'stoch') v = d.ind.stoch.k[idx];
            if (dst.key === 'gator') v = d.ind.alligator?.jaws[idx];
          }
          try {
            if (v === null || v === undefined) dst.chart.clearCrosshairPosition();
            else dst.chart.setCrosshairPosition(v, param.time, dst.series);
          } catch {
            /* กราฟย่อยยังไม่มีข้อมูลที่เวลานี้ */
          }
        }
      });
    }
  }

  setupLegend() {
    this.main.subscribeCrosshairMove((param) => {
      const d = this.lastData;
      if (!d) return;
      const idx = param.time ? d.timeIndex.get(param.time) : d.bars.length - 1;
      try {
        this.renderLegend(idx ?? d.bars.length - 1);
      } catch {
        /* ignore */
      }
    });
  }

  renderLegend(idx) {
    const d = this.lastData;
    if (!d || !this.els.legend) return;
    const b = d.bars[idx];
    if (!b) return;
    const chg = b.close - b.open;
    const cls = chg >= 0 ? 'up' : 'down';
    const mas = d.settings.ma
      .map((m, i) => (m.enabled && d.ind.ma[i] && d.ind.ma[i][idx] !== null ? `<span style="color:${m.color}">${maLabel(m)} ${fmtPrice(d.ind.ma[i][idx])}</span>` : ''))
      .filter(Boolean)
      .join('');
    const al = d.settings.alligator;
    const gator = al?.enabled && al.placement === 'main' && d.ind.alligator
      ? ['jaws', 'teeth', 'lips'].map((k) => (d.ind.alligator[k][idx] != null ? `<span style="color:${al[k].color}">${k[0].toUpperCase() + k.slice(1)} ${fmtPrice(d.ind.alligator[k][idx])}</span>` : '')).join('')
      : '';
    this.els.legend.innerHTML = `
      <div class="lg-ohlc">
        <span>O <b class="${cls}">${fmtPrice(b.open)}</b></span>
        <span>H <b class="${cls}">${fmtPrice(b.high)}</b></span>
        <span>L <b class="${cls}">${fmtPrice(b.low)}</b></span>
        <span>C <b class="${cls}">${fmtPrice(b.close)}</b></span>
      </div>
      <div class="lg-ma">${mas}${gator}</div>`;
  }

  applyLayout(settings) {
    // เปิด/ปิดเส้นแต่ละเส้นใน MACD และ Stochastic + สี
    const ml = settings.macd.lines || {};
    this.macdLine.applyOptions({ visible: ml.macd !== false, color: ml.macdColor || '#38bdf8' });
    this.macdSignal.applyOptions({ visible: ml.signal !== false, color: ml.signalColor || '#fb923c' });
    this.macdHist.applyOptions({ visible: ml.hist !== false });
    const sl = settings.stoch.lines || {};
    this.stochK.applyOptions({ visible: sl.k !== false, color: sl.kColor || '#38bdf8' });
    this.stochD.applyOptions({ visible: sl.d !== false, color: sl.dColor || '#f472b6' });

    const al = settings.alligator;
    const place = al?.enabled ? al.placement || 'own' : null;
    const show = { macd: settings.macd.enabled, rsi: settings.rsi.enabled, stoch: settings.stoch.enabled, gator: place === 'own' };
    for (const k of ['macd', 'rsi', 'stoch', 'gator']) this.els[k].parentElement.classList.toggle('hidden', !show[k]);
    const visible = ['main', ...['macd', 'rsi', 'stoch', 'gator'].filter((k) => show[k])];
    const lastKey = visible[visible.length - 1];
    for (const c of this.charts) c.chart.timeScale().applyOptions({ visible: c.key === lastKey });

    this.vwapSeries.applyOptions({ visible: !!settings.vwap?.enabled, color: settings.vwap?.color || '#2563eb', lineWidth: settings.vwap?.width || 2 });
    for (const [pl, set] of Object.entries(this.gatorSets)) {
      ['jaws', 'teeth', 'lips'].forEach((k, i) => set[i].applyOptions({ visible: place === pl, color: al?.[k]?.color, lineWidth: al?.width || 1 }));
    }
    // แกนซ้ายแสดงเฉพาะกราฟย่อยที่มี Alligator ซ้อนอยู่
    for (const [key, ch] of [['macd', this.macdChart], ['rsi', this.rsiChart], ['stoch', this.stochChart]]) {
      ch.applyOptions({ leftPriceScale: { visible: place === key, borderVisible: false } });
    }
    settings.ma.forEach((m, i) => {
      this.maSeries[i].applyOptions({ color: m.color, lineWidth: m.width || 1, visible: !!m.enabled, title: '' });
    });

    // เส้น Levels ของ MACD / RSI / Stochastic (ตั้งค่าได้)
    this.macdLevels = this.macdLevels || [];
    setLevels(this.macdLine, this.macdLevels, settings.macd.levels);
    setLevels(this.rsiLine, this.rsiLevels, settings.rsi.levels);
    setLevels(this.stochK, this.stochLevels, settings.stoch.levels);
  }

  // ใส่ข้อมูลทั้งหมด — ถ้าไลบรารีวาดพลาด (เช่นตอนหน้าต่างเพิ่งเปิด) จะลองใหม่อัตโนมัติ ไม่ให้แอปค้าง
  setData(payload, opts = {}) {
    // จำตำแหน่งที่ผู้ใช้เลื่อนดูอยู่ แล้วคืนให้หลังใส่ข้อมูล (ไม่ให้กราฟเด้งกลับ)
    const keep = !opts.fit && this.lastData ? this._captureView(payload.bars) : null;
    this.busy = true;
    try {
      this._setData(payload, opts);
      this.renderErrors = 0;
      if (keep) this._pendingView = keep;
    } catch (e) {
      console.error('[chart] setData failed, retrying', e);
      this.renderErrors = (this.renderErrors || 0) + 1;
      if (this.renderErrors <= 5) setTimeout(() => this.setData(payload, opts), 200 * this.renderErrors);
    } finally {
      this.busy = false;
    }
    try {
      if (opts.fit) this.goToLatest();
      else if (this._pendingView) this.main.timeScale().setVisibleLogicalRange(this._pendingView);
      this._pendingView = null;
      this._forceSync();
    } catch (e) {
      console.warn('[chart] restore view failed', e);
    }
  }

  /** ให้ทุกกราฟย่อยใช้ช่วงเดียวกับกราฟหลัก (main เป็นตัวตั้งเสมอ) */
  _forceSync() {
    const r = this.main.timeScale().getVisibleLogicalRange();
    if (!r) return;
    this._syncLock = true;
    try {
      for (const c of this.charts) if (c.chart !== this.main && this._shown(c)) c.chart.timeScale().setVisibleLogicalRange(r);
    } finally {
      this._syncLock = false;
    }
  }

  /** คำนวณช่วงที่กำลังดูอยู่ ให้ตรงกับดัชนีใหม่ของข้อมูลชุดใหม่ (กรณีแท่งเก่าสุดถูกตัดทิ้ง/มีแท่งใหม่) */
  _captureView(newBars) {
    const range = this.main.timeScale().getVisibleLogicalRange();
    const old = this.lastData.bars;
    if (!range || !old.length || !newBars.length) return null;
    const atEdge = range.to >= old.length - 2; // กำลังดูแท่งล่าสุดอยู่ → ให้ตามแท่งใหม่
    let delta;
    if (atEdge) delta = newBars.length - old.length;
    else {
      const idxNew = new Map(newBars.map((b, i) => [b.time, i]));
      if (idxNew.has(old[0].time)) delta = idxNew.get(old[0].time);
      else {
        const k = old.findIndex((b) => b.time === newBars[0].time);
        delta = k >= 0 ? -k : 0;
      }
    }
    return { from: range.from + delta, to: range.to + delta };
  }

  _setData({ bars, ind, smc, settings }, { fit = false } = {}) {
    const timeIndex = new Map(bars.map((b, i) => [b.time, i]));
    this.lastData = { bars, ind, smc, settings, timeIndex };
    this.applyLayout(settings);

    const digits = bars[bars.length - 1].close < 10 ? 4 : 2;
    this.candles.applyOptions({ priceFormat: { type: 'price', precision: digits, minMove: 1 / 10 ** digits } });
    this.candles.setData(bars.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));

    settings.ma.forEach((m, i) => {
      this.maSeries[i].setData(bars.map((_, j) => pt(bars, m.enabled ? ind.ma[i] : null, j)));
    });

    const place = settings.alligator?.enabled ? settings.alligator.placement || 'own' : null;
    for (const set of Object.values(this.gatorSets)) {
      ['jaws', 'teeth', 'lips'].forEach((k, n) => set[n].setData(bars.map((_, j) => pt(bars, place ? ind.alligator?.[k] : null, j))));
    }
    this.macdLine.setData(bars.map((_, i) => pt(bars, ind.macd.macd, i)));
    this.macdSignal.setData(bars.map((_, i) => pt(bars, ind.macd.signal, i)));
    this.macdHist.setData(bars.map((_, i) => this.histPoint(bars, ind.macd.hist, i)));
    this.rsiLine.setData(bars.map((_, i) => pt(bars, ind.rsi, i)));
    this.stochK.setData(bars.map((_, i) => pt(bars, ind.stoch.k, i)));
    this.stochD.setData(bars.map((_, i) => pt(bars, ind.stoch.d, i)));

    this.vwapSeries.setData(bars.map((_, i) => pt(bars, ind.vwap, i)));
    this.candles.setMarkers(settings.fractal?.enabled ? fractalMarkers(bars) : []);
    this.vp.set(bars, settings.volumeProfile);
    this.countdown.set(bars, settings.timeframe, settings.countdown);
    this.elliott.set(bars, settings.elliott, true);
    this.zones.set(bars, settings.zones, true);
    this.overlay.set(smc, settings.smc, bars.length);
    this.renderLegend(bars.length - 1);
  }

  histPoint(bars, hist, i) {
    const v = hist[i];
    if (v === null || v === undefined) return { time: bars[i].time };
    const prev = hist[i - 1] ?? 0;
    const color = v >= 0 ? (v >= prev ? 'rgba(34,197,94,0.85)' : 'rgba(34,197,94,0.4)') : v <= prev ? 'rgba(239,68,68,0.85)' : 'rgba(239,68,68,0.4)';
    return { time: bars[i].time, value: v, color };
  }

  // อัปเดตเฉพาะแท่งล่าสุด (ระหว่าง tick)
  updateLast(payload) {
    if (this.busy) return;
    try {
      this._updateLast(payload);
    } catch (e) {
      console.error('[chart] update failed, full redraw', e);
      this.setData(payload);
    }
  }

  _updateLast({ bars, ind, smc, settings }) {
    const timeIndex = this.lastData?.timeIndex || new Map();
    const i = bars.length - 1;
    timeIndex.set(bars[i].time, i);
    this.lastData = { bars, ind, smc: smc || this.lastData?.smc, settings, timeIndex };
    const b = bars[i];
    this.candles.update({ time: b.time, open: b.open, high: b.high, low: b.low, close: b.close });
    settings.ma.forEach((m, k) => this.maSeries[k].update(pt(bars, m.enabled ? ind.ma[k] : null, i)));
    const place = settings.alligator?.enabled ? settings.alligator.placement || 'own' : null;
    for (const set of Object.values(this.gatorSets)) ['jaws', 'teeth', 'lips'].forEach((k, n) => set[n].update(pt(bars, place ? ind.alligator?.[k] : null, i)));
    this.macdLine.update(pt(bars, ind.macd.macd, i));
    this.macdSignal.update(pt(bars, ind.macd.signal, i));
    this.macdHist.update(this.histPoint(bars, ind.macd.hist, i));
    this.rsiLine.update(pt(bars, ind.rsi, i));
    this.stochK.update(pt(bars, ind.stoch.k, i));
    this.stochD.update(pt(bars, ind.stoch.d, i));
    this.vwapSeries.update(pt(bars, ind.vwap, i));
    this.vp.set(bars, settings.volumeProfile);
    this.countdown.set(bars, settings.timeframe, settings.countdown);
    this.elliott.set(bars, settings.elliott, false);
    this.zones.set(bars, settings.zones, false);
    if (smc) this.overlay.set(smc, settings.smc, bars.length);
    this.renderLegend(i);
  }

  /** วาดเส้นไม้ปัจจุบัน: Entry · Stop (SL / กันทุน / Trailing) · TP ขั้นบันได */
  setPlan(trade, opts = {}) {
    this.planLines.forEach((l) => this.candles.removePriceLine(l));
    this.planLines = [];
    if (!trade || !opts.showLines) return;
    const d = trade.entry < 10 ? 4 : 2;
    const add = (price, color, title, style = LineStyle.Dotted, width = 1) =>
      this.planLines.push(this.candles.createPriceLine({ price, color, title, lineWidth: width, lineStyle: style, axisLabelVisible: true }));
    const tp = (n) => tpPrice(trade, n);
    if (opts.showEntry) add(trade.entry, '#e8b84a', `${trade.dir > 0 ? 'BUY' : 'SELL'} Entry`, LineStyle.Dashed, 2);
    if (opts.showTP) {
      const upto = trade.tps ? trade.tps.length : Math.max(3, trade.reached + 2);
      for (let n = 1; n <= upto; n++) {
        if (n < trade.reached) continue; // ขั้นที่ผ่านไปแล้วและไม่ใช่ Stop ปัจจุบัน → ไม่ต้องรก
        const hit = n <= trade.reached;
        const next = n === trade.reached + 1;
        add(tp(n), hit ? 'rgba(34,197,94,.55)' : '#22c55e', hit ? `TP${n} ✓` : `TP${n}`, next ? LineStyle.Solid : LineStyle.Dotted, next ? 2 : 1);
      }
    }
    if (opts.showSL) {
      if (trade.reached === 0) add(trade.sl, '#ef4444', `SL ${Math.abs(trade.entry - trade.sl).toFixed(d)}`, LineStyle.Solid, 2);
      else add(stopPrice(trade), '#f97316', trade.reached === 1 ? 'Stop +10%' : `Stop @TP${trade.reached - 1}`, LineStyle.Solid, 2);
    }
  }

  // เปิด auto-scale แกนราคาทุกกราฟอีกครั้ง (ถ้าผู้ใช้เคยลาก/ซูมแกนราคา auto-scale จะถูกปิด
  // ทำให้เปลี่ยนสินทรัพย์ที่ราคาต่างกันมาก เช่น ทอง → BTC แล้วแท่งเทียนหลุดจอ)
  resetPriceScales() {
    for (const c of this.charts) c.chart.priceScale('right').applyOptions({ autoScale: true });
  }

  goToLatest() {
    const n = this.lastData?.bars.length || 0;
    this.resetPriceScales();
    this.main.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 150), to: n + 8 });
  }

  // ล้างกราฟระหว่างโหลดสินทรัพย์ใหม่ (ไม่ให้เห็นกราฟเก่าค้าง)
  clear() {
    this.lastData = null;
    this.setPlan(null);
    this.candles.setData([]);
    this.maSeries.forEach((s) => s.setData([]));
    Object.values(this.gatorSets).forEach((set) => set.forEach((s) => s.setData([])));
    [this.macdLine, this.macdSignal, this.macdHist, this.rsiLine, this.stochK, this.stochD].forEach((s) => s.setData([]));
    this.overlay.set(null, null, 0);
    this.vp.set([], null);
    this.countdown.set([], '1h', false);
    this.elliott.set([], null, true);
    this.zones.set([], null, true);
    this.vwapSeries.setData([]);
    if (this.els.legend) this.els.legend.innerHTML = '';
    this.resetPriceScales();
  }
}
