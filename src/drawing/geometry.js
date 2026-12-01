// ฟังก์ชันเรขาคณิตสำหรับตรวจว่าคลิกโดนเส้นหรือไม่

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** ระยะจากจุด p ถึงส่วนของเส้น a-b (ray = ยืดต่อจาก b ไปไม่สิ้นสุด) */
export function distToSegment(p, a, b, ray = false) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (!len2) return dist(p, a);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = ray ? Math.max(0, t) : Math.max(0, Math.min(1, t));
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy });
}

/** จุดปลายของ ray ที่ยืดถึงขอบจอ */
export function rayEnd(a, b, width, height) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (!dx && !dy) return b;
  const ts = [];
  if (dx > 0) ts.push((width - a.x) / dx);
  if (dx < 0) ts.push(-a.x / dx);
  if (dy > 0) ts.push((height - a.y) / dy);
  if (dy < 0) ts.push(-a.y / dy);
  const t = Math.max(1, Math.min(...ts.filter((v) => v > 0)));
  return { x: a.x + dx * t, y: a.y + dy * t };
}

export const FIB_LEVELS = [
  { v: 0, c: '#8b93a7' },
  { v: 0.236, c: '#ef4444' },
  { v: 0.382, c: '#f59e0b' },
  { v: 0.5, c: '#22c55e' },
  { v: 0.618, c: '#14b8a6' },
  { v: 0.786, c: '#38bdf8' },
  { v: 1, c: '#8b93a7' },
  { v: 1.618, c: '#a78bfa' },
];
