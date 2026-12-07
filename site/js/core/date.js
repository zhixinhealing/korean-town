// 日期工具：一律使用裝置本地時間，以 YYYY-MM-DD 字串保存日期。

export function ymd(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function today() { return ymd(new Date()); }

export function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + n);
  return ymd(dt);
}

export function daysBetween(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 86400000);
}

// 本週一（週一為一週開始）
export function weekStart(dateStr = today()) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const wd = (dt.getDay() + 6) % 7;
  dt.setDate(dt.getDate() - wd);
  return ymd(dt);
}

const WD = ['日', '一', '二', '三', '四', '五', '六'];
export function weekdayZh(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return WD[new Date(y, m - 1, d).getDay()];
}

export function prettyDate(dateStr) {
  const [, m, d] = dateStr.split('-').map(Number);
  return `${m}/${d}（${weekdayZh(dateStr)}）`;
}

export function nowIso() { return new Date().toISOString(); }

// 依時間判斷小鎮時段
export function timeOfDay(d = new Date()) {
  const hr = d.getHours();
  if (hr >= 5 && hr < 11) return 'morning';
  if (hr >= 11 && hr < 17) return 'afternoon';
  if (hr >= 17 && hr < 19) return 'evening';
  return 'night';
}
