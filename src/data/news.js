// โหลดปฏิทินข่าวเศรษฐกิจจาก ForexFactory (feed faireconomy)
import { NEWS_SOURCES } from '../core/config.js';

const CACHE_KEY = 'goldchart.news.cache.v1';

async function getJson(url, ms = 7000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

function normalize(raw) {
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.events) ? raw.events : null;
  if (!list) throw new Error('รูปแบบข้อมูลข่าวไม่ถูกต้อง');
  return list
    .map((e) => ({
      title: String(e.title || '').trim(),
      country: String(e.country || '').toUpperCase(),
      date: new Date(e.date),
      impact: e.impact || 'Low',
      forecast: e.forecast ?? '',
      previous: e.previous ?? '',
      actual: e.actual ?? '',
    }))
    .filter((e) => e.title && !Number.isNaN(e.date.getTime()))
    .sort((a, b) => a.date - b.date);
}

function readCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (!c) return null;
    return { ...c, events: normalize(c.raw) };
  } catch {
    return null;
  }
}

function writeCache(raw, source, fetchedAt) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ raw, source, fetchedAt }));
  } catch {
    /* ignore */
  }
}

/** คืนค่า { events, source, fetchedAt } */
export async function loadNews() {
  const attempts = [
    { name: 'ForexFactory (สด)', url: NEWS_SOURCES.live },
    { name: 'ForexFactory (snapshot)', url: `${NEWS_SOURCES.snapshot}?t=${Date.now()}`, snapshot: true },
    ...NEWS_SOURCES.proxies.map((p, i) => ({ name: `ForexFactory (proxy ${i + 1})`, url: p(NEWS_SOURCES.live) })),
  ];

  for (const a of attempts) {
    try {
      const raw = await getJson(a.url);
      const events = normalize(raw);
      if (!events.length) continue;
      const fetchedAt = a.snapshot && raw.fetchedAt ? raw.fetchedAt : new Date().toISOString();
      writeCache(raw, a.name, fetchedAt);
      return { events, source: a.name, fetchedAt };
    } catch {
      /* ลองแหล่งถัดไป */
    }
  }

  const cached = readCache();
  if (cached) return { events: cached.events, source: `${cached.source} (แคช)`, fetchedAt: cached.fetchedAt };
  throw new Error('โหลดข่าวไม่สำเร็จ');
}
