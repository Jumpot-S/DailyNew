// ติดตามแผนเทรด "ไม้ล่าสุดไม้เดียว" ตามราคาจริง
//
// วงจร:  รอสัญญาณ → เปิดไม้ (Entry/SL/TP) → TP ขั้นบันได + เลื่อน Stop ตาม → ปิดไม้ → รอสัญญาณใหม่
//  - TP เป็นขั้นบันได: TPn = Entry ± n × (ระยะ SL × tpStep) ไปได้เรื่อยๆ
//  - ชน TP1 → เลื่อน Stop มาที่ Entry (กันทุน) · ชน TP2 → Stop ที่ TP1 · ชน TPn → Stop ที่ TP(n-1)
//  - ราคาย้อนกลับมา 1 ขั้น (โดน Stop) → ปิดไม้ล็อกกำไรขั้นก่อนหน้า
//  - โดน SL ก่อนถึง TP1 → ปิดขาดทุน
//  - หลังปิดไม้ ต้องรอสัญญาณ "ใหม่" (สัญญาณกลับเป็นรอ/เป็นกลางก่อน หรือกลับทิศ) จึงเปิดไม้ถัดไป
//
// เก็บสถานะใน localStorage แยกตามสินทรัพย์ + TF เพื่อเปิดแอปใหม่แล้วไม้เดิมยังอยู่

const KEY = 'goldchart.trades.v1';
const HISTORY_MAX = 8;

function loadAll() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}
function saveAll(all) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* โหมดส่วนตัว/พื้นที่เต็ม: ใช้ในหน่วยความจำต่อ */
  }
}

/** ราคาของ TP ขั้นที่ n (n=0 คือ Entry) */
//  (บาง Setup กำหนดราคา TP เองใน t.tps เช่น ตามเส้น MA → ชน TP สุดท้าย = ปิดไม้)
export const tpPrice = (t, n) => (n === 0 ? t.entry : t.tps ? t.tps[Math.min(n, t.tps.length) - 1] : t.entry + t.dir * n * t.step);

/** ถึง TP1 แล้ว Stop อยู่เหนือ Entry เล็กน้อย (10% ของระยะ Entry→TP1) เพื่อไม่ให้ปิดเสมอตัวแล้วเสียค่าสเปรด */
export const BE_FRAC = 0.1;
export const stopPrice = (t) => (t.reached === 0 ? t.sl : t.reached === 1 ? t.entry + BE_FRAC * (tpPrice(t, 1) - t.entry) : tpPrice(t, t.reached - 1));

/** ผลไม้ที่ปิดแล้ว เป็นจำนวน R (ระยะ SL) */
const allHit = (t) => !!t.tps && t.reached >= t.tps.length;
const exitPrice = (t) => (t.cut != null ? t.cut : allHit(t) ? t.tps[t.tps.length - 1] : stopPrice(t));
const resultR = (t) => (t.cut != null ? ((t.cut - t.entry) * t.dir) / t.risk : t.reached === 0 ? -1 : ((exitPrice(t) - t.entry) * t.dir) / t.risk);

export class TradeTracker {
  constructor() {
    this.all = loadAll();
    this.key = '';
  }

  /** เลือกชุดสินทรัพย์/TF ที่ใช้อยู่ */
  use(symbol, timeframe, offset = 0) {
    this.key = `${symbol}|${timeframe}`;
    const s = this.state;
    // เปลี่ยนค่าปรับราคา (price offset) → ไม้เดิมคำนวณจากราคาคนละฐาน ล้างทิ้ง
    if (s.active && (s.active.offset || 0) !== offset) s.active = null;
    this.offset = offset;
  }

  get state() {
    if (!this.all[this.key]) this.all[this.key] = { active: null, armed: true, lastVerdictDir: 0, history: [] };
    return this.all[this.key];
  }

  get active() {
    return this.state.active;
  }
  get history() {
    return this.state.history;
  }

  /** ล้างไม้ปัจจุบัน แล้วรอสัญญาณใหม่ */
  reset() {
    const s = this.state;
    s.active = null;
    s.armed = false;
    saveAll(this.all);
  }

  /**
   * อัปเดตจากแท่งเทียนล่าสุด + สัญญาณปัจจุบัน
   * @returns {{ event: null | 'open' | 'tp' | 'close' }}
   */
  update(bars, signal, opts = {}) {
    const s = this.state;
    if (!bars.length) return { event: null };
    let event = null;

    // 1) มีไม้อยู่ → ไล่เช็ก TP / Stop ทุกแท่งตั้งแต่เข้าไม้
    if (s.active) event = this._walk(s, bars);

    // กติกาตัดไม้เมื่อแนวโน้มล้มเหลว (เช่น แท่งปิดสวนฝั่ง EMA100) → ปิดที่ราคาปัจจุบัน
    if (s.active?.cutEma && signal?.cut?.[s.active.dir] && bars.length > 1 && bars[bars.length - 2].time >= s.active.openT) {
      s.active.cut = bars[bars.length - 1].close;
      event = this._close(s, bars[bars.length - 1].time);
    }

    // 2) ปลดล็อกรอบใหม่: สัญญาณต้องกลับเป็นกลาง หรือกลับทิศ
    const vDir = !signal || signal.verdict === 'NEUTRAL' ? 0 : signal.verdict.includes('BUY') ? 1 : -1;
    if (!s.active && !s.armed) {
      const closedDir = s.history[0]?.dir || 0;
      if (vDir === 0 || vDir === -closedDir) s.armed = true;
    }

    // 3) ไม่มีไม้ + ปลดล็อกแล้ว + มีสัญญาณ BUY/SELL + มีแผน → เปิดไม้ใหม่ที่ราคาปัจจุบัน
    if (!s.active && s.armed && vDir !== 0 && signal.plan) {
      const p = signal.plan;
      const last = bars[bars.length - 1];
      const risk = Math.abs(p.entry - p.sl);
      if (risk > 0) {
        s.active = {
          dir: p.dir,
          entry: p.entry,
          sl: p.sl,
          risk,
          step: p.step > 0 ? p.step : risk * (opts.tpStep || 1),
          slBy: p.slBy || '',
          tpBy: p.tpBy || '',
          tps: p.tps?.length ? [...p.tps] : null,
          cutEma: !!p.cutEma,
          reached: 0,
          best: p.entry,
          openT: last.time,
          openWall: Date.now(),
          checkedT: last.time,
          strong: signal.verdict.startsWith('STRONG'),
          offset: this.offset || 0,
        };
        s.armed = false;
        event = 'open';
        // ไม้ Limit: แท่งที่เติมคำสั่งทะลุ SL ไปแล้ว = แพ้ทันที
        if (p.limit && (p.dir > 0 ? last.low <= p.sl : last.high >= p.sl)) this._close(s, last.time);
      }
    }
    s.lastVerdictDir = vDir;
    if (event) saveAll(this.all);
    return { event };
  }

  _walk(s, bars) {
    const t = s.active;
    let event = null;
    // แท่งที่เข้าไม้: ราคาก่อนเข้าไม้ไม่นับ จึงใช้แค่ราคาปิด (ราคาปัจจุบัน) · แท่งหลังจากนั้นใช้ High/Low
    for (const b of bars) {
      if (b.time < t.checkedT) continue;
      // Stop ที่ใช้เช็กแท่งนี้ = Stop ตอนเริ่มแท่ง (ไม่ใช้ Stop ที่เพิ่งเลื่อนในแท่งเดียวกัน เพราะไม่รู้ลำดับ High/Low)
      if (t.barT !== b.time) {
        t.barT = b.time;
        t.barStop = stopPrice(t);
      }
      const pts = b.time === t.openT ? [b.close] : t.dir > 0 ? [b.low, b.high, b.close] : [b.high, b.low, b.close];
      // ระมัดระวัง: เช็ก Stop ก่อน แล้วค่อยเช็ก TP ในแท่งเดียวกัน
      const adverse = t.dir > 0 ? Math.min(...pts) : Math.max(...pts);
      const favor = t.dir > 0 ? Math.max(...pts) : Math.min(...pts);
      if (this._hitStop(t, adverse, t.barStop)) return this._close(s, b.time);
      const r = this._climb(t, favor);
      if (r) event = 'tp';
      if (allHit(t)) return this._close(s, b.time); // ถึง TP สุดท้ายที่กำหนดไว้
      // ขึ้นขั้นใหม่แล้วราคาปิดย้อนลงมาโดน Stop ใหม่ในแท่งเดียวกัน
      if (r && this._hitStop(t, b.close)) return this._close(s, b.time);
      t.checkedT = b.time;
    }
    return event;
  }

  _hitStop(t, price, st = stopPrice(t)) {
    return t.dir > 0 ? price <= st : price >= st;
  }

  _climb(t, price) {
    if (t.dir > 0 ? price > t.best : price < t.best) t.best = price;
    let n;
    if (t.tps) {
      n = t.reached;
      while (n < t.tps.length && (price - t.tps[n]) * t.dir >= 0) n++;
    } else n = Math.floor(((price - t.entry) * t.dir) / t.step + 1e-9);
    if (n > t.reached) {
      t.reached = n;
      return true;
    }
    return false;
  }

  _close(s, time) {
    const t = s.active;
    s.history.unshift({
      dir: t.dir,
      entry: t.entry,
      exit: exitPrice(t),
      final: allHit(t),
      cut: t.cut != null,
      reached: t.reached,
      r: resultR(t),
      openT: t.openT,
      closeT: time,
      closeWall: Date.now(),
    });
    s.history.length = Math.min(s.history.length, HISTORY_MAX);
    s.active = null;
    s.armed = false;
    return 'close';
  }
}
