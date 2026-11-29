// แปลข้อความเป็นภาษาไทย (Google Translate endpoint สาธารณะ — ไม่ต้องใช้ key)
// ถ้าแปลไม่ได้จะคืนค่า null แล้วหน้าเว็บจะแสดงภาษาอังกฤษแทน

const ENDPOINT = 'https://translate.googleapis.com/translate_a/single';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// งบเวลารวมของการแปลต่อรอบ (ที่เหลือจะแปลในรอบถัดไป)
const DEADLINE = Date.now() + 4 * 60 * 1000;

export async function translateToThai(text) {
  if (!text) return '';
  const url = `${ENDPOINT}?client=gtx&sl=auto&tl=th&dt=t&q=${encodeURIComponent(text.slice(0, 1500))}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (Date.now() > DEADLINE) return null;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    try {
      const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'Mozilla/5.0 GoldSignalChart' } });
      if (res.status === 429) {
        await sleep(2000 * (attempt + 1));
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const out = (data?.[0] || []).map((seg) => seg?.[0] || '').join('').trim();
      return out || null;
    } catch {
      await sleep(800);
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

/** แปลหลายรายการแบบจำกัดความพร้อมกัน */
export async function translateMany(texts, concurrency = 4) {
  const out = new Array(texts.length).fill(null);
  let i = 0;
  const worker = async () => {
    while (i < texts.length && Date.now() < DEADLINE) {
      const idx = i++;
      out[idx] = await translateToThai(texts[idx]);
      await sleep(120);
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  return out;
}
