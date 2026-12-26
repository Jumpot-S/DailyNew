// หน้าต่างตั้งค่า Indicator / SMC / ข่าว
import { SL_MODES, TP_MODES } from '../analysis/signal.js';
import { SETUPS, SETUP_DIRS, applyPreset, restorePreset } from '../setups/setup1.js';
import { MA_TYPES, PRICE_SOURCES, LINE_STYLES, SYMBOLS } from '../core/config.js';
import { resetSettings } from '../core/storage.js';

const sw = (path, label, checked) => `<label class="switch"><input type="checkbox" data-path="${path}" ${checked ? 'checked' : ''}/> ${label}</label>`;
const num = (path, label, value, min = 1, max = 500, step = 1) =>
  `<label class="field">${label}<input type="number" data-path="${path}" value="${value}" min="${min}" max="${max}" step="${step}"/></label>`;

// แถวตั้งค่าเส้น Levels: เปิด/ปิด · ค่าระดับ (คั่นด้วย ,) · สี · รูปแบบเส้น
const levelsRow = (key, lv) => `
  <div class="levels-row">
    ${sw(`${key}.levels.show`, 'เส้น Levels', lv.show)}
    <label class="field lv-values">ระดับ (คั่นด้วย ,)<input type="text" class="input" data-path="${key}.levels.values" value="${lv.values}" inputmode="decimal" placeholder="เช่น 70,50,30"/></label>
    <label class="field">สี<input type="color" data-path="${key}.levels.color" value="${lv.color}"/></label>
    <label class="field">รูปแบบ<select class="input" data-path="${key}.levels.style">${LINE_STYLES.map((x) => `<option value="${x.id}" ${x.id === lv.style ? 'selected' : ''}>${x.label}</option>`).join('')}</select></label>
  </div>`;

function setPath(obj, path, value) {
  const keys = path.split('.');
  let o = obj;
  for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]];
  o[keys[keys.length - 1]] = value;
}

export function openSettings(settings, onSave) {
  const dlg = document.getElementById('settingsDialog');
  const s = JSON.parse(JSON.stringify(settings));

  const maRows = s.ma
    .map(
      (m, i) => `<div class="ma-row">
        <input type="checkbox" class="ma-check" data-path="ma.${i}.enabled" ${m.enabled ? 'checked' : ''} aria-label="เปิด MA ${i + 1}" style="accent-color:var(--gold);width:18px;height:18px"/>
        <input type="number" data-path="ma.${i}.period" value="${m.period}" min="1" max="5000" aria-label="คาบ MA ${i + 1}" title="คาบ (Period)"/>
        <select data-path="ma.${i}.type" aria-label="วิธีการ MA ${i + 1}" title="วิธีการ (Method)">${MA_TYPES.map((t) => `<option value="${t.id}" ${t.id === m.type ? 'selected' : ''}>${t.label}</option>`).join('')}</select>
        <select data-path="ma.${i}.source" aria-label="ใช้กับ MA ${i + 1}" title="ใช้กับ (Apply to)">${PRICE_SOURCES.map((t) => `<option value="${t.id}" ${t.id === (m.source || 'close') ? 'selected' : ''}>${t.label}</option>`).join('')}</select>
        <input type="color" data-path="ma.${i}.color" value="${m.color}" aria-label="สี MA ${i + 1}"/>
        <select data-path="ma.${i}.width" aria-label="ความหนา MA ${i + 1}">${[1, 2, 3].map((w) => `<option value="${w}" ${w === m.width ? 'selected' : ''}>${w}px</option>`).join('')}</select>
      </div>`,
    )
    .join('');

  const ccys = ['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'CHF', 'AUD', 'CAD', 'NZD'];

  dlg.innerHTML = `
    <form method="dialog" id="settingsForm">
      <div class="sheet-head"><h2>ตั้งค่า</h2><button type="button" class="icon-btn" data-close aria-label="ปิด"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
      <div class="sheet-body">
        <div class="fieldset">
          <h3>Setup สำเร็จรูป (ตั้งค่าให้ทั้งชุด)</h3>
          <label class="field">เลือก Setup<select class="input" data-path="setup.active">${SETUPS.map((x) => `<option value="${x.id}" ${x.id === s.setup.active ? 'selected' : ''}>${x.label}</option>`).join('')}</select></label>
          <label class="field">ทิศทางที่เทรด<select class="input" data-path="setup.dir">${SETUP_DIRS.map(([v, l]) => `<option value="${v}" ${v === s.setup.dir ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <p class="hint"><b>Setup 1</b> เมื่อกด "บันทึก" แอปจะตั้งให้: EMA 20/50/200 · SMC เฉพาะ BOS/CHoCH + Liquidity · Elliott Wave · โซน Supply/Demand · กรอบเวลา M15 (หรือ M5) แล้วแสดงเช็กลิสต์ 7 ข้อในหน้า "สัญญาณ": ① โครงสร้าง H1/H4/D1 ② EMA ③ รอราคากลับเข้าโซน Supply ④ Price Action M1 ⑤ Breakout &amp; Retest ⑥ S/R Flip (ตรวจ M5 และ M15 พร้อมกัน ผ่านเมื่อกรอบใดกรอบหนึ่งเจอ) ⑦ Run Trend · เปิดไม้เมื่อข้อ ①–④ ผ่านครบ (SL หลังโซน, TP ขั้นบันได) · ข้อ ⑤⑥ = สัญญาณเติมไม้ · เลือก "ไม่ใช้ Setup" เพื่อคืนค่าที่ตั้งไว้เดิม</p>
          <p class="hint"><b>Setup 2</b>: ตั้งค่าเส้นและอินดิเคเตอร์ให้ · สัญญาณ BUY/SELL และ SL/TP ใช้การคำนวณของระบบ (ใช้ได้ทุกกรอบเวลา)</p>
          <p class="hint"><b>Setup 3</b> (1m – 1H): ① เช็กเทรนด์ SMA 253 บน H1 (เหนือ = ย่อ Buy · ต่ำกว่า = ยกตัว Sell) ② ไล่หา TF ที่ใกล้เส้น 1440 (ขาว) / 720 (ม่วง) ที่สุด ③ วางออเดอร์รอที่เส้น SL พ้น High/Low ของ TF นั้น · ตามเทรนด์ TP ไกล สวนเทรนด์เก็บสั้น</p>
          <p class="hint"><b>Setup 4</b> (1m): EMA 20 เขียว · 50 เหลือง · 100 แดง เรียงตัวไม่พันกัน → ย่อ/ดีดมาที่ 20/50 → Williams Fractal ยืนยัน → เข้าตามเทรนด์ · SL / TP ใช้การคำนวณของระบบ (หัวข้อวิธีคำนวณ SL/TP)</p>
          <p class="hint"><b>Setup 5</b> (Claude เลือก): เทรนด์รายวันชัด (ปิด &gt; EMA50 &gt; EMA200 หรือกลับด้าน) → H1 ปิดเบรกกรอบ 5 วัน → SMA60/Smoothed200 ตรงทิศ · SL จากโครงสร้าง TP ขั้นบันได · สัญญาณเกิดไม่บ่อย และไม่รับประกันกำไร</p>
        </div>

        <div class="fieldset">
          <h3>Moving Average 6 เส้น</h3>
          <div class="ma-row ma-head"><span></span><span>คาบ</span><span>วิธีการ</span><span>ใช้กับ</span><span>สี</span><span>หนา</span></div>
          ${maRows}
        </div>

        <div class="fieldset">
          <h3>Alligator ${sw('alligator.enabled', '', s.alligator.enabled)}</h3>
          ${[['jaws', 'Jaws'], ['teeth', 'Teeth'], ['lips', 'Lips']]
            .map(([k, label]) => `<div class="gator-row"><b style="color:${s.alligator[k].color}">${label}</b>
              <label class="field">Period<input type="number" data-path="alligator.${k}.period" value="${s.alligator[k].period}" min="1" max="500"/></label>
              <label class="field">Shift<input type="number" data-path="alligator.${k}.shift" value="${s.alligator[k].shift}" min="0" max="100"/></label>
              <label class="field">สี<input type="color" data-path="alligator.${k}.color" value="${s.alligator[k].color}"/></label></div>`)
            .join('')}
          <div class="grid-fields">
            <label class="field">แสดงที่<select class="input" data-path="alligator.placement">${[['main', 'กราฟหลัก (ซ้อนบนแท่งเทียน)'], ['macd', 'ร่วมกับ MACD'], ['rsi', 'ร่วมกับ RSI'], ['stoch', 'ร่วมกับ Stochastic'], ['own', 'แยกเป็นกราฟย่อยใหม่']]
              .map(([v, l]) => `<option value="${v}" ${v === (s.alligator.placement || 'own') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
            <label class="field">วิธีการ<select class="input" data-path="alligator.type">${MA_TYPES.map((t) => `<option value="${t.id}" ${t.id === s.alligator.type ? 'selected' : ''}>${t.label}</option>`).join('')}</select></label>
            <label class="field">ใช้กับ<select class="input" data-path="alligator.source">${PRICE_SOURCES.map((t) => `<option value="${t.id}" ${t.id === s.alligator.source ? 'selected' : ''}>${t.label}</option>`).join('')}</select></label>
            <label class="field">ความหนา<select class="input" data-path="alligator.width">${[1, 2, 3].map((w) => `<option value="${w}" ${w === s.alligator.width ? 'selected' : ''}>${w}px</option>`).join('')}</select></label>
          </div>
          <p class="hint">ค่ามาตรฐาน Bill Williams: 13/8, 8/5, 5/3 · SMMA · Median Price (HL/2) — เส้นถูกเลื่อนไปข้างหน้าตาม Shift (แสดงถึงแท่งล่าสุด) · ถ้าซ้อนบน MACD/RSI/Stochastic จะใช้แกนราคาด้านซ้ายแยกต่างหาก</p>
        </div>

        <div class="fieldset">
          <h3>MACD ${sw('macd.enabled', '', s.macd.enabled)}</h3>
          <div class="grid-fields">
            ${num('macd.fast', 'Fast EMA', s.macd.fast)}
            ${num('macd.slow', 'Slow EMA', s.macd.slow)}
            ${num('macd.signal', 'Signal', s.macd.signal)}
          </div>
          <div class="toggles line-toggles">
            <label class="switch">${'<input type="checkbox" data-path="macd.lines.macd" ' + (s.macd.lines.macd ? 'checked' : '') + '/>'} เส้น MACD <input type="color" data-path="macd.lines.macdColor" value="${s.macd.lines.macdColor}" aria-label="สีเส้น MACD"/></label>
            <label class="switch">${'<input type="checkbox" data-path="macd.lines.signal" ' + (s.macd.lines.signal ? 'checked' : '') + '/>'} เส้น Signal <input type="color" data-path="macd.lines.signalColor" value="${s.macd.lines.signalColor}" aria-label="สีเส้น Signal"/></label>
            ${sw('macd.lines.hist', 'Histogram', s.macd.lines.hist)}
          </div>
          ${levelsRow('macd', s.macd.levels)}
        </div>

        <div class="fieldset">
          <h3>RSI ${sw('rsi.enabled', '', s.rsi.enabled)}</h3>
          <div class="grid-fields">
            ${num('rsi.period', 'Period', s.rsi.period)}
            ${num('rsi.overbought', 'Overbought', s.rsi.overbought, 50, 100)}
            ${num('rsi.oversold', 'Oversold', s.rsi.oversold, 0, 50)}
          </div>
          ${levelsRow('rsi', s.rsi.levels)}
        </div>

        <div class="fieldset">
          <h3>Stochastic ${sw('stoch.enabled', '', s.stoch.enabled)}</h3>
          <div class="grid-fields">
            ${num('stoch.k', '%K Period', s.stoch.k)}
            ${num('stoch.kSmooth', '%K Smooth', s.stoch.kSmooth)}
            ${num('stoch.d', '%D Period', s.stoch.d)}
            ${num('stoch.overbought', 'Overbought', s.stoch.overbought, 50, 100)}
            ${num('stoch.oversold', 'Oversold', s.stoch.oversold, 0, 50)}
          </div>
          <div class="toggles line-toggles">
            <label class="switch">${'<input type="checkbox" data-path="stoch.lines.k" ' + (s.stoch.lines.k ? 'checked' : '') + '/>'} เส้น %K <input type="color" data-path="stoch.lines.kColor" value="${s.stoch.lines.kColor}" aria-label="สีเส้น %K"/></label>
            <label class="switch">${'<input type="checkbox" data-path="stoch.lines.d" ' + (s.stoch.lines.d ? 'checked' : '') + '/>'} เส้น %D <input type="color" data-path="stoch.lines.dColor" value="${s.stoch.lines.dColor}" aria-label="สีเส้น %D"/></label>
          </div>
          ${levelsRow('stoch', s.stoch.levels)}
        </div>

        <div class="fieldset">
          <h3>เครื่องมือวาด</h3>
          <div class="toggles">
            ${sw('countdown', 'นับถอยหลังปิดแท่ง (ใต้ป้ายราคา)', s.countdown)}
            ${sw('drawing.showToolbar', 'แสดงกล่องเครื่องมือบนกราฟ', s.drawing.showToolbar)}
            ${sw('drawing.magnet', 'แม่เหล็ก (ดูดเข้าราคา O/H/L/C)', s.drawing.magnet)}
            ${sw('drawing.extend', 'ยืดกล่อง/เส้นเทรนด์ไปทางขวา (เห็นได้ทุก TF)', s.drawing.extend)}
          </div>
        </div>

        <div class="fieldset">
          <h3>เส้น Entry / TP / SL บนกราฟ ${sw('plan.showLines', '', s.plan.showLines)}</h3>
          <div class="toggles">
            ${sw('plan.showEntry', 'Entry', s.plan.showEntry)}
            ${sw('plan.showTP', 'TP ขั้นบันได', s.plan.showTP)}
            ${sw('plan.showSL', 'SL / Stop', s.plan.showSL)}
          </div>
          <h4 style="margin:10px 0 4px;font-size:.9em">วิธีคำนวณ SL</h4>
          <label class="field">วิธี<select class="input" data-path="plan.slMode">${SL_MODES.map(([v, l]) => `<option value="${v}" ${v === s.plan.slMode ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <div class="toggles">
            ${sw('plan.srcOB', 'Order Block', s.plan.srcOB)}
            ${sw('plan.srcSD', 'โซน S/D', s.plan.srcSD)}
            ${sw('plan.srcFVG', 'FVG', s.plan.srcFVG)}
            ${sw('plan.srcSwing', 'Swing', s.plan.srcSwing)}
          </div>
          <div class="grid-fields">
            ${num('plan.slAtr', 'SL แบบ ATR (× ATR)', s.plan.slAtr, 0.3, 10, 0.1)}
            ${num('plan.slBuf', 'เผื่อหลังโครงสร้าง (× ATR)', s.plan.slBuf, 0, 3, 0.05)}
            ${num('plan.slMin', 'SL ใกล้สุด (× ATR)', s.plan.slMin, 0, 5, 0.1)}
            ${num('plan.slMax', 'SL ไกลสุด (× ATR)', s.plan.slMax, 0.5, 15, 0.5)}
          </div>
          <p class="hint">แหล่งโครงสร้างใช้เมื่อเลือก "อัตโนมัติ" · ถ้าไม่พบโครงสร้างที่อยู่ในช่วงใกล้สุด–ไกลสุด จะกลับไปใช้ SL แบบ ATR</p>
          <h4 style="margin:10px 0 4px;font-size:.9em">วิธีคำนวณ TP</h4>
          <label class="field">วิธี<select class="input" data-path="plan.tpMode">${TP_MODES.map(([v, l]) => `<option value="${v}" ${v === s.plan.tpMode ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <div class="grid-fields">
            ${num('plan.tpStep', 'ระยะต่อขั้น (× ระยะ SL)', s.plan.tpStep ?? 1, 0.25, 10, 0.25)}
            ${num('plan.tpAtr', 'ระยะต่อขั้นแบบ ATR (× ATR)', s.plan.tpAtr, 0.3, 20, 0.1)}
          </div>
          <p class="hint">ถึง TP1 → เลื่อน Stop มาที่ Entry +10% ของระยะถึง TP1 · ถึง TP2 → Stop ที่ TP1 … ย้อนโดน Stop = ปิดไม้ แล้วรอสัญญาณใหม่</p>
        </div>

        <div class="fieldset">
          <h3>ปรับราคาให้ตรงโบรก</h3>
          <div class="grid-fields">
            <label class="field">${SYMBOLS.find((x) => x.id === s.symbol)?.label || s.symbol} บวก/ลบ ($)
              <input type="number" step="0.01" min="-100000" id="priceOffset" value="${s.priceOffset[s.symbol] || 0}"/>
            </label>
          </div>
          <p class="hint">ถ้าราคาต่างจากโบรก/TradingView ให้ใส่ส่วนต่าง เช่น โบรก 2650.40 แอป 2648.10 → ใส่ 2.30</p>
        </div>

        <div class="fieldset">
          <h3>Volume Profile (ชิดซ้ายกราฟ) ${sw('volumeProfile.enabled', '', s.volumeProfile.enabled)}</h3>
          <div class="toggles">
            ${sw('volumeProfile.showPOC', 'POC (ปริมาณสูงสุด)', s.volumeProfile.showPOC)}
            ${sw('volumeProfile.showVA', 'Value Area (VAH/VAL)', s.volumeProfile.showVA)}
          </div>
          <div class="grid-fields" style="margin-top:8px">
            ${num('volumeProfile.rows', 'จำนวนแท่งราคา (rows)', s.volumeProfile.rows, 10, 200)}
            ${num('volumeProfile.widthPct', 'ความกว้างสูงสุด (% ของกราฟ)', s.volumeProfile.widthPct, 10, 60)}
            ${num('volumeProfile.hvnPct', 'HVN: ≥ % ของ POC (สีเหลือง)', s.volumeProfile.hvnPct, 30, 100)}
          </div>
          <p class="hint">คำนวณจากช่วงที่มองเห็นอยู่ เลื่อน/ซูมกราฟแล้วโปรไฟล์ปรับตามอัตโนมัติ · สีเหลือง = HVN (ราคามักรับ/ต้านที่โซนนี้) · เขียว = ปริมาณซื้อจริง (taker buy) · แดง = ปริมาณขายจริง</p>
        </div>

        <div class="fieldset">
          <h3>โซน Supply / Demand ${sw('zones.enabled', '', s.zones.enabled)}</h3>
          <div class="toggles">
            ${sw('zones.showTested', 'แสดงโซนที่ถูกทดสอบแล้ว', s.zones.showTested)}
            ${sw('zones.showBroken', 'แสดงโซนที่พังแล้ว (จาง)', s.zones.showBroken)}
          </div>
          <div class="grid-fields" style="margin-top:8px">
            ${num('zones.strength', 'ความแรง impulse (× ATR)', s.zones.strength, 0.8, 5, 0.1)}
            ${num('zones.maxZones', 'จำนวนโซนต่อฝั่ง', s.zones.maxZones, 1, 10)}
          </div>
          <p class="hint">🟩 Demand = โซนที่แรงซื้อเคยพุ่งออก (รอซื้อ) · 🟥 Supply = โซนที่แรงขายเคยพุ่งลง (รอขาย) · กรอบทึบ = ยังไม่เคยถูกทดสอบ (แข็งแรงสุด) · กรอบประ = ถูกทดสอบแล้ว · พังเมื่อราคาปิดทะลุโซน</p>
        </div>

        <div class="fieldset">
          <h3>Elliott Wave (อัตโนมัติ) ${sw('elliott.enabled', '', s.elliott.enabled)}</h3>
          <div class="toggles">
            ${sw('elliott.showTargets', 'เป้าหมาย Fibonacci + จุดยกเลิก', s.elliott.showTargets)}
            ${sw('elliott.showZigzag', 'เส้น Zigzag โครงรวม', s.elliott.showZigzag)}
          </div>
          <div class="grid-fields" style="margin-top:8px">
            ${num('elliott.depth', 'ความละเอียด (แท่งซ้าย-ขวาของ pivot)', s.elliott.depth, 2, 30)}
            ${num('elliott.lookback', 'ดูย้อนหลัง (แท่ง)', s.elliott.lookback, 100, 3000, 50)}
          </div>
          <p class="hint">หา Impulse 1-2-3-4-5 ล่าสุดที่ผ่านกฎ (W2 ไม่ย่อเกินต้นคลื่น 1 · W3 ไม่สั้นสุด · W4 ไม่ล้ำโซน W1) แล้วต่อด้วยคลื่นแก้ A-B-C · ค่า depth มาก = นับคลื่นใหญ่ขึ้น (เหมาะ TF สูง) · เป็นการประมาณอัตโนมัติ ไม่ใช่คำตอบตายตัว</p>
        </div>

        <div class="fieldset">
          <h3>Williams Fractal ${sw('fractal.enabled', '', s.fractal.enabled)}</h3>
          <p class="hint">ลูกศรเขียว = Fractal ขาขึ้น (ก้น) · แดง = ขาลง (ยอด) · Period 2 ยืนยันหลังแท่งปิด 2 แท่ง</p>
        </div>
        <div class="fieldset">
          <h3>VWAP รายวัน ${sw('vwap.enabled', '', s.vwap.enabled)}</h3>
          <div class="grid-fields">
            <label class="field">สี<input type="color" data-path="vwap.color" value="${s.vwap.color}"/></label>
            <label class="field">ความหนา<select class="input" data-path="vwap.width">${[1, 2, 3].map((w) => `<option value="${w}" ${w === s.vwap.width ? 'selected' : ''}>${w}px</option>`).join('')}</select></label>
          </div>
          <p class="hint">รีเซ็ตทุก 00:00 UTC · ใช้กับ TF ต่ำกว่า 1D</p>
        </div>

        <div class="fieldset">
          <h3>Smart Money Concepts ${sw('smc.enabled', '', s.smc.enabled)}</h3>
          <div class="toggles">
            ${sw('smc.structure', 'BOS / CHoCH', s.smc.structure)}
            ${sw('smc.orderBlocks', 'Order Block', s.smc.orderBlocks)}
            ${sw('smc.fvg', 'Fair Value Gap', s.smc.fvg)}
            ${sw('smc.liquidity', 'Liquidity (EQH/EQL)', s.smc.liquidity)}
            ${sw('smc.premiumDiscount', 'Premium / Discount', s.smc.premiumDiscount)}
          </div>
          <div class="grid-fields" style="margin-top:8px">
            ${num('smc.swingLength', 'Swing length', s.smc.swingLength, 2, 50)}
            ${num('smc.maxZones', 'โซนสูงสุดต่อฝั่ง', s.smc.maxZones, 1, 20)}
          </div>
        </div>

        <div class="fieldset">
          <h3>ข่าว ForexFactory ${sw('news.enabled', '', s.news.enabled)}</h3>
          <div class="grid-fields">
            <label class="field">ความแรงขั้นต่ำ
              <select class="input" data-path="news.minImpact">
                ${['Low', 'Medium', 'High'].map((i) => `<option ${i === s.news.minImpact ? 'selected' : ''}>${i}</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="toggles" style="margin-top:8px" id="ccyToggles">
            ${ccys.map((c) => `<label class="switch"><input type="checkbox" data-ccy="${c}" ${s.news.currencies.includes(c) ? 'checked' : ''}/> ${c}</label>`).join('')}
          </div>
        </div>
      </div>
      <div class="sheet-foot">
        <button type="button" class="btn" id="btnReset">คืนค่าเริ่มต้น</button>
        <button type="submit" class="btn btn-primary">บันทึก</button>
      </div>
    </form>`;

  const form = dlg.querySelector('form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const prevSetup = settings.setup?.active || 'none';
    form.querySelectorAll('[data-path]').forEach((inp) => {
      let v;
      if (inp.type === 'checkbox') v = inp.checked;
      else if (inp.type === 'number' || inp.dataset.path.endsWith('.width')) v = Math.max(Number(inp.min || 0), Number(inp.value) || 0);
      else v = inp.value;
      setPath(s, inp.dataset.path, v);
    });
    const off = Number(form.querySelector('#priceOffset').value) || 0;
    s.priceOffset = { ...s.priceOffset, [s.symbol]: off };
    s.news.currencies = [...form.querySelectorAll('[data-ccy]')].filter((i) => i.checked).map((i) => i.dataset.ccy);
    const next = s.setup.active;
    if (next !== prevSetup) {
      const dirUntouched = s.setup.dir === (settings.setup?.dir || 'sell');
      if (prevSetup !== 'none') restorePreset(s); // คืนค่าเดิมก่อนสลับ Setup
      if (next !== 'none') {
        applyPreset(s, next);
        if (dirUntouched) s.setup.dir = ['setup2', 'setup3', 'setup4', 'setup5'].includes(next) ? 'auto' : 'sell';
      }
    }
    dlg.close();
    onSave(s);
  });
  form.querySelector('[data-close]').addEventListener('click', () => dlg.close());
  form.querySelector('#btnReset').addEventListener('click', () => {
    const d = resetSettings();
    d.symbol = settings.symbol;
    d.timeframe = settings.timeframe;
    dlg.close();
    onSave(d);
  });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close();
  });
  dlg.showModal();
}
