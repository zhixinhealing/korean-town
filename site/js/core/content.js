// 教材讀取：教材放在 content/ 資料夾的 JSON 檔，需要時才下載（不會在首頁一次載入全部）。
import * as db from './db.js';

const cache = new Map();

export async function fetchJSON(path) {
  if (cache.has(path)) return cache.get(path);
  const p = fetch(`content/${path}`, { cache: 'no-cache' }).then((r) => {
    if (!r.ok) throw new Error(`無法讀取 ${path}（${r.status}）`);
    return r.json();
  });
  cache.set(path, p);
  try { return await p; } catch (e) { cache.delete(path); throw e; }
}

export const getIndex = () => fetchJSON('index.json');

export const THEMES = {
  daily: '日常生活', culture: '韓國文化', growth: '心理與自我成長', travel: '旅遊與美食',
  news: '韓國時事', lifestyle: '興趣與生活風格', weekly: '每週總複習'
};
export const WEEKDAY_THEME = ['weekly', 'daily', 'culture', 'growth', 'travel', 'news', 'lifestyle'];

// 教材清單：網站內建（content/index.json）＋使用者匯入（IndexedDB）
export async function listLessons() {
  const idx = await getIndex();
  const builtIn = (idx.lessons || []).map((l) => ({ ...l, origin: 'site' }));
  const user = (await db.all('userLessons')).map((l) => ({
    id: l.id, date: l.date, theme: l.theme, level: l.level, titleKo: l.title.ko, titleZh: l.title.zh, origin: 'user'
  }));
  const map = new Map();
  for (const l of builtIn) map.set(l.id, l);
  for (const l of user) map.set(l.id, l); // 匯入的同 id 教材會覆蓋內建版本
  return [...map.values()].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

export async function getLesson(id) {
  const u = await db.get('userLessons', id);
  if (u) return { ...u, origin: 'user' };
  const idx = await getIndex();
  const meta = (idx.lessons || []).find((l) => l.id === id);
  if (!meta) return null;
  return { ...(await fetchJSON(meta.file)), origin: 'site' };
}
