// จุดเริ่มต้นของแอป: เชื่อมข้อมูล → คำนวณ → แสดงผล
import { loadSettings, saveSettings } from './core/storage.js';
import { fmtNum } from './core/format.js';
import { fetchKlines, streamKlines } from './data/binance.js';
import { loadNews } from './data/news.js';
import { loadWorldIndex, loadWorldDay, digest } from './data/worldNews.js';
import { computeIndicators } from './indicators/index.js';
import { analyzeSMC } from './smc/index.js';
import { summarizeNews } from './analysis/newsImpact.js';
import { buildSignal } from './analysis/signal.js';
import { getMTF } from './data/mtf.js';
import { SETUP1_REV, SETUP1_WANT, SETUP2_REV, setup1Display, analyzeHTF, applyPreset, evaluateSetup1 } from './setups/setup1.js';
import { SETUP3_REV, SETUP3_WANT, evaluateSetup3 } from './setups/setup3.js';
import { evaluateSetup4 } from './setups/setup4.js';
import { SETUP5_WANT, evaluateSetup5 } from './setups/setup5.js';
import { TradeTracker } from './analysis/tradeTracker.js';
import { ChartManager } from './chart/chartManager.js';
import { DrawingLayer } from './drawing/layer.js';
import { initDrawToolbar } from './drawing/toolbar.js';
import { markTf, initToolbar, updateTicker, resetTicker, setStatus } from './ui/toolbar.js';
import { renderSignal } from './ui/signalPanel.js';
import { renderNews } from './ui/newsPanel.js';
import { renderWorld } from './ui/worldPanel.js';
import { openSettings } from './ui/settingsPanel.js';
import { initPWA } from './ui/pwa.js';
import { initMobileNav } from './ui/mobileNav.js';

const tracker = new TradeTracker();
const state = {
  settings: loadSettings(),
  bars: [],
  ind: null,
  smc: null,
  newsData: null, // { events, source, fetchedAt }
  newsSummary: null,
  newsError: '',
  signal: null,
  world: { index: null, day: null, today: null, selected: null, loading: false, error: '' },
  stopStream: null,
  setupData: { htf: {}, m1: null, m5: null, m15: null },
  setupResult: null,
  loadToken: 0,
};

const $ = (id) => document.getElementById(id);
const panels = { signal: $('signalPanel'), news: $('newsPanel'), world: $('worldPanel') };

const chart = new ChartManager({
  main: $('paneMain'),
  macd: $('paneMacd'),
  rsi: $('paneRsi'),
  stoch: $('paneStoch'),
  gator: $('paneGator'),
  legend: $('legend'),
});
window.__chart = chart; // สำหรับดีบัก

// ---------------- เครื่องมือวาด ----------------
let drawBar = null;
const drawLayer = new DrawingLayer($('paneMain'), chart.main, chart.candles, { onChange: () => drawBar?.sync() });
window.__draw = drawLayer;
// ผู้ที่เปิด Setup 2 ค้างไว้: อัปเดตเป็นค่าชุดใหม่ (ค่าเดิมก่อนใช้ Setup ยังสำรองไว้)
if (state.settings.setup?.active === 'setup2' && state.settings.setup.rev !== SETUP2_REV) {
  applyPreset(state.settings, 'setup2');
  saveSettings(state.settings);
}
if (state.settings.setup?.active === 'setup3' && state.settings.setup.rev3 !== SETUP3_REV) {
  applyPreset(state.settings, 'setup3');
  saveSettings(state.settings);
}
if (state.settings.setup?.active === 'setup1' && state.settings.setup.rev1 !== SETUP1_REV) {
  setup1Display(state.settings);
  saveSettings(state.settings);
}
drawLayer.magnet = state.settings.drawing.magnet;
drawLayer.extend = state.settings.drawing.extend !== false;
drawLayer.setSymbol(state.settings.symbol);
drawBar = initDrawToolbar($('paneMain'), drawLayer, {
  settings: () => state.settings,
  onSettings: () => saveSettings(state.settings),
});
drawBar.setVisible(state.settings.drawing.showToolbar);
drawBar.sync();

// ---------------- คำนวณ ----------------
function recomputeAll() {
  const { bars, settings } = state;
  if (!bars.length) return;
  state.ind = computeIndicators(bars, settings);
  state.smc = analyzeSMC(bars, state.ind.atr, settings.smc);
  recomputeSignal();
}

function recomputeNews() {
  if (!state.newsData) return;
  state.newsSummary = summarizeNews(state.newsData.events, state.settings.news);
}

function recomputeSignal() {
  if (!state.ind) return;
  state.signal = buildSignal({
    bars: state.bars,
    ind: state.ind,
    smc: state.smc,
    settings: state.settings,
    news: state.settings.news.enabled ? state.newsSummary : null,
    world: state.world.today ? digest(state.world.today) : null,
  });
  // Setup สำเร็จรูป: เปิดไม้เมื่อเช็กลิสต์ผ่าน (แทนคะแนนรวม)
  let trackSig = state.signal;
  state.setupResult = null;
  const setupId = state.settings.setup?.active;
  // Setup 2 เป็นชุดตั้งค่าอย่างเดียว: สัญญาณและแผนไม้ใช้ของระบบ
  if (['setup1', 'setup3', 'setup4', 'setup5'].includes(setupId) && state.ind && state.bars.length) {
    try {
      const d = state.setupData;
      const mine = d.symbol === state.settings.symbol ? d : { htf: {} }; // กันใช้ข้อมูลของสินทรัพย์อื่น
      const r = setupId === 'setup5' ? evaluateSetup5({ bars: state.bars, settings: state.settings, h1: mine.tfs?.['1h'], d1: mine.tfs?.['1d'] }) : setupId === 'setup4' ? evaluateSetup4({ bars: state.bars, tf: state.settings.timeframe, want: state.settings.setup.dir, smc: state.smc, settings: state.settings }) : setupId === 'setup3' ? evaluateSetup3({ bars: state.bars, tf: state.settings.timeframe, want: state.settings.setup.dir, tfs: mine.tfs }) : evaluateSetup1({ bars: state.bars, ind: state.ind, smc: state.smc, settings: state.settings, tf: state.settings.timeframe, htf: mine.htf, m1: mine.m1, m5: mine.m5, m15: mine.m15 });
      state.setupResult = r;
      trackSig = { ...state.signal, verdict: r.ready ? (r.dir > 0 ? 'BUY' : 'SELL') : 'NEUTRAL', plan: r.ready ? r.plan : null };
    } catch (e) {
      console.error('[setup]', e);
    }
  }
  // ติดตามไม้ล่าสุด: TP ขั้นบันได / Stop ตาม / ปิดแล้วรอสัญญาณใหม่
  try {
    const { event } = tracker.update(state.bars, trackSig, { tpStep: Number(state.settings.plan.tpStep) || 1 });
    if (event) notifyTrade(event);
  } catch (e) {
    console.error('[trade]', e);
  }
}

/** จำนวนแท่งที่ต้องโหลด: อย่างน้อยตามตั้งค่า และมากพอให้ MA คาบยาวสุดมีเส้นเหลือให้ดู (สูงสุด 5000) */
function barsNeeded() {
  const maxP = Math.max(0, ...state.settings.ma.filter((m) => m.enabled).map((m) => m.period | 0));
  return Math.min(5000, Math.max(state.settings.candles, maxP + 500));
}

const TRADE_EVENT_TXT = { open: 'เปิดไม้ใหม่', tp: 'ถึง TP — เลื่อน Stop แล้ว', close: 'ปิดไม้แล้ว — รอสัญญาณใหม่' };
function notifyTrade(event) {
  const el = $('signalPanel');
  el?.classList.remove('flash');
  void el?.offsetWidth;
  el?.classList.add('flash');
  if (document.title) document.title = `${TRADE_EVENT_TXT[event]} · GoldSignal`;
  setTimeout(() => (document.title = 'GoldSignal'), 8000);
}

// ---------------- แสดงผล ----------------
function renderSide() {
  renderSignal(panels.signal, {
    signal: state.signal,
    settings: state.settings,
    news: state.newsSummary,
    smc: state.smc,
    trade: tracker.active,
    setup: state.setupResult,
    history: tracker.history,
    price: state.bars.at(-1)?.close,
    onTogglePlan: (on) => {
      state.settings.plan.showLines = on;
      saveSettings(state.settings);
      chart.setPlan(tracker.active, state.settings.plan);
    },
    onResetTrade: () => {
      tracker.reset();
      safeRenderSide();
    },
  });
  chart.setPlan(tracker.active, state.settings.plan);
  renderSubLabels();
  renderSmcBadge();
}

function safeRenderSide() {
  try {
    renderSide();
  } catch (e) {
    console.error('[app] renderSide failed', e);
  }
}

function renderNewsPanel() {
  renderNews(panels.news, {
    news: state.newsSummary,
    meta: state.newsData,
    error: state.newsError,
    onFilter: renderNewsPanel,
  });
}

function renderSubLabels() {
  const { ind, settings } = state;
  if (!ind) return;
  const L = (a) => a[a.length - 1];
  $('lblMacd').textContent = `(${settings.macd.fast},${settings.macd.slow},${settings.macd.signal}) ${fmtNum(L(ind.macd.macd), 2)} / ${fmtNum(L(ind.macd.signal), 2)}`;
  $('lblRsi').textContent = `(${settings.rsi.period}) ${fmtNum(L(ind.rsi))}`;
  $('lblStoch').textContent = `(${settings.stoch.k},${settings.stoch.kSmooth},${settings.stoch.d}) ${fmtNum(L(ind.stoch.k))} / ${fmtNum(L(ind.stoch.d))}`;
  const ag = settings.alligator;
  const gHtml = ag?.enabled && ind.alligator
    ? ['jaws', 'teeth', 'lips'].map((k) => `<span style="color:${ag[k].color}">${ag[k].period}/${ag[k].shift} ${fmtNum(L(ind.alligator[k]), 2)}</span>`).join(' ')
    : '';
  const place = ag?.enabled ? ag.placement || 'own' : '';
  const lbl = { own: 'lblGator', macd: 'lblMacd', rsi: 'lblRsi', stoch: 'lblStoch' };
  $('lblGator').innerHTML = place === 'own' ? gHtml : '';
  // วางบนกราฟย่อยอื่น → ต่อท้ายป้ายของกราฟนั้น · วางบนกราฟหลัก → ป้ายอยู่ที่ legend ด้านบน
  if (place && place !== 'own' && place !== 'main') $(lbl[place]).insertAdjacentHTML('beforeend', ` · <i style="font-style:normal">Alligator</i> ${gHtml}`);
}

function renderSmcBadge() {
  const el = $('smcBadge');
  const smc = state.smc;
  if (!smc || !state.settings.smc.enabled) {
    el.innerHTML = '';
    return;
  }
  const t = smc.trend > 0 ? '<span style="color:var(--up)">SMC ▲ Bullish</span>' : smc.trend < 0 ? '<span style="color:var(--down)">SMC ▼ Bearish</span>' : '<span>SMC —</span>';
  el.innerHTML = t;
}

function showChartError(msg, alt) {
  const el = $('chartError');
  if (!msg) {
    el.classList.add('hidden');
    return;
  }
  el.innerHTML = `<div>${msg}</div><div style="display:flex;gap:8px;justify-content:center">
    <button class="btn btn-primary" id="btnRetry">ลองใหม่</button>
    ${alt ? `<button class="btn" id="btnAlt">ใช้ ${alt.label} แทน</button>` : ''}</div>`;
  el.classList.remove('hidden');
  $('btnRetry').onclick = () => loadMarket(true);
  if (alt) $('btnAlt').onclick = () => applySettings({ ...state.settings, symbol: alt.id });
}

// ส่วนต่างราคาที่ผู้ใช้ตั้งเพื่อให้ตรงกับโบรก
const offsetOf = () => Number(state.settings.priceOffset?.[state.settings.symbol]) || 0;
const shiftBar = (b, off) => (off ? { ...b, open: b.open + off, high: b.high + off, low: b.low + off, close: b.close + off } : b);

// ---------------- ข้อมูลราคา ----------------
async function loadMarket(fit = true) {
  const token = ++state.loadToken;
  state.stopStream?.();
  state.stopStream = null;
  resetTicker();
  setStatus('', 'กำลังโหลดราคา');
  showChartError('');
  const { symbol, timeframe } = state.settings;
  const candles = barsNeeded();
  // เปลี่ยนสินทรัพย์/TF → ล้างกราฟเก่าและแสดงสถานะกำลังโหลด
  if (fit) {
    state.bars = [];
    state.ind = null;
    state.smc = null;
    state.signal = null;
    try {
      chart.clear();
      drawLayer.setBars([]);
    } catch (e) {
      console.error('[chart] clear failed', e);
    }
    $('chartLoading').classList.remove('hidden');
  }
  let bars;
  try {
    const off = offsetOf();
    bars = (await fetchKlines(symbol, timeframe, candles)).map((b) => shiftBar(b, off));
  } catch (e) {
    if (token !== state.loadToken) return;
    $('chartLoading').classList.add('hidden');
    setStatus('error', 'โหลดราคาไม่ได้');
    const alt = symbol !== 'PAXGUSDT' && symbol.startsWith('XAU') ? { id: 'PAXGUSDT', label: 'PAXG' } : null;
    showChartError(`${e.message}<br/><small>ตรวจสอบอินเทอร์เน็ต หรือลองเปลี่ยนสินทรัพย์</small>`, alt);
    return;
  }

  // วาดกราฟ (แยกจากการโหลด: ถ้าวาดพลาดจะไม่ขึ้นว่า "โหลดราคาไม่ได้" แต่ลองวาดใหม่เอง)
  if (token !== state.loadToken) return;
  $('chartLoading').classList.add('hidden');
  state.bars = bars;
  tracker.use(symbol, timeframe, offsetOf());
  try {
    recomputeAll();
  } catch (e) {
    console.error('[app] compute failed', e);
  }
  chart.setData({ bars, ind: state.ind, smc: state.smc, settings: state.settings }, { fit });
  drawLayer.setSymbol(symbol);
  drawLayer.setBars(bars);
  updateTicker(bars);
  safeRenderSide();
  startStream(token);
}

let renderTimer = null;
function startStream(token) {
  const { symbol, timeframe } = state.settings;
  const candles = barsNeeded();
  const off = offsetOf();
  state.stopStream = streamKlines(
    symbol,
    timeframe,
    ({ bar: raw, closed }) => {
      if (token !== state.loadToken) return;
      const bar = shiftBar(raw, off);
      const bars = state.bars;
      const last = bars[bars.length - 1];
      let structural = closed;
      if (bar.time === last.time) bars[bars.length - 1] = bar;
      else if (bar.time > last.time) {
        bars.push(bar);
        if (bars.length > candles) bars.shift();
        structural = true;
      } else return;

      state.ind = computeIndicators(bars, state.settings);
      if (structural) {
        // แท่งปิด/แท่งใหม่ → คำนวณ SMC ใหม่ทั้งหมด
        state.smc = analyzeSMC(bars, state.ind.atr, state.settings.smc);
        recomputeSignal();
        chart.setData({ bars, ind: state.ind, smc: state.smc, settings: state.settings });
        drawLayer.setBars(bars);
        safeRenderSide();
      } else {
        chart.updateLast({ bars, ind: state.ind, settings: state.settings });
        // อัปเดตแผงสัญญาณไม่เกินวินาทีละครั้ง
        if (!renderTimer) {
          renderTimer = setTimeout(() => {
            renderTimer = null;
            recomputeSignal();
            safeRenderSide();
          }, 1000);
        }
      }
      updateTicker(bars);
    },
    (s) => {
      if (token !== state.loadToken) return;
      if (s === 'live') setStatus('live', 'Live');
      else if (s === 'poll') setStatus('live', 'Live (REST)');
      else setStatus('warn', 'กำลังเชื่อมต่อใหม่');
    },
  );
}

// ---------------- ข่าว ----------------
async function refreshNews() {
  try {
    state.newsData = await loadNews();
    state.newsError = '';
  } catch (e) {
    state.newsError = e.message;
  }
  recomputeNews();
  recomputeSignal();
  renderNewsPanel();
  safeRenderSide();
}

// ---------------- ข่าวเศรษฐกิจโลก ----------------
function renderWorldPanel() {
  const w = state.world;
  renderWorld(panels.world, {
    index: w.index,
    day: w.day,
    selected: w.selected,
    loading: w.loading,
    error: w.error,
    onSelectDay: selectWorldDay,
    onRerender: renderWorldPanel,
  });
}

async function selectWorldDay(date, force = false) {
  const w = state.world;
  w.selected = date;
  w.loading = true;
  renderWorldPanel();
  try {
    w.day = await loadWorldDay(date, { force });
    w.error = '';
  } catch (e) {
    w.day = null;
    w.error = e.message;
  }
  w.loading = false;
  renderWorldPanel();
}

async function refreshWorld() {
  const w = state.world;
  try {
    w.index = await loadWorldIndex();
    const latest = w.index.days[0]?.date;
    if (!latest) throw new Error('ยังไม่มีข้อมูล');
    w.today = await loadWorldDay(latest, { force: true });
    if (!w.selected || w.selected === latest) {
      w.selected = latest;
      w.day = w.today;
    }
    w.error = '';
    recomputeSignal();
    safeRenderSide();
  } catch (e) {
    w.error = e.message;
  }
  renderWorldPanel();
}

// ---------------- ตั้งค่า ----------------
function applySettings(next) {
  const marketChanged =
    next.symbol !== state.settings.symbol ||
    next.timeframe !== state.settings.timeframe ||
    (Number(next.priceOffset?.[next.symbol]) || 0) !== offsetOf();
  state.settings = next;
  saveSettings(next);
  markTf(next.timeframe);
  drawLayer.magnet = next.drawing.magnet;
  drawLayer.extend = next.drawing.extend !== false;
  drawLayer.touch();
  drawBar.setVisible(next.drawing.showToolbar);
  drawBar.sync();
  if (marketChanged) {
    loadMarket(true);
    setTimeout(refreshSetupData, 1500);
    return;
  }
  // MA คาบยาวขึ้น → ต้องมีแท่งย้อนหลังมากขึ้น: โหลดเพิ่ม (คงตำแหน่งที่ดูอยู่)
  if (state.bars.length && state.bars.length < barsNeeded() && !state.loadedAll) {
    loadMarket(false);
    return;
  }
  recomputeNews();
  recomputeAll();
  if (state.bars.length) chart.setData({ bars: state.bars, ind: state.ind, smc: state.smc, settings: state.settings });
  safeRenderSide();
  renderNewsPanel();
  refreshSetupData();
}

// ---------------- ข้อมูลหลายกรอบเวลาสำหรับ Setup ----------------
let mtfBusy = false;
async function refreshSetupData() {
  const setupId = state.settings.setup?.active;
  if (!['setup1', 'setup3', 'setup5'].includes(setupId) || mtfBusy) return;
  mtfBusy = true;
  const token = state.loadToken;
  const sym = state.settings.symbol;
  try {
    const raw = await getMTF(sym, setupId === 'setup5' ? SETUP5_WANT : setupId === 'setup3' ? SETUP3_WANT : SETUP1_WANT);
    if (sym !== state.settings.symbol || token !== state.loadToken) return;
    const off = offsetOf();
    const sh = (a) => (a ? a.map((b) => shiftBar(b, off)) : null);
    const len = state.settings.smc.swingLength;
    state.setupData = {
      symbol: sym,
      tfs: Object.fromEntries(Object.entries(raw).map(([k, a]) => [k, sh(a)])),
      htf: { h1: analyzeHTF(sh(raw['1h']), len), h4: analyzeHTF(sh(raw['4h']), len), d1: analyzeHTF(sh(raw['1d']), len) },
      m1: sh(raw['1m']),
      m5: sh(raw['5m']),
      m15: sh(raw['15m']),
    };
    recomputeSignal();
    safeRenderSide();
  } catch (e) {
    console.error('[setup data]', e);
  } finally {
    mtfBusy = false;
  }
}
setInterval(refreshSetupData, 15 * 1000);

const showSettings = () => openSettings(state.settings, applySettings);

// ---------------- เริ่มต้น ----------------
initToolbar({
  settings: state.settings,
  onSymbol: (symbol) => applySettings({ ...state.settings, symbol }),
  onTimeframe: (timeframe) => applySettings({ ...state.settings, timeframe }),
  onRefresh: () => {
    loadMarket(false);
    refreshNews();
  },
  onLatest: () => chart.goToLatest(),
  onSettings: showSettings,
});
initMobileNav({ onSettings: showSettings });
initPWA();

renderSignal(panels.signal, { signal: null });
renderNewsPanel();
renderWorldPanel();
loadMarket(true);
refreshNews();
refreshWorld();
setTimeout(refreshSetupData, 1500);

// สลับแท็บ ปฏิทินข่าว / ข่าวโลก (desktop)
document.querySelectorAll('.side-tabs [data-side]').forEach((b) =>
  b.addEventListener('click', () => {
    document.querySelectorAll('.side-tabs [data-side]').forEach((x) => x.classList.toggle('active', x === b));
    document.body.dataset.side = b.dataset.side;
  }),
);
setInterval(refreshWorld, 15 * 60 * 1000);

// ข่าว: โหลดใหม่ทุก 5 นาที, คำนวณผลตามเวลาใหม่ทุก 1 นาที
setInterval(refreshNews, 5 * 60 * 1000);
setInterval(() => {
  recomputeNews();
  recomputeSignal();
  renderNewsPanel();
  safeRenderSide();
}, 60 * 1000);

// กลับมาที่แท็บ → รีเฟรชถ้าหายไปนาน
let hiddenAt = 0;
window.addEventListener('pageshow', (e) => {
  if (e.persisted) loadMarket(false);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (hiddenAt) {
    const away = Date.now() - hiddenAt;
    // มือถือพักแอป/สลับแอป → ดึงราคาล่าสุดทันทีเมื่อกลับมา
    if (away > 3000) loadMarket(false);
    if (away > 60 * 1000) {
      refreshNews();
      refreshWorld();
    }
  }
});
