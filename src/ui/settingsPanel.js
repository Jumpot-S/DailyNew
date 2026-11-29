// หน้าต่างตั้งค่า Indicator / SMC / ข่าว
import { MA_TYPES } from '../core/config.js';
import { resetSettings } from '../core/storage.js';

const sw = (path, label, checked) => `<label class="switch"><input type="checkbox" data-path="${path}" ${checked ? 'checked' : ''}/> ${label}</label>`;
const num = (path, label, value, min = 1, max = 500, step = 1) =>
  `<label class="field">${label}<input type="number" data-path="${path}" value="${value}" min="${min}" max="${max}" step="${step}"/></label>`;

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
        <select data-path="ma.${i}.type" aria-label="ชนิด MA ${i + 1}">${MA_TYPES.map((t) => `<option value="${t.id}" ${t.id === m.type ? 'selected' : ''}>${t.label}</option>`).join('')}</select>
        <input type="number" data-path="ma.${i}.period" value="${m.period}" min="1" max="1000" aria-label="คาบ MA ${i + 1}"/>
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
          <h3>Moving Average 6 เส้น</h3>
          ${maRows}
        </div>

        <div class="fieldset">
          <h3>MACD ${sw('macd.enabled', '', s.macd.enabled)}</h3>
          <div class="grid-fields">
            ${num('macd.fast', 'Fast EMA', s.macd.fast)}
            ${num('macd.slow', 'Slow EMA', s.macd.slow)}
            ${num('macd.signal', 'Signal', s.macd.signal)}
          </div>
        </div>

        <div class="fieldset">
          <h3>RSI ${sw('rsi.enabled', '', s.rsi.enabled)}</h3>
          <div class="grid-fields">
            ${num('rsi.period', 'Period', s.rsi.period)}
            ${num('rsi.overbought', 'Overbought', s.rsi.overbought, 50, 100)}
            ${num('rsi.oversold', 'Oversold', s.rsi.oversold, 0, 50)}
          </div>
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
    form.querySelectorAll('[data-path]').forEach((inp) => {
      let v;
      if (inp.type === 'checkbox') v = inp.checked;
      else if (inp.type === 'number' || inp.dataset.path.endsWith('.width')) v = Math.max(Number(inp.min || 0), Number(inp.value) || 0);
      else v = inp.value;
      setPath(s, inp.dataset.path, v);
    });
    s.news.currencies = [...form.querySelectorAll('[data-ccy]')].filter((i) => i.checked).map((i) => i.dataset.ccy);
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
