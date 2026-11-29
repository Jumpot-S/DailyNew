// รวบรวมข่าวเศรษฐกิจโลกที่กระทบทองคำ → แปลไทย → บันทึกเป็นไฟล์รายวัน
// ผลลัพธ์: data/world-news/YYYY-MM-DD.json (ตามเวลาไทย) + index.json
// รัน: node scripts/world-news/index.mjs
import { readFile, writeFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOURCES } from './sources.mjs';
import { parseFeed } from './rss.mjs';
import { classify } from './classify.mjs';
import { translateMany } from './translate.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT_DIR = resolve(ROOT, 'data/world-news');
const KEEP_DAYS = 30;
const MAX_PER_DAY = 80;
const MAX_AGE_H = 48;
const TZ_OFFSET_MS = 7 * 3600 * 1000; // เวลาไทย UTC+7

const dayOf = (iso) => new Date(new Date(iso).getTime() + TZ_OFFSET_MS).toISOString().slice(0, 10);
const keyOf = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 70);
const idOf = (title) => createHash('sha1').update(keyOf(title)).digest('hex').slice(0, 12);

async function fetchText(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GoldSignalChart/1.1; +https://github.com/Jumpot-S/DailyNew)' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(t);
  }
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const now = Date.now();

  // 1) ดึงทุกแหล่ง
  const fresh = [];
  const results = await Promise.allSettled(SOURCES.map(async (s) => ({ s, items: parseFeed(await fetchText(s.url), s.name) })));
  for (const r of results) {
    if (r.status !== 'fulfilled') {
      console.warn('⚠ source failed:', r.reason?.message);
      continue;
    }
    const { s, items } = r.value;
    let kept = 0;
    for (const it of items) {
      if (now - new Date(it.publishedAt).getTime() > MAX_AGE_H * 3600e3) continue;
      const c = classify(it, s.hint);
      // แหล่งข่าวทั่วไป (ไม่ใช่การค้นหาตามหัวข้อ) ต้องเกี่ยวข้องพอสมควร
      if (!c.categories.length || (!s.hint && c.score < 2)) continue;
      fresh.push({ ...it, ...c, id: idOf(it.title) });
      kept++;
    }
    console.log(`✔ ${s.name} ${s.hint || ''}: ${items.length} items, kept ${kept}`);
  }

  // 2) ตัดข่าวซ้ำ (หัวข้อเดียวกันจากหลายฟีด → เก็บคะแนนสูงสุด)
  const byId = new Map();
  for (const it of fresh) {
    const prev = byId.get(it.id);
    if (!prev || it.score > prev.score || (!prev.summary && it.summary)) byId.set(it.id, { ...it, categories: [...new Set([...(prev?.categories || []), ...it.categories])] });
  }

  // 3) แยกตามวัน แล้วรวมกับไฟล์เดิม (เก็บคำแปลเดิมไว้ ไม่แปลซ้ำ)
  const days = new Map();
  for (const it of byId.values()) {
    const d = dayOf(it.publishedAt);
    if (!days.has(d)) days.set(d, []);
    days.get(d).push(it);
  }

  // วันล่าสุดก่อน เพื่อให้ข่าววันนี้ได้แปลก่อนเมื่อเวลาจำกัด
  for (const [date, items] of [...days].sort((a, b) => b[0].localeCompare(a[0]))) {
    const file = resolve(OUT_DIR, `${date}.json`);
    const existing = await readJson(file, { date, items: [] });
    const map = new Map(existing.items.map((x) => [x.id, x]));
    for (const it of items) {
      const old = map.get(it.id);
      map.set(it.id, old ? { ...it, titleTh: old.titleTh, summaryTh: old.summary === it.summary ? old.summaryTh : null } : { ...it, titleTh: null, summaryTh: null });
    }
    let merged = [...map.values()].sort((a, b) => b.score - a.score || new Date(b.publishedAt) - new Date(a.publishedAt)).slice(0, MAX_PER_DAY);

    // 4) แปลเฉพาะที่ยังไม่มีคำแปล
    const need = merged.filter((x) => !x.titleTh);
    const needSum = merged.filter((x) => x.summary && !x.summaryTh);
    if (need.length || needSum.length) {
      const [tt, ss] = await Promise.all([translateMany(need.map((x) => x.title)), translateMany(needSum.map((x) => x.summary))]);
      need.forEach((x, i) => (x.titleTh = tt[i]));
      needSum.forEach((x, i) => (x.summaryTh = ss[i]));
      console.log(`  ${date}: translated ${tt.filter(Boolean).length}/${need.length} titles, ${ss.filter(Boolean).length}/${needSum.length} summaries`);
    }

    merged = merged.sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
    await writeFile(file, JSON.stringify({ date, updatedAt: new Date().toISOString(), items: merged }));
    console.log(`✔ ${date}.json: ${merged.length} items`);
  }

  // 5) ลบไฟล์เก่า + สร้าง index
  const files = (await readdir(OUT_DIR)).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse();
  for (const f of files.slice(KEEP_DAYS)) await unlink(resolve(OUT_DIR, f));
  const index = [];
  for (const f of files.slice(0, KEEP_DAYS)) {
    const d = await readJson(resolve(OUT_DIR, f), { items: [] });
    const buy = d.items.filter((x) => x.impact > 0).length;
    const sell = d.items.filter((x) => x.impact < 0).length;
    index.push({ date: f.slice(0, 10), count: d.items.length, buy, sell, updatedAt: d.updatedAt });
  }
  await writeFile(resolve(OUT_DIR, 'index.json'), JSON.stringify({ updatedAt: new Date().toISOString(), days: index }, null, 1));
  console.log(`✔ index.json: ${index.length} days`);
}

main().catch((e) => {
  // ไม่ให้ workflow ล้ม — ใช้ข้อมูลเดิมต่อ
  console.error('world-news failed:', e);
});
