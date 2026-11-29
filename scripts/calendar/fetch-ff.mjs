// ดึงปฏิทินข่าว ForexFactory มาเก็บเป็นไฟล์ JSON ใน data/news/
// รันโดย GitHub Actions ทุก 30 นาที (หรือรันเอง: node scripts/calendar/fetch-ff.mjs)
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SOURCES = [
  { file: 'ff_calendar_thisweek.json', url: 'https://nfs.faireconomy.media/ff_calendar_thisweek.json' },
];

for (const s of SOURCES) {
  try {
    const res = await fetch(s.url, { headers: { 'User-Agent': 'GoldSignalChart/1.0 (+github actions)' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const events = await res.json();
    if (!Array.isArray(events)) throw new Error('unexpected format');
    const out = resolve(root, 'data/news', s.file);
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, JSON.stringify({ fetchedAt: new Date().toISOString(), source: s.url, events }, null, 0));
    console.log(`✔ ${s.file}: ${events.length} events`);
  } catch (e) {
    // ไม่ให้ deploy ล้มถ้าดึงข่าวไม่ได้ — ใช้ไฟล์เดิมต่อ
    console.warn(`⚠ ${s.file}: ${e.message}`);
  }
}
