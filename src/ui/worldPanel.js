// แผงข่าวเศรษฐกิจโลก (แปลไทย) แยกตามวัน พร้อมแนวโน้มผลต่อทองคำ
import { escapeHtml, fmtTime, timeAgo } from '../core/format.js';
import { digest } from '../data/worldNews.js';

export const CAT_TH = {
  gold: 'ทองคำ',
  oil: 'น้ำมัน/พลังงาน',
  geo: 'สงคราม/ภูมิรัฐศาสตร์',
  fed: 'ดอกเบี้ย/ธนาคารกลาง',
  inflation: 'เงินเฟ้อ',
  usd: 'ดอลลาร์/บอนด์',
  economy: 'เศรษฐกิจ',
  trade: 'การค้า/ภาษี',
  china: 'จีน',
  markets: 'ตลาดหุ้น',
};
const CAT_ORDER = ['gold', 'geo', 'oil', 'fed', 'usd', 'inflation', 'economy', 'trade', 'china', 'markets'];
const TH_DAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

const ui = { cat: 'all', sort: 'time', showOriginal: false };

function todayTH(offsetDays = 0) {
  return new Date(Date.now() + 7 * 3600e3 - offsetDays * 86400e3).toISOString().slice(0, 10);
}

function dayLabel(date) {
  if (date === todayTH()) return 'วันนี้';
  if (date === todayTH(1)) return 'เมื่อวาน';
  const d = new Date(`${date}T00:00:00+07:00`);
  return `${TH_DAYS[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
}

const impactTag = (i) =>
  i > 0 ? '<span class="tag BUY">หนุนทอง ▲</span>' : i < 0 ? '<span class="tag SELL">กดดันทอง ▼</span>' : '<span class="tag">กลาง</span>';

export function renderWorld(el, { index, day, selected, loading, error, onSelectDay, onRerender }) {
  const head = `<div class="panel-head"><h2>ข่าวเศรษฐกิจโลก</h2><small>${day?.updatedAt ? `อัปเดต ${timeAgo(day.updatedAt)}` : 'แปลไทยอัตโนมัติ'}</small></div>`;

  if (error && !day) {
    el.innerHTML = `${head}<div class="empty">ยังไม่มีข้อมูลข่าวโลก<br/><small>ระบบรวบรวมข่าวอัตโนมัติทุก 30 นาทีผ่าน GitHub Actions — ถ้าเพิ่งติดตั้ง รอรอบแรกสักครู่</small></div>`;
    return;
  }

  const days = index?.days || [];
  const chips = days
    .slice(0, 14)
    .map((d) => `<button class="chip day-chip ${d.date === selected ? 'active' : ''}" data-day="${d.date}">${dayLabel(d.date)} <em>${d.count}</em></button>`)
    .join('');

  if (!day) {
    el.innerHTML = `${head}<div class="day-chips">${chips}</div><div class="empty">${loading ? 'กำลังโหลดข่าว…' : 'เลือกวันที่ต้องการอ่าน'}</div>`;
    bindDays(el, onSelectDay);
    return;
  }

  const dg = digest(day);
  if (ui.cat !== 'all' && !dg.byCat[ui.cat]) ui.cat = 'all';
  const leanTxt = dg.lean > 0.15 ? '<b class="up">หนุน BUY ทอง</b>' : dg.lean < -0.15 ? '<b class="down">กดดัน / SELL ทอง</b>' : '<b style="color:var(--gold)">ผสม / เป็นกลาง</b>';

  const catChips = CAT_ORDER.filter((c) => dg.byCat[c])
    .map((c) => {
      const s = dg.byCat[c];
      const dir = s.buy > s.sell ? 'up' : s.sell > s.buy ? 'down' : '';
      return `<button class="chip ${ui.cat === c ? 'active' : ''}" data-cat="${c}">${CAT_TH[c]} <em class="${dir}">${s.count}</em></button>`;
    })
    .join('');

  let items = day.items;
  if (ui.cat !== 'all') items = items.filter((x) => x.categories?.includes(ui.cat));
  if (ui.sort === 'score') items = [...items].sort((a, b) => (b.score || 0) - (a.score || 0));

  const top = dg.top
    .map((x) => `<li>${x.impact > 0 ? '<b class="up">▲</b>' : x.impact < 0 ? '<b class="down">▼</b>' : '•'} ${escapeHtml(x.titleTh || x.title)}</li>`)
    .join('');

  const cards = items
    .map((x) => {
      const title = x.titleTh || x.title;
      const sum = x.summaryTh || x.summary;
      const cats = (x.categories || []).slice(0, 3).map((c) => `<span class="cat">${CAT_TH[c] || c}</span>`).join('');
      return `<article class="wn-item">
        <div class="wn-meta"><span class="mono">${fmtTime(x.publishedAt)}</span> · <span>${escapeHtml(x.source || '')}</span>${cats}</div>
        <div class="wn-row">
          <h3 class="wn-title">${escapeHtml(title)}</h3>
          ${impactTag(x.impact)}
        </div>
        ${ui.showOriginal && x.titleTh ? `<div class="wn-orig">${escapeHtml(x.title)}</div>` : ''}
        ${sum ? `<p class="wn-sum">${escapeHtml(sum)}</p>` : ''}
        ${x.impactReason ? `<div class="wn-why">ผลต่อทอง: ${escapeHtml(x.impactReason)}</div>` : ''}
        ${x.link ? `<a class="wn-link" href="${escapeHtml(x.link)}" target="_blank" rel="noopener noreferrer">อ่านต้นฉบับ ↗</a>` : ''}
      </article>`;
    })
    .join('');

  el.innerHTML = `${head}
    <div class="day-chips">${chips}</div>
    <div class="wn-digest">
      <div class="wn-digest-row"><span>สรุป${dayLabel(day.date)} · ${dg.total} ข่าว</span>${leanTxt}</div>
      <div class="wn-bars"><span class="up">หนุนทอง ${dg.buy}</span><span class="down">กดดัน ${dg.sell}</span><span>กลาง ${dg.total - dg.buy - dg.sell}</span></div>
      ${top ? `<ul class="wn-top">${top}</ul>` : ''}
    </div>
    <div class="news-filters">
      <button class="chip ${ui.cat === 'all' ? 'active' : ''}" data-cat="all">ทั้งหมด</button>${catChips}
    </div>
    <div class="wn-tools">
      <button class="link-btn ${ui.sort === 'time' ? 'on' : ''}" data-sort="time">ล่าสุด</button>
      <button class="link-btn ${ui.sort === 'score' ? 'on' : ''}" data-sort="score">สำคัญสุด</button>
      <label class="switch sm" style="margin-left:auto"><input type="checkbox" id="wnOrig" ${ui.showOriginal ? 'checked' : ''}/> แสดงหัวข้อต้นฉบับ</label>
    </div>
    <div class="news-list">
      ${cards || '<div class="empty">ไม่มีข่าวในหมวดนี้</div>'}
      <div class="news-foot">รวบรวมจาก Google News, CNBC, BBC, FXStreet · แปลด้วยระบบอัตโนมัติ อาจคลาดเคลื่อน · "ผลต่อทอง" ประเมินจาก keyword เป็นแนวโน้มทั่วไปเท่านั้น</div>
    </div>`;

  bindDays(el, onSelectDay);
  el.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => ((ui.cat = b.dataset.cat), onRerender())));
  el.querySelectorAll('[data-sort]').forEach((b) => b.addEventListener('click', () => ((ui.sort = b.dataset.sort), onRerender())));
  el.querySelector('#wnOrig')?.addEventListener('change', (e) => ((ui.showOriginal = e.target.checked), onRerender()));
}

function bindDays(el, onSelectDay) {
  el.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => onSelectDay(b.dataset.day)));
}
