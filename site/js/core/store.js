// 學習狀態：設定、個人檔案、金幣與經驗值、每日學習紀錄、繼續上次學習。
import * as db from './db.js';
import { today, weekStart, addDays, nowIso } from './date.js';

export const LEVELS = ['基礎恢復', '初級', '初中級', '中級', '中高級', '高級'];
export const SKILLS = [
  { id: 'vocab', name: '單字' },
  { id: 'pron', name: '發音' },
  { id: 'grammar', name: '助詞與文法' },
  { id: 'reading', name: '閱讀' },
  { id: 'conversation', name: '會話' },
  { id: 'listening', name: '聽力' }
];
export const FAMILIARITY = ['未學習', '不熟悉', '看得懂', '聽得懂', '會使用'];

// 獎勵規則（金幣、經驗值）。每個 key 只能領一次，所以重複點擊不會重複得到金幣。
export const REWARDS = {
  readLesson: { coins: 20, xp: 30, label: '完成每日閱讀' },
  vocabStudy: { coins: 10, xp: 15, label: '完成單字學習' },
  grammarPractice: { coins: 10, xp: 15, label: '完成文法練習' },
  dailyReview: { coins: 15, xp: 20, label: '完成每日複習' },
  weeklyTest: { coins: 50, xp: 60, label: '完成每週總測驗' },
  placement: { coins: 0, xp: 30, label: '完成程度測試' },
  quizRetry: { coins: 0, xp: 5, label: '重新練習' },
  songStudy: { coins: 30, xp: 40, label: '完成歌曲學習' },
  videoStudy: { coins: 30, xp: 40, label: '完成影音學習' },
  adventureClear: { coins: 30, xp: 40, label: '通過情境闖關' },
  adventureReplay: { coins: 5, xp: 10, label: '重玩關卡' },
  talkClear: { coins: 20, xp: 30, label: '完成情境會話' },
  diaryEntry: { coins: 10, xp: 15, label: '寫韓文日記' },
  typingPractice: { coins: 10, xp: 15, label: '完成韓文打字練習' },
  foxCare: { coins: 0, xp: 2, label: '陪學習夥伴玩' }
};

// 花費金幣（商店）。每件物品只買一次，紀錄存在 ledger，金額為負數。
export async function spend(itemId, price, label) {
  const id = `purchase:${itemId}`;
  if (await db.get('ledger', id)) return { ok: false, reason: '已經擁有' };
  const w = await wallet();
  if (w.coins < price) return { ok: false, reason: `金幣不足（還差 ${price - w.coins}）` };
  await db.put('ledger', { id, type: 'purchase', coins: -price, xp: 0, label: `兌換：${label}`, date: today(), at: nowIso() });
  emit();
  return { ok: true };
}

const DEFAULT_SETTINGS = {
  timeMode: 'auto',          // auto | morning | afternoon | evening | night
  mapSeason: 'auto',         // 地圖季節：auto 依月份 | spring | summer | autumn | winter
  mapHoliday: 'auto',        // 節日限定：auto 依日期 | off | 節日 id（core/season.js）
  uniYear: null,             // 大學城目前的學年 1–4；null 表示依程度
  uniFree: false,            // 大學城自由模式：四個學年都不提醒
  showTranslation: false,    // 每日教材預設是否顯示中文
  ttsRate: 0.9,
  tasksCollapsed: false,
  artTheme: null,          // 美術主題 id；null 表示使用預設主題
  companion: 'fox'         // 學習夥伴：fox 小狐狸｜penguin 小企鵝（只影響外觀，不影響任何紀錄）
};

export function emit() { window.dispatchEvent(new CustomEvent('kt:update')); }

export async function getSettings() { return { ...DEFAULT_SETTINGS, ...(await db.kvGet('settings', {})) }; }
export async function saveSettings(patch) {
  const s = { ...(await getSettings()), ...patch };
  await db.kvSet('settings', s);
  emit();
  return s;
}

const DEFAULT_PROFILE = {
  onboarded: false,
  levels: null,          // { overall, vocab, pron, ... } 數字 0–5，對應 LEVELS
  levelSource: null,     // 'test' | 'manual'
  lastTestAt: null
};
export async function getProfile() { return { ...DEFAULT_PROFILE, ...(await db.kvGet('profile', {})) }; }
export async function saveProfile(patch) {
  const p = { ...(await getProfile()), ...patch };
  await db.kvSet('profile', p);
  emit();
  return p;
}

export async function getDeviceId() {
  let id = await db.kvGet('deviceId');
  if (!id) {
    id = 'dev-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    await db.kvSet('deviceId', id);
  }
  return id;
}

// ---- 金幣與經驗值 ----
export function levelFromXp(xp) {
  // 升到第 L 級需要的累積經驗值：50 × L × (L − 1)
  let L = 1;
  while (50 * (L + 1) * L <= xp) L++;
  const cur = 50 * L * (L - 1);
  const next = 50 * (L + 1) * L;
  return { level: L, into: xp - cur, need: next - cur };
}

export async function wallet() {
  const list = await db.all('ledger');
  let coins = 0, xp = 0;
  for (const r of list) { coins += r.coins || 0; xp += r.xp || 0; }
  return { coins, xp, ...levelFromXp(xp) };
}

export async function hasReward(key) { return !!(await db.get('ledger', key)); }

// 發放獎勵。key 要能代表「哪一件事」，例如 readLesson:2026-12-07，同一個 key 只會發一次。
export async function grant(type, key) {
  const rule = REWARDS[type];
  if (!rule) return null;
  const id = `${type}:${key}`;
  if (await db.get('ledger', id)) return null;
  const rec = { id, type, coins: rule.coins, xp: rule.xp, label: rule.label, date: today(), at: nowIso() };
  await db.put('ledger', rec);
  await touchActivity(type);
  emit();
  return rec;
}

// ---- 每日學習紀錄 ----
export async function touchActivity(kind, minutes = 0) {
  const d = today();
  const r = (await db.get('activity', d)) || { date: d, actions: {}, minutes: 0 };
  r.actions[kind] = (r.actions[kind] || 0) + 1;
  r.minutes = (r.minutes || 0) + minutes;
  await db.put('activity', r);
}

export async function addMinutes(n) {
  const d = today();
  const r = (await db.get('activity', d)) || { date: d, actions: {}, minutes: 0 };
  r.minutes = (r.minutes || 0) + n;
  await db.put('activity', r);
}

export async function weekDays() {
  const ws = weekStart();
  const list = await db.all('activity');
  return list.filter((a) => a.date >= ws && a.date <= addDays(ws, 6)).length;
}

export async function totalDays() { return (await db.all('activity')).length; }

// ---- 繼續上次學習 ----
export async function setLast(hash, label) { await db.kvSet('last', { hash, label, at: nowIso() }); }
export async function getLast() { return db.kvGet('last', null); }

// 是否已有任何學習資料（用於備份提醒）
export async function hasAnyData() {
  for (const s of ['ledger', 'vocab', 'lessonProgress', 'tests']) if ((await db.count(s)) > 0) return true;
  return false;
}
