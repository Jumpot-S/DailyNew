// ธีมสีของกราฟ (อ่านค่าจาก CSS variables เพื่อให้สอดคล้องกับ UI)
import { CrosshairMode, LineStyle } from '../vendor/lightweight-charts/lightweight-charts.standalone.production.mjs';

const css = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

export function palette() {
  return {
    bg: css('--chart-bg', '#0d0f14'),
    grid: css('--chart-grid', 'rgba(255,255,255,0.04)'),
    text: css('--text-dim', '#8b93a7'),
    border: css('--line', '#1f2430'),
    up: css('--up', '#22c55e'),
    down: css('--down', '#ef4444'),
    gold: css('--gold', '#e8b84a'),
  };
}

export function baseChartOptions({ showTime = true } = {}) {
  const p = palette();
  return {
    autoSize: true,
    layout: {
      background: { color: p.bg },
      textColor: p.text,
      fontFamily: "'JetBrains Mono', ui-monospace, monospace",
      fontSize: 11,
      attributionLogo: false,
    },
    grid: {
      vertLines: { color: p.grid },
      horzLines: { color: p.grid },
    },
    crosshair: {
      mode: CrosshairMode.Normal,
      vertLine: { color: 'rgba(232,184,74,0.4)', style: LineStyle.Dashed, labelBackgroundColor: '#2a2f3b' },
      horzLine: { color: 'rgba(232,184,74,0.4)', style: LineStyle.Dashed, labelBackgroundColor: '#2a2f3b' },
    },
    rightPriceScale: { borderColor: p.border, minimumWidth: 72 },
    timeScale: {
      borderColor: p.border,
      timeVisible: true,
      secondsVisible: false,
      visible: showTime,
      rightOffset: 8,
    },
    handleScale: { axisPressedMouseMove: { time: true, price: true } },
  };
}
