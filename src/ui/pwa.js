// ติดตั้งเป็นแอป (PWA) บน PC / Android / iOS + ลงทะเบียน Service Worker
let deferred = null;

const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function initPWA() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW register failed', e));
    });
  }

  const btn = document.getElementById('btnInstall');
  if (isStandalone()) return;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    btn.classList.remove('hidden');
  });

  window.addEventListener('appinstalled', () => {
    deferred = null;
    btn.classList.add('hidden');
  });

  // iOS ไม่มี beforeinstallprompt → แสดงวิธีเพิ่มไปหน้าจอโฮม
  if (isIOS()) btn.classList.remove('hidden');

  btn.addEventListener('click', async () => {
    if (deferred) {
      deferred.prompt();
      await deferred.userChoice.catch(() => null);
      deferred = null;
      btn.classList.add('hidden');
    } else if (isIOS()) {
      const dlg = document.getElementById('iosDialog');
      dlg.querySelector('[data-close]').onclick = () => dlg.close();
      dlg.showModal();
    }
  });
}
