// รวมสัญญาณจาก MA / MACD / RSI / Stochastic / SMC / ข่าว เป็นคะแนน -100..100

const clamp = (v, a = -1, b = 1) => Math.max(a, Math.min(b, v));
const last = (arr, back = 0) => {
  if (!arr) return null;
  const v = arr[arr.length - 1 - back];
  return v === undefined ? null : v;
};

export function buildSignal({ bars, ind, smc, settings, news, world }) {
  const close = bars[bars.length - 1].close;
  const parts = [];
  const add = (key, label, score, weight, detail) => {
    if (score === null || Number.isNaN(score)) return;
    parts.push({ key, label, score: clamp(score), weight, detail });
  };

  // ---- Moving Averages ----
  const mas = settings.ma
    .map((m, i) => ({ ...m, value: last(ind.ma[i]) }))
    .filter((m) => m.enabled && m.value !== null);
  if (mas.length) {
    const above = mas.filter((m) => close > m.value).length;
    add('ma', 'ราคาเทียบ MA', (2 * above - mas.length) / mas.length, 2, `ราคาอยู่เหนือ ${above}/${mas.length} เส้น`);
    const sorted = [...mas].sort((a, b) => a.period - b.period);
    if (sorted.length >= 2) {
      const fast = sorted[0];
      const slow = sorted[sorted.length - 1];
      add('maAlign', 'MA เรียงตัว', fast.value > slow.value ? 1 : -1, 1, `${fast.type}${fast.period} ${fast.value > slow.value ? '>' : '<'} ${slow.type}${slow.period}`);
    }
  }

  // ---- MACD ----
  if (settings.macd.enabled) {
    const m = last(ind.macd.macd);
    const s = last(ind.macd.signal);
    const h = last(ind.macd.hist);
    const hPrev = last(ind.macd.hist, 1);
    if (m !== null && s !== null) {
      let sc = (m > s ? 0.5 : -0.5) + (m > 0 ? 0.3 : -0.3);
      if (h !== null && hPrev !== null) sc += h > hPrev ? 0.2 : -0.2;
      add('macd', 'MACD', sc, 1.5, `MACD ${m > s ? 'ตัดขึ้นเหนือ' : 'อยู่ใต้'} Signal, ${m > 0 ? 'เหนือ' : 'ใต้'} 0, Histogram ${h > hPrev ? 'เพิ่มขึ้น' : 'ลดลง'}`);
    }
  }

  // ---- RSI ----
  if (settings.rsi.enabled) {
    const r = last(ind.rsi);
    if (r !== null) {
      let sc;
      let d;
      if (r >= settings.rsi.overbought) {
        sc = -0.6;
        d = `RSI ${r.toFixed(1)} Overbought — ระวังย่อตัว`;
      } else if (r <= settings.rsi.oversold) {
        sc = 0.6;
        d = `RSI ${r.toFixed(1)} Oversold — มีโอกาสเด้ง`;
      } else {
        sc = (r - 50) / 20;
        d = `RSI ${r.toFixed(1)} ${r > 50 ? 'โมเมนตัมบวก' : 'โมเมนตัมลบ'}`;
      }
      add('rsi', 'RSI', sc, 1, d);
    }
  }

  // ---- Stochastic ----
  if (settings.stoch.enabled) {
    const k = last(ind.stoch.k);
    const dd = last(ind.stoch.d);
    if (k !== null && dd !== null) {
      let sc = k > dd ? 0.4 : -0.4;
      let d = `%K ${k.toFixed(1)} ${k > dd ? '>' : '<'} %D ${dd.toFixed(1)}`;
      if (k <= settings.stoch.oversold && k > dd) {
        sc = 1;
        d += ' — ตัดขึ้นในโซน Oversold';
      } else if (k >= settings.stoch.overbought && k < dd) {
        sc = -1;
        d += ' — ตัดลงในโซน Overbought';
      }
      add('stoch', 'Stochastic', sc, 1, d);
    }
  }

  // ---- SMC ----
  if (settings.smc.enabled && smc) {
    if (smc.trend) {
      const ev = smc.lastEvent;
      add('smcTrend', 'SMC โครงสร้าง', smc.trend, 2, ev ? `${ev.type} ${ev.dir > 0 ? 'ขาขึ้น' : 'ขาลง'} ล่าสุดที่ ${ev.price.toFixed(2)}` : '');
    }
    const pd = smc.premiumDiscount;
    if (pd) {
      let sc = 0;
      if (pd.zone === 'discount') sc = smc.trend > 0 ? 1 : 0.4;
      if (pd.zone === 'premium') sc = smc.trend < 0 ? -1 : -0.4;
      add('smcPD', 'Premium/Discount', sc, 1, `ราคาอยู่โซน ${pd.zone === 'premium' ? 'Premium (แพง)' : pd.zone === 'discount' ? 'Discount (ถูก)' : 'Equilibrium'} ${(pd.position * 100).toFixed(0)}%`);
    }
    const inOB = smc.orderBlocks.find((o) => close <= o.top && close >= o.bottom);
    if (inOB) add('smcOB', 'Order Block', inOB.dir, 1, `ราคาอยู่ใน ${inOB.dir > 0 ? 'Bullish' : 'Bearish'} OB ${inOB.bottom.toFixed(2)}–${inOB.top.toFixed(2)}`);
    const inFVG = smc.fvg.find((g) => close <= g.top && close >= g.bottom);
    if (inFVG) add('smcFVG', 'FVG', inFVG.dir * 0.6, 0.5, `ราคาเข้าเติม ${inFVG.dir > 0 ? 'Bullish' : 'Bearish'} FVG`);
  }

  // ---- Alligator (เมื่อเปิดใช้) ----
  if (ind.alligator) {
    const [j, t, l] = [last(ind.alligator.jaws), last(ind.alligator.teeth), last(ind.alligator.lips)];
    if (j != null && t != null && l != null) {
      const sc = l > t && t > j ? 1 : l < t && t < j ? -1 : 0;
      add('gator', 'Alligator', sc, 1, sc > 0 ? 'Lips > Teeth > Jaws (เทรนด์ขึ้น)' : sc < 0 ? 'Lips < Teeth < Jaws (เทรนด์ลง)' : 'เส้นพันกัน (ตลาดหลับ / ไซด์เวย์)');
    }
  }

  // ---- ข่าว ----
  if (settings.news.enabled && news && news.analyzed.length) {
    add('news', 'ข่าว ForexFactory', news.bias, 2, news.bias > 0.1 ? 'ข่าวโดยรวมกดดัน USD → หนุนทอง' : news.bias < -0.1 ? 'ข่าวโดยรวมหนุน USD → กดดันทอง' : 'ข่าวโดยรวมเป็นกลาง');
  }

  // ---- ข่าวเศรษฐกิจโลกวันนี้ (สงคราม น้ำมัน ดอกเบี้ย ฯลฯ) ----
  if (world && world.total >= 3) {
    add('world', 'ข่าวเศรษฐกิจโลก', world.lean, 1, `วันนี้ ${world.total} ข่าว: หนุนทอง ${world.buy} · กดดัน ${world.sell}`);
  }

  const wSum = parts.reduce((s, p) => s + p.weight, 0);
  const score = wSum ? Math.round((parts.reduce((s, p) => s + p.score * p.weight, 0) / wSum) * 100) : 0;

  let verdict = 'NEUTRAL';
  if (score >= 40) verdict = 'STRONG_BUY';
  else if (score >= 15) verdict = 'BUY';
  else if (score <= -40) verdict = 'STRONG_SELL';
  else if (score <= -15) verdict = 'SELL';

  return { score, verdict, parts, plan: tradePlan(verdict, close, last(ind.atr), smc) };
}

function tradePlan(verdict, close, atrVal, smc) {
  if (!atrVal || verdict === 'NEUTRAL') return null;
  const dir = verdict.includes('BUY') ? 1 : -1;
  let sl = close - dir * 1.5 * atrVal;
  // ถ้ามี OB ฝั่งเดียวกันใกล้ๆ ใช้ขอบ OB เป็น SL
  const ob = smc?.orderBlocks
    .filter((o) => o.dir === dir && (dir > 0 ? o.bottom < close : o.top > close))
    .sort((a, b) => Math.abs(close - (dir > 0 ? a.bottom : a.top)) - Math.abs(close - (dir > 0 ? b.bottom : b.top)))[0];
  if (ob) {
    const obSl = dir > 0 ? ob.bottom - 0.2 * atrVal : ob.top + 0.2 * atrVal;
    if (Math.abs(close - obSl) <= 3 * atrVal) sl = obSl;
  }
  const risk = Math.abs(close - sl);
  return { dir, entry: close, sl, tp1: close + dir * risk * 1.5, tp2: close + dir * risk * 3, atr: atrVal };
}

export const VERDICT_TEXT = {
  STRONG_BUY: { th: 'BUY แรง', cls: 'buy' },
  BUY: { th: 'BUY', cls: 'buy' },
  NEUTRAL: { th: 'รอ / เป็นกลาง', cls: 'neutral' },
  SELL: { th: 'SELL', cls: 'sell' },
  STRONG_SELL: { th: 'SELL แรง', cls: 'sell' },
};
