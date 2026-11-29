// แท็บด้านล่างสำหรับมือถือ
export function initMobileNav({ onSettings, onTab }) {
  const bar = document.getElementById('tabbar');
  document.body.dataset.tab = 'chart';
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]');
    if (!b) return;
    if (b.dataset.tab === 'settings') {
      onSettings();
      return;
    }
    bar.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
    document.body.dataset.tab = b.dataset.tab;
    onTab?.(b.dataset.tab);
  });
}
