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
  news: '韓國新聞', lifestyle: '興趣與生活風格', weekly: '每週複習', song: '歌曲教材'
};
// 每週安排：日 複習、一三五 日常短文、二四 韓國生活／文化／音樂新聞、六 歌曲推薦
export const WEEKDAY_THEME = ['weekly', 'daily', 'news', 'daily', 'news', 'daily', 'song'];
export const WEEK_PLAN = ['週日：複習本週實際發布的教材', '週一：日常短文', '週二：韓國生活・文化・音樂新聞', '週三：日常短文', '週四：韓國生活・文化・音樂新聞', '週五：日常短文', '週六：唱片行歌曲推薦'];

// 臺灣時間：每日教材以臺灣時間 06:00 發布
export const PUBLISH_HOUR = 6;
export function taipeiNow() { return new Date(Date.now() + 8 * 3600e3); }
export function taipeiToday() { return taipeiNow().toISOString().slice(0, 10); }
export function isPublished(date) {
  const t = taipeiNow(); const today = t.toISOString().slice(0, 10);
  return date < today || (date === today && t.getUTCHours() >= PUBLISH_HOUR);
}
// 閱讀狀態：未讀／閱讀中／已完成
export function lessonStatus(p) { return !p ? 'new' : p.done ? 'done' : p.started ? 'reading' : 'new'; }
export const STATUS_ZH = { new: '未讀', reading: '閱讀中', done: '已完成' };

// 教材清單：網站內建（content/index.json）＋使用者匯入（IndexedDB）
export async function listLessons() {
  const idx = await getIndex();
  const builtIn = (idx.lessons || []).filter((l) => isPublished(l.date)).map((l) => ({ ...l, origin: 'site' }));
  const user = (await db.all('userLessons')).map((l) => ({
    id: l.id, date: l.date, theme: l.theme, topic: l.topic, level: l.level, minutes: l.minutes, titleKo: l.title.ko, titleZh: l.title.zh, origin: 'user'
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

// 首頁「今日一篇」：今天的教材（06:00 後），還沒發布就給最新一篇
export async function todayPick() {
  const list = await listLessons();
  const today = taipeiToday();
  const t = list.find((l) => l.date === today);
  return { lesson: t || list[0] || null, isToday: !!t, today };
}
