// แผงสรุปสัญญาณ Buy / Sell
import { VERDICT_TEXT } from '../analysis/signal.js';
import { fmtPrice, escapeHtml } from '../core/format.js';
import { SYMBOLS, TIMEFRAMES } from '../core/config.js';

export function renderSignal(el, { signal, settings, news, smc, onTogglePlan }) {
  if (!signal) {
    el.innerHTML = '<div class="empty">กำลังคำนวณสัญญาณ…</div>';
    return;
  }
  const v = VERDICT_TEXT[signal.verdict];
  const sym = SYMBOLS.find((s) => s.id === settings.symbol)?.label || settings.symbol;
  const tf = TIMEFRAMES.find((t) => t.id === settings.timeframe)?.label || settings.timeframe;
  const pos = ((signal.score + 100) / 200) * 100;
  const d = signal.plan && signal.plan.entry < 10 ? 4 : 2;

  const parts = signal.parts
    .map((p) => {
      const w = Math.abs(p.score) * 50;
      const color = p.score >= 0 ? 'var(--up)' : 'var(--down)';
      const style = p.score >= 0 ? `left:50%;width:${w}%;background:${color}` : `right:50%;width:${w}%;background:${color}`;
      return `<li>
        <span class="part-name">${escapeHtml(p.label)}</span>
        <span class="part-bar" title="${(p.score * 100).toFixed(0)}"><i style="${style}"></i></span>
        <span class="part-detail">${escapeHtml(p.detail)}</span>
      </li>`;
    })
    .join('');

  const plan = signal.plan
    ? `<div class="plan-head"><span>แผนเทรด (ATR + Order Block)</span>
        <label class="switch sm"><input type="checkbox" id="togglePlan" ${settings.plan.showLines ? 'checked' : ''}/> เส้น TP/SL บนกราฟ</label></div>
      <div class="plan">
        <div><span>${signal.plan.dir > 0 ? 'Buy' : 'Sell'} @</span><b>${fmtPrice(signal.plan.entry, d)}</b></div>
        <div><span>SL</span><b class="down">${fmtPrice(signal.plan.sl, d)}</b></div>
        <div><span>TP1 1:1.5</span><b class="up">${fmtPrice(signal.plan.tp1, d)}</b></div>
        <div><span>TP2 1:3</span><b class="up">${fmtPrice(signal.plan.tp2, d)}</b></div>
      </div>`
    : '';

  const trendTxt = smc?.trend > 0 ? 'โครงสร้างขาขึ้น' : smc?.trend < 0 ? 'โครงสร้างขาลง' : 'ยังไม่ชัด';

  el.innerHTML = `
    <div class="panel-head"><h2>สรุปสัญญาณ</h2><small>${escapeHtml(sym)} · ${tf}</small></div>
    <div class="verdict ${v.cls}">
      <div class="verdict-label">${v.th}</div>
      <div class="verdict-score">${signal.score > 0 ? '+' : ''}${signal.score}</div>
      <div class="verdict-sub">${trendTxt} · คะแนนรวมจาก ${signal.parts.length} ปัจจัย</div>
      <div class="meter"><i style="left:${pos}%"></i></div>
      <div class="meter-scale"><span>SELL แรง</span><span>SELL</span><span>รอ</span><span>BUY</span><span>BUY แรง</span></div>
    </div>
    ${news?.warning ? `<div class="alert">⚠ ${escapeHtml(news.warning)}</div>` : ''}
    ${plan}
    <ul class="parts">${parts}</ul>
    <p class="disclaimer" data-x>สัญญาณคำนวณอัตโนมัติจาก indicator และข่าว ใช้ประกอบการตัดสินใจเท่านั้น ไม่ใช่คำแนะนำการลงทุน ควรบริหารความเสี่ยงทุกครั้ง</p>`;
  el.querySelector('#togglePlan')?.addEventListener('change', (e) => onTogglePlan?.(e.target.checked));
}
