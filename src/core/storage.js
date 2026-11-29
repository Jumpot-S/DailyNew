// บันทึก/โหลดค่าตั้งค่าจาก localStorage (ห่อ try/catch เผื่อโหมดส่วนตัว)
import { DEFAULT_SETTINGS } from './config.js';

const KEY = 'goldchart.settings.v1';

const clone = (o) => JSON.parse(JSON.stringify(o));

function deepMerge(base, extra) {
  if (Array.isArray(base)) {
    if (!Array.isArray(extra)) return clone(base);
    return base.map((item, i) => (extra[i] === undefined ? clone(item) : deepMerge(item, extra[i])));
  }
  if (base && typeof base === 'object') {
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
    return deepMerge(DEFAULT_SETTINGS, JSON.parse(raw));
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
