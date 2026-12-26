// แผงสรุปสัญญาณ Buy / Sell
import { VERDICT_TEXT } from '../analysis/signal.js';
import { stopPrice, tpPrice } from '../analysis/tradeTracker.js';
import { fmtPrice, escapeHtml, fmtDateTime } from '../core/format.js';
import { SYMBOLS, TIMEFRAMES } from '../core/config.js';

export function renderSignal(el, { signal, settings, news, smc, trade, setup, history = [], price, onTogglePlan, onResetTrade }) {
  if (!signal) {
    el.innerHTML = '<div class="empty">กำลังคำนวณสัญญาณ…</div>';
    return;
  }
  const v = VERDICT_TEXT[signal.verdict];
  const sym = SYMBOLS.find((s) => s.id === settings.symbol)?.label || settings.symbol;
  const tf = TIMEFRAMES.find((t) => t.id === settings.timeframe)?.label || settings.timeframe;
  const pos = ((signal.score + 100) / 200) * 100;
  const d = (trade?.entry ?? price ?? 100) < 10 ? 4 : 2;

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

  const plan = renderTrade({ trade, history, price, d, settings, verdict: signal.verdict });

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
    ${renderSetup(setup, trade)}
    ${plan}
    <ul class="parts">${parts}</ul>
    <p class="disclaimer" data-x>สัญญาณคำนวณอัตโนมัติจาก indicator และข่าว ใช้ประกอบการตัดสินใจเท่านั้น ไม่ใช่คำแนะนำการลงทุน ควรบริหารความเสี่ยงทุกครั้ง</p>`;
  el.querySelector('#togglePlan')?.addEventListener('change', (e) => onTogglePlan?.(e.target.checked));
  // ปุ่มสลับกรอบเวลาในการ์ด Setup → กดปุ่มเดียวกับแถบด้านบน
  el.querySelectorAll('[data-gotf]').forEach((x) => x.addEventListener('click', () => document.querySelector(`#tfGroup [data-tf="${x.dataset.gotf}"]`)?.click()));
  el.querySelector('.trade-hist')?.addEventListener('toggle', (e) => (histOpen = e.currentTarget.open));
  el.querySelector('#resetTrade')?.addEventListener('click', () => {
    if (confirm('ยกเลิกไม้นี้ แล้วรอสัญญาณ Buy/Sell รอบใหม่?')) onResetTrade?.();
  });
}

// จำสถานะ เปิด/ปิด ของ "ไม้ที่ปิดแล้ว" เพราะแผงนี้ถูกวาดใหม่ทุกครั้งที่ราคาขยับ
let histOpen = false;

// ---------- การ์ดไม้ปัจจุบัน ----------
function renderTrade({ trade, history, price, d, settings, verdict }) {
  const head = (title) => `<div class="plan-head"><span>${title}</span>
      <label class="switch sm"><input type="checkbox" id="togglePlan" ${settings.plan.showLines ? 'checked' : ''}/> เส้นบนกราฟ</label></div>`;
  const hist = renderHistory(history, d);

  if (!trade) {
    const last = history[0];
    const vDir = verdict === 'NEUTRAL' ? 0 : verdict.includes('BUY') ? 1 : -1;
    let msg = 'รอสัญญาณ BUY / SELL เพื่อเปิดไม้ใหม่';
    if (last && vDir !== 0 && vDir === last.dir) msg = `ปิดไม้ ${last.dir > 0 ? 'BUY' : 'SELL'} ไปแล้ว · รอสัญญาณรอบใหม่ (ให้สัญญาณกลับเป็น "รอ" หรือกลับทิศก่อน)`;
    const lastCard = last
      ? `<div class="trade-last ${last.r > 0 ? 'win' : last.r < 0 ? 'loss' : ''}">
          <div class="trade-top"><span class="trade-dir">${last.dir > 0 ? 'BUY' : 'SELL'} ปิดแล้ว</span><b class="${last.r >= 0 ? 'up' : 'down'}">${last.r >= 0 ? '+' : ''}${last.r.toFixed(2)}R</b></div>
          <div class="trade-status">${resultText(last)}</div>
          <div class="trade-status">Entry ${fmtPrice(last.entry, d)} → ออกที่ ${fmtPrice(last.exit, d)}${last.reached ? ` · สูงสุดถึง TP${last.reached}` : ''}</div>
        </div>`
      : '';
    return `${head('ไม้ล่าสุด')}${lastCard}<div class="trade-card idle"><div class="trade-status">⏳ ${msg}</div></div>${hist}`;
  }

  const t = trade;
  const isBuy = t.dir > 0;
  const tp = (n) => tpPrice(t, n);
  const stop = stopPrice(t);
  const pnl = price != null ? (price - t.entry) * t.dir : 0;
  const pnlR = pnl / t.risk;
  const stopTxt = t.reached === 0 ? 'SL' : t.reached === 1 ? 'Stop (กันทุน +10%)' : `Stop (ล็อก TP${t.reached - 1})`;
  const status =
    t.reached === 0
      ? 'เปิดไม้แล้ว · รอถึง TP1'
      : `ถึง TP${t.reached} แล้ว ✓ · เลื่อน Stop มาที่ ${t.reached === 1 ? 'Entry +10% ไปทาง TP1' : 'TP' + (t.reached - 1)} · ลุ้น TP${t.reached + 1}`;
  const steps = Array.from({ length: t.tps ? t.tps.length : Math.max(3, t.reached + 2) }, (_, i) => i + 1)
    .map((n) => `<div class="tp-step ${n <= t.reached ? 'hit' : n === t.reached + 1 ? 'next' : ''}"><span>TP${n}${n <= t.reached ? ' ✓' : ''}</span><b>${fmtPrice(tp(n), d)}</b></div>`)
    .join('');
  return `${head('ไม้ล่าสุด (ติดตามอัตโนมัติ)')}
    <div class="trade-card ${isBuy ? 'buy' : 'sell'}">
      <div class="trade-top">
        <span class="trade-dir">${isBuy ? 'BUY' : 'SELL'}${t.strong ? ' แรง' : ''}</span>
        <span class="trade-pnl ${pnl >= 0 ? 'up' : 'down'}">${pnl >= 0 ? '+' : ''}${fmtPrice(pnl, d)} (${pnlR >= 0 ? '+' : ''}${pnlR.toFixed(2)}R)</span>
      </div>
      <div class="trade-status">${status}</div>
      <div class="plan">
        <div><span>Entry</span><b>${fmtPrice(t.entry, d)}</b></div>
        <div><span>${stopTxt}</span><b class="${t.reached ? 'warn' : 'down'}">${fmtPrice(stop, d)}</b></div>
        <div><span>ความเสี่ยง</span><b>${fmtPrice(t.risk, d)}</b></div>
        <div><span>เข้าเมื่อ</span><b class="small">${fmtDateTime(t.openWall)}</b></div>
      </div>
      <div class="tp-ladder">${steps}</div>
      <div class="trade-foot"><small>SL: ${t.slBy || '—'} · ${t.tps ? `TP: ${t.tpBy}` : `TP ห่างขั้นละ ${fmtPrice(t.step, d)} (${t.tpBy || '—'})`} · ย้อนกลับ 1 ขั้น = ปิดไม้</small>
        <button class="link-btn" id="resetTrade" type="button">ยกเลิกไม้</button></div>
    </div>${hist}`;
}

const resultText = (h) =>
  h.cut ? '✂ ปิดสวน EMA100 → ตัดไม้' : h.final ? `🎯 ถึง TP${h.reached} (เป้าสุดท้าย)` : h.reached === 0 ? '❌ โดน SL' : h.reached === 1 ? '🛡 ถึง TP1 → โดน Stop (กันทุน +10%)' : `✅ ถึง TP${h.reached} → โดน Stop ที่ TP${h.reached - 1}`;

function renderHistory(history, d) {
  if (!history.length) return '';
  const rows = history
    .slice(0, 5)
    .map((h) => {
      const res = resultText(h);
      const cls = h.r > 0 ? 'up' : h.r < 0 ? 'down' : '';
      return `<li><span class="${h.dir > 0 ? 'up' : 'down'}">${h.dir > 0 ? 'BUY' : 'SELL'}</span>
        <span>${fmtPrice(h.entry, d)} → ${fmtPrice(h.exit, d)}</span><span>${res}</span>
        <b class="${cls}">${h.r > 0 ? '+' : ''}${h.r.toFixed(2)}R</b><small>${fmtDateTime(h.closeWall)}</small></li>`;
    })
    .join('');
  return `<details class="trade-hist" ${histOpen ? 'open' : ''}><summary>ไม้ที่ปิดแล้ว (${history.length})</summary><ul>${rows}</ul></details>`;
}

// เช็กลิสต์ Setup
function renderSetup(r, trade) {
  if (!r) return '';
  const icon = (ok) => (ok === true ? '<b class="su-ok">✔</b>' : ok === false ? '<b class="su-no">✘</b>' : '<b class="su-wait">…</b>');
  const rows = r.items
    .map(
      (i, k) => `${i.group && i.group !== r.items[k - 1]?.group ? `<li class="su-group">${escapeHtml(i.group)}</li>` : ''}<li class="su-row ${i.ok === true ? 'ok' : i.ok === false ? 'no' : ''}">
        <span class="su-no-n">${i.no}</span>${icon(i.ok)}
        <div><div class="su-t">${escapeHtml(i.title)}${i.addon ? ' <em>เติมไม้</em>' : ''}${i.runtrend ? ' <em>ถือต่อ</em>' : ''}</div><div class="su-d">${escapeHtml(i.detail)}</div>${i.tfs ? `<div class="su-tfs">${i.tfs.map((t) => `<button type="button" data-gotf="${t.tf}" class="${t.best ? 'best' : ''} ${t.cur ? 'cur' : ''}"><b>${t.label}</b><span>${escapeHtml(t.txt)}</span></button>`).join('')}</div>` : ''}</div></li>`,
    )
    .join('');
  const need = r.items.slice(0, r.core);
  const done = need.filter((x) => x.ok === true).length;
  let status;
  if (trade && r.ready === false && trade.dir === r.dir) status = r.intact === false ? '⚠ มีไม้เปิดอยู่ แต่โครงสร้างกรอบใหญ่เริ่มเสีย พิจารณาปิดไม้' : 'มีไม้เปิดอยู่ · ถือต่อตามแผน (Run Trend)';
  else if (r.status) status = r.status;
  else if (r.ready) status = `✅ พร้อมเข้า ${r.word} — ข้อหลักผ่านครบ`;
  else status = `รอจังหวะ ${r.word} · ผ่าน ${done}/${r.core} ข้อหลัก`;
  const add = r.addOn && (trade || r.ready) ? '<div class="su-add">➕ มีสัญญาณเติมไม้ (ข้อ 05/06) ตามทิศเดิม · ตั้ง SL รวมให้เท่าเดิม</div>' : '';
  return `<div class="setup-card ${r.ready ? 'ready' : ''}">
    <div class="su-head"><b>${escapeHtml(r.name)}</b><span>${escapeHtml(status)}</span></div>
    <ul class="su-list">${rows}</ul>${add}</div>`;
}
