// วิเคราะห์ผลของข่าวเศรษฐกิจ (ForexFactory) ต่อราคาทองคำ
// หลักการ: ข่าวที่ทำให้ USD แข็งค่า → ทองมักลง (SELL), USD อ่อนค่า → ทองมักขึ้น (BUY)
// ข่าวสกุลอื่นมีผลทางอ้อมผ่านดัชนีดอลลาร์ (น้ำหนักน้อยกว่า)

const IMPACT_WEIGHT = { High: 3, Medium: 2, Low: 1, Holiday: 0, 'Non-Economic': 0 };
const IMPACT_RANK = { Holiday: 0, 'Non-Economic': 0, Low: 1, Medium: 2, High: 3 };

// ตัวเลขที่ "ยิ่งต่ำยิ่งดี" ต่อเศรษฐกิจ/สกุลเงิน
const INVERSE = /(unemployment|jobless|claimant|claims|layoff|job cuts|challenger)/i;
// ข่าวที่ไม่มีตัวเลข/ผลไม่แน่นอน → เน้นความผันผวน
const SPEECH = /(speaks|speech|testif|press conference|statement|minutes|meeting|summit|election|hearing|remarks|report$)/i;
// ข่าวที่ไม่เกี่ยวกับค่าเงินโดยตรง
const NEUTRAL = /(crude oil|natural gas|bank holiday|daylight)/i;

export function parseValue(str) {
  if (str === null || str === undefined) return null;
  const s = String(str).trim().replace(/,/g, '');
  if (!s) return null;
  const m = s.match(/^[<>]?\s*(-?\$?-?\d*\.?\d+)\s*([KMBT%])?/i);
  if (!m) return null;
  let v = parseFloat(m[1].replace('$', ''));
  const mult = { K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[(m[2] || '').toUpperCase()];
  if (mult) v *= mult;
  return Number.isFinite(v) ? v : null;
}

export const impactRank = (impact) => IMPACT_RANK[impact] ?? 0;

function currencyFactor(ccy) {
  if (ccy === 'USD') return -1; // USD ดี → ทองลง
  if (ccy === 'ALL') return 0;
  return 0.3; // สกุลอื่นดี → USD อ่อนเทียบ → ทองขึ้นเล็กน้อย
}

const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);

export function analyzeEvent(ev, now = Date.now()) {
  const actual = parseValue(ev.actual);
  const forecast = parseValue(ev.forecast);
  const previous = parseValue(ev.previous);
  const inverse = INVERSE.test(ev.title);
  const factor = currencyFactor(ev.country);
  const weight = IMPACT_WEIGHT[ev.impact] ?? 0;
  const t = ev.date.getTime();
  const isPast = t <= now;
  const dirWord = inverse ? 'ต่ำกว่า' : 'สูงกว่า';
  const oppWord = inverse ? 'สูงกว่า' : 'ต่ำกว่า';

  const base = { ...ev, weight, factor, isPast, minutesTo: Math.round((t - now) / 60000) };

  if (NEUTRAL.test(ev.title) || factor === 0 || weight === 0) {
    return { ...base, status: isPast ? 'passed' : 'upcoming', goldDir: 0, strength: 0, signal: 'NEUTRAL', label: 'ไม่มีผลโดยตรง', reason: 'ข่าวนี้ไม่กระทบค่าเงินโดยตรง', scenario: '' };
  }

  // ทิศทาง "ดีต่อสกุลเงิน" ตามตัวเลขที่ออกมา → แปลงเป็นทิศทางทอง
  const scenarioGoodFor = factor < 0 ? 'SELL ทอง' : 'BUY ทอง';
  const scenarioBadFor = factor < 0 ? 'BUY ทอง' : 'SELL ทอง';
  const scenario =
    forecast !== null
      ? `ถ้า Actual ${dirWord} Forecast (${ev.forecast}) → ${ev.country} แข็ง → ${scenarioGoodFor} · ถ้า${oppWord} → ${scenarioBadFor}`
      : SPEECH.test(ev.title)
        ? `ถ้าถ้อยแถลงออกแนว Hawkish → ${scenarioGoodFor} · Dovish → ${scenarioBadFor}`
        : '';

  if (actual !== null) {
    const ref = forecast ?? previous;
    if (ref === null) {
      return { ...base, status: 'released', goldDir: 0, strength: 0, signal: 'NEUTRAL', label: 'ไม่มีตัวเปรียบเทียบ', reason: `Actual ${ev.actual}`, scenario };
    }
    const surprise = sign(actual - ref) * (inverse ? -1 : 1); // +1 = ดีต่อสกุลเงิน
    const goldDir = sign(surprise * factor);
    const rel = ref !== 0 ? Math.abs((actual - ref) / ref) : Math.abs(actual - ref);
    const strength = Math.min(1, 0.4 + rel * 3) * (weight / 3) * Math.abs(factor);
    return {
      ...base,
      status: 'released',
      goldDir,
      strength,
      signal: goldDir > 0 ? 'BUY' : goldDir < 0 ? 'SELL' : 'NEUTRAL',
      label: goldDir > 0 ? 'BUY ทอง' : goldDir < 0 ? 'SELL ทอง' : 'ตามคาด',
      reason: `Actual ${ev.actual} vs ${forecast !== null ? 'Forecast' : 'Previous'} ${forecast !== null ? ev.forecast : ev.previous} → ${surprise > 0 ? `${ev.country} แข็งค่า` : surprise < 0 ? `${ev.country} อ่อนค่า` : 'ตามคาด'}`,
      scenario,
    };
  }

  // ยังไม่ประกาศ (หรือ feed ไม่มี actual) → ใช้ Forecast เทียบ Previous เป็น "แนวโน้มคาดการณ์"
  if (forecast !== null && previous !== null) {
    const expect = sign(forecast - previous) * (inverse ? -1 : 1);
    const goldDir = sign(expect * factor);
    const strength = 0.5 * (weight / 3) * Math.abs(factor) * (goldDir ? 1 : 0);
    return {
      ...base,
      status: isPast ? 'passed' : 'upcoming',
      goldDir,
      strength,
      signal: goldDir > 0 ? 'BUY' : goldDir < 0 ? 'SELL' : 'NEUTRAL',
      label: goldDir > 0 ? 'เอียง BUY' : goldDir < 0 ? 'เอียง SELL' : 'คาดทรงตัว',
      reason: `คาดการณ์ ${ev.forecast} vs ก่อนหน้า ${ev.previous} → ตลาดคาด ${expect > 0 ? `${ev.country} ดีขึ้น` : expect < 0 ? `${ev.country} แย่ลง` : 'ไม่เปลี่ยน'}`,
      scenario,
    };
  }

  return {
    ...base,
    status: isPast ? 'passed' : 'upcoming',
    goldDir: 0,
    strength: 0,
    signal: 'VOLATILE',
    label: weight >= 3 ? 'ระวังผันผวน' : 'รอดู',
    reason: SPEECH.test(ev.title) ? 'ข่าวถ้อยแถลง/ประชุม ไม่มีตัวเลข ราคาอาจสวิงแรง' : 'ไม่มีตัวเลขคาดการณ์',
    scenario,
  };
}

/** สรุปภาพรวมข่าว: bias ในช่วง -1..1 (+ = BUY ทอง) */
export function summarizeNews(events, settings, now = Date.now()) {
  const minRank = impactRank(settings.minImpact);
  const allowed = new Set(settings.currencies);
  const analyzed = events
    .filter((e) => (allowed.has(e.country) || e.country === 'ALL') && impactRank(e.impact) >= minRank)
    .map((e) => analyzeEvent(e, now));

  const H = 3600000;
  let num = 0;
  let den = 0;
  for (const a of analyzed) {
    const dt = now - a.date.getTime();
    // นับเฉพาะข่าวใน 36 ชม.ที่ผ่านมา และ 24 ชม.ข้างหน้า; ข่าวใหม่มีน้ำหนักมากกว่า
    if (dt > 36 * H || dt < -24 * H) continue;
    const decay = dt >= 0 ? Math.exp(-dt / (18 * H)) : 0.6;
    num += a.goldDir * a.strength * decay;
    den += (a.weight / 3) * Math.abs(a.factor) * decay;
  }
  const bias = den ? Math.max(-1, Math.min(1, (num / den) * 1.5)) : 0;

  const upcomingHigh = analyzed.filter((a) => !a.isPast && a.weight >= 3 && a.minutesTo <= 120 && (a.country === 'USD' || a.country === 'ALL'));

  return {
    analyzed,
    bias,
    warning: upcomingHigh.length
      ? `ข่าวแรง ${upcomingHigh[0].country} "${upcomingHigh[0].title}" อีก ${upcomingHigh[0].minutesTo} นาที — ระวังราคาสวิง ควรลดขนาด lot หรือรอหลังข่าว`
      : '',
    next: analyzed.find((a) => !a.isPast) || null,
  };
}
