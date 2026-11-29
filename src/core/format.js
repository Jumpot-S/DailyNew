// ฟังก์ชันช่วยจัดรูปแบบตัวเลข/เวลา

export const fmtPrice = (v, digits = 2) =>
  v === null || v === undefined || Number.isNaN(v)
    ? '-'
    : Number(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const fmtPct = (v) => (v === null || Number.isNaN(v) ? '-' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`);

export const fmtNum = (v, d = 1) => (v === null || v === undefined || Number.isNaN(v) ? '-' : Number(v).toFixed(d));

const TH_DAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

export function fmtDateTime(date) {
  const d = date instanceof Date ? date : new Date(date);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${TH_DAYS[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1} ${hh}:${mm}`;
}

export function fmtTime(date) {
  const d = date instanceof Date ? date : new Date(date);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function timeAgo(date) {
  const diff = (Date.now() - new Date(date).getTime()) / 1000;
  const abs = Math.abs(diff);
  const suffix = diff >= 0 ? 'ที่แล้ว' : 'ข้างหน้า';
  if (abs < 60) return diff >= 0 ? 'เมื่อสักครู่' : 'อีกไม่กี่วินาที';
  if (abs < 3600) return `${Math.round(abs / 60)} นาที${suffix}`;
  if (abs < 86400) return `${Math.round(abs / 3600)} ชม.${suffix}`;
  return `${Math.round(abs / 86400)} วัน${suffix}`;
}

export const escapeHtml = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
