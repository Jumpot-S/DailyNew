// เก็บเส้นที่วาดไว้ใน localStorage แยกตามสินทรัพย์ (เปลี่ยน TF แล้วเส้นยังอยู่)
const KEY = 'goldchart.drawings.v1';

function readAll() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export function loadDrawings(symbol) {
  const all = readAll();
  return Array.isArray(all[symbol]) ? all[symbol] : [];
}

export function saveDrawings(symbol, list) {
  try {
    const all = readAll();
    all[symbol] = list;
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
}

export const newId = () => Math.random().toString(36).slice(2, 10);
