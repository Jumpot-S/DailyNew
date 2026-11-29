// จัดหมวดข่าว + ประเมินแนวโน้มผลกระทบต่อทองคำ (กฎ keyword อย่างง่าย)

export const CATEGORIES = {
  gold: { th: 'ทองคำ', re: /\b(gold|bullion|precious metals?|xau)\b/i },
  oil: { th: 'น้ำมัน/พลังงาน', re: /\b(oil|crude|brent|wti|opec\+?|gasoline|natural gas|lng|energy prices?)\b/i },
  geo: {
    th: 'สงคราม/ภูมิรัฐศาสตร์',
    re: /\b(war|wars|missiles?|military|troops|airstrikes?|drone strikes?|invasion|attack(s|ed)?|sanctions?|ceasefire|truce|conflict|nato|nuclear|houthis?|red sea|hezbollah|hamas|gaza|israel|iran|ukraine|russia|taiwan|north korea|geopolitic\w*|tensions?)\b/i,
  },
  fed: { th: 'ธนาคารกลาง/ดอกเบี้ย', re: /\b(fed|federal reserve|fomc|powell|rate (cut|hike|decision)s?|interest rates?|central banks?|ecb|lagarde|boj|bank of japan|bank of england|pboc)\b/i },
  inflation: { th: 'เงินเฟ้อ', re: /\b(inflation|cpi|pce|consumer prices?|producer prices?|ppi|deflation)\b/i },
  usd: { th: 'ดอลลาร์/บอนด์', re: /\b(dollar|dxy|greenback|treasur(y|ies)|yields?|bond market|bonds)\b/i },
  economy: { th: 'เศรษฐกิจ', re: /\b(gdp|recession|economy|economic|jobs report|payrolls?|unemployment|jobless|retail sales|manufacturing|pmi|slowdown|growth)\b/i },
  trade: { th: 'การค้า/ภาษี', re: /\b(tariffs?|trade war|trade deal|trade talks|exports?|imports?|duties)\b/i },
  china: { th: 'จีน', re: /\b(china|chinese|beijing|xi jinping|yuan)\b/i },
  markets: { th: 'ตลาดหุ้น', re: /\b(stocks?|wall street|s&p 500|nasdaq|dow|equities|sell-?off|rally)\b/i },
};

const UP = /\b(rebound(s|ed)?|recover(s|ed|y)?|bounce[sd]?|rise[sn]?|rising|rose|jump(s|ed)?|surge[sd]?|soar(s|ed)?|climb(s|ed)?|rall(y|ies|ied)|gain(s|ed)?|spike[sd]?|record high|highest|hits? (a )?record|up \d)/i;
const DOWN = /\b(los(es|t|ing)|weak(ens|ened|er)|fall(s|en)?|fell|drop(s|ped)?|slump(s|ed)?|plunge[sd]?|tumble[sd]?|slide[sd]?|decline[sd]?|sink(s)?|sank|lower|lowest|down \d|retreat(s|ed)?|ease[sd]?)\b/i;

// กฎผลกระทบ: [เงื่อนไข, ทิศทางต่อทอง (+ หนุน / - กดดัน), เหตุผลภาษาไทย]
const RULES = [
  [(t) => CATEGORIES.gold.re.test(t) && UP.test(t), +1, 'ราคาทองปรับขึ้น/แรงซื้อเข้า'],
  [(t) => CATEGORIES.gold.re.test(t) && DOWN.test(t), -1, 'ราคาทองปรับลง/แรงขายออก'],
  [(t) => /\b(ceasefire|truce|peace (deal|talks|agreement)|de-?escalat\w*|hostages? (deal|released))\b/i.test(t), -1, 'สัญญาณคลายความตึงเครียด → แรงซื้อทองหลุมหลบภัยลดลง'],
  [(t) => /\b(war|missiles?|airstrikes?|strikes? on|attack(s|ed)?|invasion|escalat\w*|troops|nuclear threat|sanctions?|tensions? (rise|mount|escalate))\b/i.test(t), +1, 'ความเสี่ยงภูมิรัฐศาสตร์ → หนุนทองในฐานะสินทรัพย์ปลอดภัย'],
  [(t) => /\b(rate cuts?|cut(s|ting)? rates?|dovish|easing|lower rates)\b/i.test(t), +1, 'คาดลดดอกเบี้ย/ผ่อนคลาย → หนุนทอง'],
  [(t) => /\b(rate hikes?|raise[sd]? rates?|hawkish|higher for longer|tightening)\b/i.test(t), -1, 'ดอกเบี้ยสูง/ท่าทีคุมเข้ม → กดดันทอง'],
  [(t) => CATEGORIES.usd.re.test(t) && /\b(dollar|greenback|dxy)\b/i.test(t) && UP.test(t), -1, 'ดอลลาร์แข็งค่า → กดดันทอง'],
  [(t) => CATEGORIES.usd.re.test(t) && /\b(dollar|greenback|dxy)\b/i.test(t) && DOWN.test(t), +1, 'ดอลลาร์อ่อนค่า → หนุนทอง'],
  [(t) => /\byields?\b/i.test(t) && UP.test(t), -1, 'บอนด์ยีลด์สูงขึ้น → กดดันทอง'],
  [(t) => /\byields?\b/i.test(t) && DOWN.test(t), +1, 'บอนด์ยีลด์ลดลง → หนุนทอง'],
  [(t) => CATEGORIES.oil.re.test(t) && UP.test(t), +0.5, 'น้ำมันขึ้น → เงินเฟ้อสูง หนุนทองเป็นสินทรัพย์ป้องกันเงินเฟ้อ'],
  [(t) => CATEGORIES.oil.re.test(t) && DOWN.test(t), -0.3, 'น้ำมันลง → แรงกดดันเงินเฟ้อลด'],
  [(t) => CATEGORIES.inflation.re.test(t) && UP.test(t), +0.3, 'เงินเฟ้อเร่งตัว → ทองเป็นเครื่องป้องกันเงินเฟ้อ (แต่อาจทำให้ Fed คุมเข้ม)'],
  [(t) => /\b(recession|slowdown|crisis|default|bank(ing)? (crisis|failure)|layoffs?)\b/i.test(t), +0.7, 'ความกังวลเศรษฐกิจ/วิกฤต → หนุนทอง'],
  [(t) => /\b(tariffs?|trade war)\b/i.test(t) && !/\b(deal|truce|pause|lift(ed)?|remove[sd]?)\b/i.test(t), +0.5, 'สงครามการค้า/ภาษี → ความไม่แน่นอนหนุนทอง'],
  [(t) => /\btrade (deal|truce|agreement)\b|tariffs? (paused|lifted|removed|cut)/i.test(t), -0.4, 'ข้อตกลงการค้า → ความเสี่ยงลด'],
  [(t) => /\b(central banks?|pboc)\b.*\b(buy|bought|purchas\w*|add(s|ed)?)\b.*\bgold\b/i.test(t), +1, 'ธนาคารกลางซื้อทองเพิ่ม'],
];

export function classify(item, hint) {
  const text = `${item.title} ${item.summary || ''}`;
  const categories = Object.entries(CATEGORIES)
    .filter(([, c]) => c.re.test(text))
    .map(([k]) => k);
  if (hint && !categories.includes(hint) && CATEGORIES[hint]) categories.push(hint);

  // ใช้หัวข้อเป็นหลักในการประเมินทิศทาง (summary ช่วยเสริม)
  let impact = 0;
  const reasons = [];
  for (const [test, dir, why] of RULES) {
    if (test(item.title) || (!impact && item.summary && test(item.summary))) {
      impact += dir;
      reasons.push(why);
      if (reasons.length >= 2) break;
    }
  }
  impact = Math.max(-1, Math.min(1, impact));

  // คะแนนความสำคัญต่อทอง: ใช้คัดข่าวเด่นของวัน
  const weight = { gold: 3, geo: 2.5, fed: 2.5, oil: 2, usd: 2, inflation: 2, economy: 1.2, trade: 1.5, china: 1, markets: 0.8 };
  const score = categories.reduce((s, c) => s + (weight[c] || 0), 0) + Math.abs(impact) * 2;

  return {
    categories,
    impact: impact > 0.25 ? 1 : impact < -0.25 ? -1 : 0,
    impactReason: reasons[0] || '',
    score: Math.round(score * 10) / 10,
  };
}
