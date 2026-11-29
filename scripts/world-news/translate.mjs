// แปลข้อความเป็นภาษาไทย — ลองหลายบริการฟรี (ไม่ต้องใช้ key) แล้วเลือกตัวที่ใช้ได้
// ถ้าแปลไม่ได้จะคืนค่า null และหน้าเว็บจะแสดงภาษาอังกฤษแทน (รอบถัดไปจะลองแปลใหม่)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DEADLINE = Date.now() + 4 * 60 * 1000; // งบเวลารวมต่อรอบ
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

async function getJson(url, ms = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': UA, Accept: 'application/json,*/*' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

const q = (text) => encodeURIComponent(text.slice(0, 480));

const BACKENDS = [
  {
    name: 'google-gtx',
    run: async (text) => {
      const d = await getJson(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=th&dt=t&q=${q(text)}`);
      return (d?.[0] || []).map((s) => s?.[0] || '').join('').trim();
    },
  },
  {
    name: 'google-dict',
    run: async (text) => {
      const d = await getJson(`https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=th&q=${q(text)}`);
      const first = Array.isArray(d) ? d[0] : d;
      return (Array.isArray(first) ? first[0] : typeof first === 'string' ? first : d?.sentences?.map((s) => s.trans).join('')) || '';
    },
  },
  {
    name: 'mymemory',
    run: async (text) => {
      const email = process.env.MYMEMORY_EMAIL ? `&de=${encodeURIComponent(process.env.MYMEMORY_EMAIL)}` : '';
      const d = await getJson(`https://api.mymemory.translated.net/get?q=${q(text)}&langpair=en|th${email}`);
      if (Number(d?.responseStatus) !== 200) throw new Error(d?.responseDetails || 'mymemory error');
      return d.responseData?.translatedText || '';
    },
  },
];

const THAI = /[฀-๿]/;
let active = null; // ตัวที่ใช้ได้
let probing = null;

function probe() {
  probing ??= doProbe();
  return probing;
}

async function doProbe() {
  for (const b of BACKENDS) {
    try {
      const out = await b.run('Gold prices rise as the dollar weakens');
      if (out && THAI.test(out)) {
        active = b;
        console.log(`  translator: ${b.name} ✓ (${out})`);
        return;
      }
      console.warn(`  translator: ${b.name} ✗ (no Thai output)`);
    } catch (e) {
      console.warn(`  translator: ${b.name} ✗ ${e.message}`);
    }
  }
  console.warn('  translator: ไม่มีบริการแปลที่ใช้ได้ในรอบนี้');
}

export async function translateToThai(text) {
  if (!text) return '';
  await probe();
  if (!active || Date.now() > DEADLINE) return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const out = (await active.run(text)).trim();
      if (out && THAI.test(out)) return out;
      return null;
    } catch (e) {
      if (/429/.test(e.message)) await sleep(1500 * (attempt + 1));
      else await sleep(400);
    }
  }
  return null;
}

/** แปลหลายรายการแบบจำกัดความพร้อมกัน */
export async function translateMany(texts, concurrency = 3) {
  const out = new Array(texts.length).fill(null);
  if (!texts.length) return out;
  await probe();
  if (!active) return out;
  let i = 0;
  const worker = async () => {
    while (i < texts.length && Date.now() < DEADLINE) {
      const idx = i++;
      out[idx] = await translateToThai(texts[idx]);
      await sleep(active.name === 'mymemory' ? 300 : 120);
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  return out;
}
