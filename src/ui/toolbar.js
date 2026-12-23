// แถบเครื่องมือด้านบน: เลือกสินทรัพย์, timeframe, ราคา, สถานะ
import { SYMBOLS, TIMEFRAMES } from '../core/config.js';
import { fmtPrice, fmtPct } from '../core/format.js';

/** ให้ปุ่มกรอบเวลาตรงกับการตั้งค่า (เช่นตอน Setup เปลี่ยนกรอบเวลาให้) */
export const markTf = (id) => document.querySelectorAll('#tfGroup .tf-btn').forEach((b) => b.classList.toggle('active', b.dataset.tf === id));

export function initToolbar({ settings, onSymbol, onTimeframe, onRefresh, onLatest, onSettings }) {
  const sel = document.getElementById('symbolSelect');
  const groups = [...new Set(SYMBOLS.map((s) => s.group))];
  sel.innerHTML = groups
    .map((g) => `<optgroup label="${g}">${SYMBOLS.filter((s) => s.group === g).map((s) => `<option value="${s.id}">${s.label}</option>`).join('')}</optgroup>`)
    .join('');
  sel.value = settings.symbol;
  sel.addEventListener('change', () => onSymbol(sel.value));

  const tf = document.getElementById('tfGroup');
  tf.innerHTML = TIMEFRAMES.map((t) => `<button class="tf-btn" role="tab" data-tf="${t.id}">${t.label}</button>`).join('');
  markTf(settings.timeframe);
  tf.addEventListener('click', (e) => {
    const b = e.target.closest('.tf-btn');
    if (!b) return;
    markTf(b.dataset.tf);
    onTimeframe(b.dataset.tf);
  });

  document.getElementById('btnRefresh').addEventListener('click', onRefresh);
  document.getElementById('btnLatest').addEventListener('click', onLatest);
  document.getElementById('btnSettings').addEventListener('click', onSettings);
}

let lastPrice = null;
export function updateTicker(bars) {
  const el = document.getElementById('tickerPrice');
  const chgEl = document.getElementById('tickerChg');
  if (!bars?.length) return;
  const last = bars[bars.length - 1];
  // % เปลี่ยนแปลงเทียบราคาเมื่อ ~24 ชม.ก่อน
  const dayAgo = last.ts - 86400000;
  const ref = bars.find((b) => b.ts >= dayAgo) || bars[0];
  const pct = ((last.close - ref.open) / ref.open) * 100;
  const digits = last.close < 10 ? 4 : 2;
  el.textContent = fmtPrice(last.close, digits);
  if (lastPrice !== null && last.close !== lastPrice) {
    el.style.color = last.close > lastPrice ? 'var(--up)' : 'var(--down)';
    clearTimeout(updateTicker.t);
    updateTicker.t = setTimeout(() => (el.style.color = ''), 600);
  }
  lastPrice = last.close;
  chgEl.textContent = `${fmtPct(pct)} 24h`;
  chgEl.className = `ticker-chg ${pct >= 0 ? 'up' : 'down'}`;
  document.title = `${fmtPrice(last.close, digits)} · Gold Signal Chart`;
}

export function resetTicker() {
  lastPrice = null;
}

export function setStatus(state, text) {
  const el = document.getElementById('status');
  el.className = `status ${state}`;
  el.querySelector('span').textContent = text;
  el.title = text;
}
