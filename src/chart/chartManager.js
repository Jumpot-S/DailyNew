// จัดการกราฟหลัก (แท่งเทียน + MA 6 เส้น + SMC) และกราฟย่อย (MACD / RSI / Stochastic)
import { createChart, LineStyle } from '../vendor/lightweight-charts/lightweight-charts.standalone.production.mjs';
import { baseChartOptions, palette } from './theme.js';
import { SmcOverlay } from './smcOverlay.js';
import { fmtPrice } from '../core/format.js';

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

    for (const c of [this.rsiChart, this.stochChart]) {
      c.priceScale('right').applyOptions({ autoScale: true, scaleMargins: { top: 0.08, bottom: 0.08 } });
    }

    this.charts = [
      { chart: this.main, series: this.candles, key: 'main' },
      { chart: this.macdChart, series: this.macdLine, key: 'macd' },
      { chart: this.rsiChart, series: this.rsiLine, key: 'rsi' },
      { chart: this.stochChart, series: this.stochK, key: 'stoch' },
    ];
    this.syncTimeScales();
    this.syncCrosshair();
    this.setupLegend();
  }

  // ซิงค์การเลื่อน/ซูมทุกกราฟ
  syncTimeScales() {
    let lock = false;
    for (const src of this.charts) {
      src.chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (lock || !range) return;
        lock = true;
        for (const dst of this.charts) if (dst !== src) dst.chart.timeScale().setVisibleLogicalRange(range);
        lock = false;
      });
    }
  }

  syncCrosshair() {
    for (const src of this.charts) {
      src.chart.subscribeCrosshairMove((param) => {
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
          }
          if (v === null || v === undefined) dst.chart.clearCrosshairPosition();
          else dst.chart.setCrosshairPosition(v, param.time, dst.series);
        }
      });
    }
  }

  setupLegend() {
    this.main.subscribeCrosshairMove((param) => {
      const d = this.lastData;
      if (!d) return;
      const idx = param.time ? d.timeIndex.get(param.time) : d.bars.length - 1;
      this.renderLegend(idx ?? d.bars.length - 1);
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
      .map((m, i) => (m.enabled && d.ind.ma[i] && d.ind.ma[i][idx] !== null ? `<span style="color:${m.color}">${m.type}${m.period} ${fmtPrice(d.ind.ma[i][idx])}</span>` : ''))
      .filter(Boolean)
      .join('');
    this.els.legend.innerHTML = `
      <div class="lg-ohlc">
        <span>O <b class="${cls}">${fmtPrice(b.open)}</b></span>
        <span>H <b class="${cls}">${fmtPrice(b.high)}</b></span>
        <span>L <b class="${cls}">${fmtPrice(b.low)}</b></span>
        <span>C <b class="${cls}">${fmtPrice(b.close)}</b></span>
      </div>
      <div class="lg-ma">${mas}</div>`;
  }

  applyLayout(settings) {
    const show = { macd: settings.macd.enabled, rsi: settings.rsi.enabled, stoch: settings.stoch.enabled };
    for (const k of ['macd', 'rsi', 'stoch']) this.els[k].parentElement.classList.toggle('hidden', !show[k]);
    const visible = ['main', ...['macd', 'rsi', 'stoch'].filter((k) => show[k])];
    const lastKey = visible[visible.length - 1];
    for (const c of this.charts) c.chart.timeScale().applyOptions({ visible: c.key === lastKey });

    settings.ma.forEach((m, i) => {
      this.maSeries[i].applyOptions({ color: m.color, lineWidth: m.width || 1, visible: !!m.enabled, title: '' });
    });

    // เส้นระดับ RSI / Stochastic
    const setLevels = (series, store, levels) => {
      store.forEach((l) => series.removePriceLine(l));
      store.length = 0;
      for (const v of levels) {
        store.push(series.createPriceLine({ price: v, color: 'rgba(139,147,167,0.45)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false }));
      }
    };
    setLevels(this.rsiLine, this.rsiLevels, [settings.rsi.overbought, 50, settings.rsi.oversold]);
    setLevels(this.stochK, this.stochLevels, [settings.stoch.overbought, settings.stoch.oversold]);
  }

  setData({ bars, ind, smc, settings }, { fit = false } = {}) {
    const timeIndex = new Map(bars.map((b, i) => [b.time, i]));
    this.lastData = { bars, ind, smc, settings, timeIndex };
    this.applyLayout(settings);

    const digits = bars[bars.length - 1].close < 10 ? 4 : 2;
    this.candles.applyOptions({ priceFormat: { type: 'price', precision: digits, minMove: 1 / 10 ** digits } });
    this.candles.setData(bars.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));

    settings.ma.forEach((m, i) => {
      this.maSeries[i].setData(bars.map((_, j) => pt(bars, m.enabled ? ind.ma[i] : null, j)));
    });

    this.macdLine.setData(bars.map((_, i) => pt(bars, ind.macd.macd, i)));
    this.macdSignal.setData(bars.map((_, i) => pt(bars, ind.macd.signal, i)));
    this.macdHist.setData(bars.map((_, i) => this.histPoint(bars, ind.macd.hist, i)));
    this.rsiLine.setData(bars.map((_, i) => pt(bars, ind.rsi, i)));
    this.stochK.setData(bars.map((_, i) => pt(bars, ind.stoch.k, i)));
    this.stochD.setData(bars.map((_, i) => pt(bars, ind.stoch.d, i)));

    this.overlay.set(smc, settings.smc, bars.length);
    if (fit) {
      const n = bars.length;
      this.main.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 150), to: n + 8 });
    }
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
  updateLast({ bars, ind, smc, settings }) {
    const timeIndex = this.lastData?.timeIndex || new Map();
    const i = bars.length - 1;
    timeIndex.set(bars[i].time, i);
    this.lastData = { bars, ind, smc: smc || this.lastData?.smc, settings, timeIndex };
    const b = bars[i];
    this.candles.update({ time: b.time, open: b.open, high: b.high, low: b.low, close: b.close });
    settings.ma.forEach((m, k) => this.maSeries[k].update(pt(bars, m.enabled ? ind.ma[k] : null, i)));
    this.macdLine.update(pt(bars, ind.macd.macd, i));
    this.macdSignal.update(pt(bars, ind.macd.signal, i));
    this.macdHist.update(this.histPoint(bars, ind.macd.hist, i));
    this.rsiLine.update(pt(bars, ind.rsi, i));
    this.stochK.update(pt(bars, ind.stoch.k, i));
    this.stochD.update(pt(bars, ind.stoch.d, i));
    if (smc) this.overlay.set(smc, settings.smc, bars.length);
    this.renderLegend(i);
  }

  setPlan(plan) {
    this.planLines.forEach((l) => this.candles.removePriceLine(l));
    this.planLines = [];
    if (!plan) return;
    const add = (price, color, title, style = LineStyle.Dotted) =>
      this.planLines.push(this.candles.createPriceLine({ price, color, title, lineWidth: 1, lineStyle: style, axisLabelVisible: true }));
    add(plan.sl, '#ef4444', 'SL');
    add(plan.tp1, '#22c55e', 'TP1');
    add(plan.tp2, '#22c55e', 'TP2');
  }

  goToLatest() {
    const n = this.lastData?.bars.length || 0;
    this.main.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 150), to: n + 8 });
  }
}
