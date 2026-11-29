// จุดเริ่มต้นของแอป: เชื่อมข้อมูล → คำนวณ → แสดงผล
import { loadSettings, saveSettings } from './core/storage.js';
import { fmtNum } from './core/format.js';
import { fetchKlines, streamKlines } from './data/binance.js';
import { loadNews } from './data/news.js';
import { computeIndicators } from './indicators/index.js';
import { analyzeSMC } from './smc/index.js';
import { summarizeNews } from './analysis/newsImpact.js';
import { buildSignal } from './analysis/signal.js';
import { ChartManager } from './chart/chartManager.js';
import { initToolbar, updateTicker, resetTicker, setStatus } from './ui/toolbar.js';
import { renderSignal } from './ui/signalPanel.js';
import { renderNews } from './ui/newsPanel.js';
import { openSettings } from './ui/settingsPanel.js';
import { initPWA } from './ui/pwa.js';
import { initMobileNav } from './ui/mobileNav.js';

const state = {
  settings: loadSettings(),
  bars: [],
  ind: null,
  smc: null,
  newsData: null, // { events, source, fetchedAt }
  newsSummary: null,
  newsError: '',
  signal: null,
  stopStream: null,
  loadToken: 0,
};

const $ = (id) => document.getElementById(id);
const panels = { signal: $('signalPanel'), news: $('newsPanel') };

const chart = new ChartManager({
  main: $('paneMain'),
  macd: $('paneMacd'),
  rsi: $('paneRsi'),
  stoch: $('paneStoch'),
  legend: $('legend'),
});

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
  });
}

// ---------------- แสดงผล ----------------
function renderSide() {
  renderSignal(panels.signal, { signal: state.signal, settings: state.settings, news: state.newsSummary, smc: state.smc });
  chart.setPlan(state.signal?.plan || null);
  renderSubLabels();
  renderSmcBadge();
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
}

function renderSmcBadge() {
  const el = $('smcBadge');
  const smc = state.smc;
  if (!smc || !state.settings.smc.enabled) {
    el.innerHTML = '';
    return;
  }
  const t = smc.trend > 0 ? '<span style="color:var(--up)">SMC ▲ Bullish</span>' : smc.trend < 0 ? '<span style="color:var(--down)">SMC ▼ Bearish</span>' : '<span>SMC —</span>';
  const ev = smc.lastEvent ? `<span>${smc.lastEvent.type} ${smc.lastEvent.dir > 0 ? '↑' : '↓'}</span>` : '';
  const pd = smc.premiumDiscount ? `<span>${smc.premiumDiscount.zone.toUpperCase()}</span>` : '';
  el.innerHTML = t + ev + pd;
}

function showChartError(msg) {
  const el = $('chartError');
  if (!msg) {
    el.classList.add('hidden');
    return;
  }
  el.innerHTML = `<div>${msg}</div><div><button class="btn btn-primary" id="btnRetry">ลองใหม่</button></div>`;
  el.classList.remove('hidden');
  $('btnRetry').onclick = () => loadMarket(true);
}

// ---------------- ข้อมูลราคา ----------------
async function loadMarket(fit = true) {
  const token = ++state.loadToken;
  state.stopStream?.();
  state.stopStream = null;
  resetTicker();
  setStatus('', 'กำลังโหลดราคา');
  showChartError('');
  const { symbol, timeframe, candles } = state.settings;
  try {
    const bars = await fetchKlines(symbol, timeframe, candles);
    if (token !== state.loadToken) return;
    state.bars = bars;
    recomputeAll();
    chart.setData({ bars, ind: state.ind, smc: state.smc, settings: state.settings }, { fit });
    updateTicker(bars);
    renderSide();
    startStream(token);
  } catch (e) {
    if (token !== state.loadToken) return;
    setStatus('error', 'โหลดราคาไม่ได้');
    showChartError(`${e.message}<br/><small>ตรวจสอบอินเทอร์เน็ต หรือลองเปลี่ยนสินทรัพย์</small>`);
  }
}

let renderTimer = null;
function startStream(token) {
  const { symbol, timeframe, candles } = state.settings;
  state.stopStream = streamKlines(
    symbol,
    timeframe,
    ({ bar, closed }) => {
      if (token !== state.loadToken) return;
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
        renderSide();
      } else {
        chart.updateLast({ bars, ind: state.ind, settings: state.settings });
        // อัปเดตแผงสัญญาณไม่เกินวินาทีละครั้ง
        if (!renderTimer) {
          renderTimer = setTimeout(() => {
            renderTimer = null;
            recomputeSignal();
            renderSide();
          }, 1000);
        }
      }
      updateTicker(bars);
    },
    (s) => {
      if (token !== state.loadToken) return;
      if (s === 'live') setStatus('live', 'Live');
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
  renderSide();
}

// ---------------- ตั้งค่า ----------------
function applySettings(next) {
  const marketChanged = next.symbol !== state.settings.symbol || next.timeframe !== state.settings.timeframe;
  state.settings = next;
  saveSettings(next);
  if (marketChanged) {
    loadMarket(true);
    return;
  }
  recomputeNews();
  recomputeAll();
  if (state.bars.length) chart.setData({ bars: state.bars, ind: state.ind, smc: state.smc, settings: state.settings });
  renderSide();
  renderNewsPanel();
}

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
loadMarket(true);
refreshNews();

// ข่าว: โหลดใหม่ทุก 5 นาที, คำนวณผลตามเวลาใหม่ทุก 1 นาที
setInterval(refreshNews, 5 * 60 * 1000);
setInterval(() => {
  recomputeNews();
  recomputeSignal();
  renderNewsPanel();
  renderSide();
}, 60 * 1000);

// กลับมาที่แท็บ → รีเฟรชถ้าหายไปนาน
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (hiddenAt && Date.now() - hiddenAt > 60 * 1000) {
    loadMarket(false);
    refreshNews();
  }
});
