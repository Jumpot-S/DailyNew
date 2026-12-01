// กล่องเครื่องมือวาดด้านซ้ายของกราฟ
const ICONS = {
  pen: '<path d="M4 20l4-1 11-11-3-3L5 16l-1 4zM14 6l3 3"/>',
  cursor: '<path d="M5 3l14 8-6 2-2 6z"/>',
  trend: '<path d="M4 18L20 6"/><circle cx="4" cy="18" r="1.6"/><circle cx="20" cy="6" r="1.6"/>',
  ray: '<path d="M4 18L21 5"/><circle cx="4" cy="18" r="1.6"/><path d="M17 5h4v4"/>',
  hline: '<path d="M3 12h18"/><circle cx="12" cy="12" r="1.6"/>',
  vline: '<path d="M12 3v18"/><circle cx="12" cy="12" r="1.6"/>',
  rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
  fib: '<path d="M3 5h18M3 9.5h18M3 13h18M3 16.5h18M3 20h18" opacity=".9"/><path d="M5 20L19 5" stroke-dasharray="2 2"/>',
  magnet: '<path d="M6 4v8a6 6 0 0012 0V4h-4v8a2 2 0 01-4 0V4z"/><path d="M6 8h4M14 8h4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  clear: '<path d="M4 7h16M6 7l1 13h10l1-13M10 11l4 4M14 11l-4 4"/>',
};

const TOOLS = [
  ['cursor', 'เคอร์เซอร์ (เลือก/ลากเส้น)'],
  ['trend', 'เส้นเทรนด์'],
  ['ray', 'Ray (ยืดเส้นไปทางขวา)'],
  ['hline', 'เส้นแนวนอน'],
  ['vline', 'เส้นแนวตั้ง'],
  ['rect', 'กล่องสี่เหลี่ยม / โซน'],
  ['fib', 'Fibonacci Retracement'],
];

const svg = (k) => `<svg viewBox="0 0 24 24">${ICONS[k]}</svg>`;

export function initDrawToolbar(host, layer, { settings, onSettings }) {
  const el = document.createElement('div');
  el.className = 'draw-toolbar';
  const wide = window.matchMedia('(min-width: 861px)').matches;
  el.innerHTML = `
    <button class="dt-btn dt-toggle ${wide ? 'on' : ''}" data-act="toggle" title="เครื่องมือวาด">${svg('pen')}</button>
    <div class="dt-tools ${wide ? '' : 'hidden'}">
      ${TOOLS.map(([k, t]) => `<button class="dt-btn" data-tool="${k}" title="${t}" aria-label="${t}">${svg(k)}</button>`).join('')}
      <span class="dt-sep"></span>
      <button class="dt-btn" data-act="magnet" title="แม่เหล็ก: ดูดเข้าราคา O/H/L/C">${svg('magnet')}</button>
      <label class="dt-btn dt-color" title="สีเส้น"><input type="color" value="${layer.color}" aria-label="สีเส้น"/></label>
      <button class="dt-btn" data-act="delete" title="ลบเส้นที่เลือก (Delete)">${svg('trash')}</button>
      <button class="dt-btn" data-act="clear" title="ลบเส้นทั้งหมด">${svg('clear')}</button>
    </div>`;
  host.appendChild(el);

  const sync = () => {
    el.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === layer.tool));
    el.querySelector('[data-act=magnet]').classList.toggle('on', layer.magnet);
    el.querySelector('[data-act=delete]').disabled = !layer.selected;
    el.querySelector('[data-act=clear]').disabled = !layer.items.length;
    el.querySelector('.dt-color input').value = layer.color;
  };

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tool) layer.setTool(layer.tool === b.dataset.tool && b.dataset.tool !== 'cursor' ? 'cursor' : b.dataset.tool);
    const act = b.dataset.act;
    if (act === 'toggle') {
      const tools = el.querySelector('.dt-tools');
      tools.classList.toggle('hidden');
      b.classList.toggle('on', !tools.classList.contains('hidden'));
      if (tools.classList.contains('hidden')) layer.setTool('cursor');
    }
    if (act === 'magnet') {
      layer.magnet = !layer.magnet;
      settings().drawing.magnet = layer.magnet;
      onSettings();
    }
    if (act === 'delete') layer.deleteSelected();
    if (act === 'clear' && layer.items.length && confirm('ลบเส้นที่วาดทั้งหมดของสินทรัพย์นี้?')) layer.clearAll();
    sync();
  });
  el.querySelector('.dt-color input').addEventListener('input', (e) => layer.setColor(e.target.value));
  // ไม่ให้คลิกในกล่องเครื่องมือไปเลื่อนกราฟ
  el.addEventListener('pointerdown', (e) => e.stopPropagation());

  return {
    sync,
    setVisible: (v) => el.classList.toggle('hidden', !v),
  };
}
