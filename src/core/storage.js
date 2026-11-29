// บันทึก/โหลดค่าตั้งค่าจาก localStorage (ห่อ try/catch เผื่อโหมดส่วนตัว)
import { DEFAULT_SETTINGS, SETTINGS_SCHEMA } from './config.js';

const KEY = 'goldchart.settings.v1';

const clone = (o) => JSON.parse(JSON.stringify(o));

function deepMerge(base, extra) {
  if (Array.isArray(base)) {
    if (!Array.isArray(extra)) return clone(base);
    return base.map((item, i) => (extra[i] === undefined ? clone(item) : deepMerge(item, extra[i])));
  }
  if (base && typeof base === 'object') {
    // object ว่าง (เช่น priceOffset) → ใช้ค่าที่บันทึกไว้ทั้งก้อน
    if (!Object.keys(base).length) return extra && typeof extra === 'object' ? { ...extra } : {};
    const out = {};
    for (const k of Object.keys(base)) {
      out[k] = extra && k in extra ? deepMerge(base[k], extra[k]) : clone(base[k]);
    }
    return out;
  }
  return extra === undefined || extra === null ? base : extra;
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return clone(DEFAULT_SETTINGS);
    const saved = JSON.parse(raw);
    // ย้ายค่าจากเวอร์ชันเก่า: ค่าเริ่มต้นเดิม PAXG → เปลี่ยนเป็น XAU/USD Perp ที่ใกล้ spot กว่า
    if ((saved.schema || 1) < SETTINGS_SCHEMA) {
      if (saved.symbol === 'PAXGUSDT') saved.symbol = DEFAULT_SETTINGS.symbol;
      saved.schema = SETTINGS_SCHEMA;
    }
    return deepMerge(DEFAULT_SETTINGS, saved);
  } catch {
    return clone(DEFAULT_SETTINGS);
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}

export function resetSettings() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  return clone(DEFAULT_SETTINGS);
}
