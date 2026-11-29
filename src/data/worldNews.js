// โหลดข่าวเศรษฐกิจโลก (แปลไทย) ที่ GitHub Actions รวบรวมไว้เป็นไฟล์รายวัน
import { WORLD_NEWS } from '../core/config.js';

const cache = new Map();

async function getJson(url) {
  const res = await fetch(`${url}?t=${Math.floor(Date.now() / 60000)}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function loadWorldIndex() {
  const idx = await getJson(WORLD_NEWS.index);
  return Array.isArray(idx?.days) ? idx : { days: [], updatedAt: null };
}

export async function loadWorldDay(date, { force = false } = {}) {
  if (!force && cache.has(date)) return cache.get(date);
  const d = await getJson(WORLD_NEWS.day(date));
  const day = {
    date,
    updatedAt: d.updatedAt,
    items: (d.items || []).map((x) => ({ ...x, publishedAt: new Date(x.publishedAt) })).sort((a, b) => b.publishedAt - a.publishedAt),
  };
  cache.set(date, day);
  return day;
}

/** สรุปภาพรวมของวัน: lean -1..1 (+ = หนุนทอง) ถ่วงด้วยคะแนนความสำคัญ */
export function digest(day) {
  const items = day?.items || [];
  let num = 0;
  let den = 0;
  const byCat = {};
  for (const it of items) {
    const w = Math.max(1, it.score || 1);
    num += (it.impact || 0) * w;
    den += w;
    for (const c of it.categories || []) {
      byCat[c] ??= { count: 0, buy: 0, sell: 0 };
      byCat[c].count++;
      if (it.impact > 0) byCat[c].buy++;
      if (it.impact < 0) byCat[c].sell++;
    }
  }
  return {
    total: items.length,
    buy: items.filter((x) => x.impact > 0).length,
    sell: items.filter((x) => x.impact < 0).length,
    lean: den ? Math.max(-1, Math.min(1, (num / den) * 2)) : 0,
    byCat,
    top: [...items].sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 3),
  };
}
