// Service Worker: แคชไฟล์แอปเพื่อเปิดได้เร็ว/ออฟไลน์ (ราคาและข่าวยังต้องใช้เน็ต)
const VERSION = 'v1.22.0';
const SHELL_CACHE = `goldchart-shell-${VERSION}`;
const RUNTIME_CACHE = `goldchart-runtime-${VERSION}`;

const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/css/base.css',
  './assets/css/layout.css',
  './assets/css/components.css',
  './assets/icons/favicon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './src/app.js',
  './src/core/config.js',
  './src/core/storage.js',
  './src/core/format.js',
  './src/core/events.js',
  './src/data/binance.js',
  './src/data/news.js',
  './src/indicators/index.js',
  './src/indicators/movingAverages.js',
  './src/indicators/oscillators.js',
  './src/smc/index.js',
  './src/smc/swings.js',
  './src/smc/structure.js',
  './src/smc/fvg.js',
  './src/smc/liquidity.js',
  './src/analysis/newsImpact.js',
  './src/analysis/signal.js',
  './src/analysis/tradeTracker.js',
  './src/chart/theme.js',
  './src/chart/chartManager.js',
  './src/chart/smcOverlay.js',
  './src/chart/volumeProfile.js',
  './src/chart/countdown.js',
  './src/chart/elliottOverlay.js',
  './src/elliott/index.js',
  './src/zones/supplyDemand.js',
  './src/setups/setup1.js',
  './src/setups/setup3.js',
  './src/setups/setup4.js',
  './src/setups/setup5.js',
  './src/analysis/fractal.js',
  './src/data/mtf.js',
  './src/chart/zoneOverlay.js',
  './src/ui/toolbar.js',
  './src/ui/signalPanel.js',
  './src/ui/newsPanel.js',
  './src/ui/settingsPanel.js',
  './src/ui/pwa.js',
  './src/ui/mobileNav.js',
  './src/ui/worldPanel.js',
  './src/drawing/layer.js',
  './src/drawing/toolbar.js',
  './src/drawing/store.js',
  './src/drawing/geometry.js',
  './src/data/worldNews.js',
  './src/vendor/lightweight-charts/lightweight-charts.standalone.production.mjs',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => ![SHELL_CACHE, RUNTIME_CACHE].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // ข้อมูลราคา/ข่าวจากภายนอก → ไม่แคช
  if (/binance|faireconomy|allorigins|corsproxy/.test(url.hostname)) return;

  // snapshot ข่าว → network-first
  if (url.origin === location.origin && url.pathname.includes('/data/')) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(RUNTIME_CACHE).then((c) => c.put(url.pathname, copy));
          return res;
        })
        .catch(() => caches.match(url.pathname)),
    );
    return;
  }

  // ฟอนต์ Google → cache-first
  if (/fonts\.(googleapis|gstatic)\.com/.test(url.hostname)) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone();
            caches.open(RUNTIME_CACHE).then((c) => c.put(req, copy));
            return res;
          }),
      ),
    );
    return;
  }

  // ไฟล์แอป → network-first (ได้เวอร์ชันใหม่ทันที) ถ้าออฟไลน์ใช้แคช
  if (url.origin === location.origin) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html'))),
    );
  }
});
