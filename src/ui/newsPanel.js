// แผงข่าวเศรษฐกิจ ForexFactory พร้อมคำแนะนำ Buy/Sell ทองต่อข่าว
import { fmtTime, timeAgo, escapeHtml } from '../core/format.js';

const TH_DAY_FULL = ['วันอาทิตย์', 'วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์', 'วันเสาร์'];

const state = { filter: 'all' }; // all | usd | high | upcoming

/** หาตัวที่เลื่อนจริง: บนคอมคือรายการข่าวเอง · บนมือถือคือกล่อง sidebar ทั้งก้อน */
function scroller(el) {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    const oy = getComputedStyle(n).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight + 1) return n;
  }
  return document.scrollingElement || document.documentElement;
}

export function renderNews(el, { news, meta, error, onFilter }) {
  if (error && !news) {
    el.innerHTML = `
      <div class="panel-head"><h2>ข่าว ForexFactory</h2></div>
      <div class="empty">${escapeHtml(error)}<br/><small>ระบบจะลองใหม่อัตโนมัติ</small></div>`;
    return;
  }
  if (!news) {
    el.innerHTML = '<div class="panel-head"><h2>ข่าว ForexFactory</h2></div><div class="empty">กำลังโหลดข่าว…</div>';
    return;
  }

  let items = news.analyzed;
  if (state.filter === 'usd') items = items.filter((a) => a.country === 'USD');
  if (state.filter === 'high') items = items.filter((a) => a.impact === 'High');
  if (state.filter === 'upcoming') items = items.filter((a) => !a.isPast);

  const nextKey = news.next ? `${news.next.title}|${news.next.date.getTime()}` : '';
  let lastDay = '';
  const rows = items
    .map((a) => {
      const dayKey = a.date.toDateString();
      const head = dayKey !== lastDay ? `<div class="news-day" data-day="${a.date.getFullYear()}-${a.date.getMonth()}-${a.date.getDate()}">${TH_DAY_FULL[a.date.getDay()]} ${a.date.getDate()}/${a.date.getMonth() + 1}</div>` : '';
      lastDay = dayKey;
      const isNext = `${a.title}|${a.date.getTime()}` === nextKey;
      const nums = [
        a.actual !== '' ? `<span>Act <b>${escapeHtml(a.actual)}</b></span>` : '',
        a.forecast !== '' ? `<span>Fcst <b>${escapeHtml(a.forecast)}</b></span>` : '',
        a.previous !== '' ? `<span>Prev <b>${escapeHtml(a.previous)}</b></span>` : '',
      ].join('');
      return `${head}
        <article class="news-item impact-${escapeHtml(a.impact)} ${a.isPast ? 'is-past' : ''} ${isNext ? 'is-next' : ''}">
          <div><span class="news-time">${fmtTime(a.date)}</span><span class="news-ccy">${escapeHtml(a.country)}</span></div>
          <div>
            <div class="news-title">${escapeHtml(a.title)}</div>
            ${nums ? `<div class="news-nums">${nums}</div>` : ''}
          </div>
          <span class="tag ${a.signal}">${escapeHtml(a.label)}</span>
          <div class="news-why">${escapeHtml(a.reason)}${isNext ? ` · <b style="color:var(--gold)">${timeAgo(a.date)}</b>` : ''}</div>
          ${a.scenario ? `<div class="news-scn">${escapeHtml(a.scenario)}</div>` : ''}
        </article>`;
    })
    .join('');

  const b = news.bias;
  const biasTxt = b > 0.15 ? '<b class="up">หนุน BUY ทอง</b>' : b < -0.15 ? '<b class="down">หนุน SELL ทอง</b>' : '<b style="color:var(--gold)">เป็นกลาง</b>';

  el.innerHTML = `
    <div class="panel-head"><h2>ข่าว ForexFactory</h2><small>${meta ? `อัปเดต ${timeAgo(meta.fetchedAt)}` : ''}</small></div>
    <div class="news-bias"><span>ภาพรวมข่าว 36 ชม. ต่อทองคำ</span>${biasTxt}</div>
    <div class="news-filters">
      ${[
        ['all', 'ทั้งหมด'],
        ['usd', 'USD'],
        ['high', 'High impact'],
        ['upcoming', 'ที่กำลังจะมา'],
      ]
        .map(([k, l]) => `<button class="chip ${state.filter === k ? 'active' : ''}" data-filter="${k}">${l}</button>`)
        .join('')}
    </div>
    <div class="news-list" id="newsList">
      ${rows || '<div class="empty">ไม่มีข่าวตามตัวกรอง</div>'}
      <div class="news-foot">ที่มา: ${escapeHtml(meta?.source || 'ForexFactory')} · เวลาแสดงตามเครื่องของคุณ · หลักการ: ข่าวดีต่อ USD → ทองมักลง, ข่าวร้ายต่อ USD → ทองมักขึ้น</div>
    </div>`;

  el.querySelectorAll('[data-filter]').forEach((btn) =>
    btn.addEventListener('click', () => {
      state.filter = btn.dataset.filter;
      onFilter?.();
    }),
  );

  // เลื่อนไปที่ "วันนี้" ให้เอง (ถ้าวันนี้ไม่มีข่าว เช่นเสาร์-อาทิตย์ ใช้วันถัดไปที่มีข่าว)
  const list = el.querySelector('#newsList');
  if (!list) return;
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  if (renderNews.scrolledDay !== todayKey) renderNews.scrollTop = undefined; // ขึ้นวันใหม่ → เริ่มที่วันนี้อีกครั้ง
  const goToday = () => {
    if (list.clientHeight === 0) return false; // แท็บซ่อนอยู่ (มือถือ) ยังคำนวณตำแหน่งไม่ได้
    const heads = [...list.querySelectorAll('.news-day')];
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const target = heads.find((h) => {
      const [y, m, d] = h.dataset.day.split('-').map(Number);
      return new Date(y, m, d).getTime() >= startOfToday;
    }) || heads[heads.length - 1];
    const sc = scroller(list);
    if (target) sc.scrollTop += target.getBoundingClientRect().top - sc.getBoundingClientRect().top - 8;
    renderNews.scrollTop = sc.scrollTop;
    renderNews.scrolledDay = todayKey;
    return true;
  };
  if (renderNews.scrollTop === undefined) {
    if (!goToday()) {
      const ro = new ResizeObserver(() => goToday() && ro.disconnect());
      ro.observe(list);
    }
  } else scroller(list).scrollTop = renderNews.scrollTop;
  scroller(list).addEventListener('scroll', (e) => (renderNews.scrollTop = e.currentTarget.scrollTop), { passive: true });
}
