// 小鎮共用：今日任務、地圖標記、夥伴問候。首頁與全螢幕地圖讀同一份狀態。
import { todayPick, lessonStatus } from './content.js';
import * as store from './store.js';
import * as db from './db.js';
import { dueCount } from './srs.js';
import { today } from './date.js';

export function pickGreeting(items, period) {
  const own = items.filter((g) => g.when === period); // 先用這個時段專屬的台詞，切換時間時台詞才會跟著變
  const pool = own.length ? own : items.filter((g) => g.when === 'any');
  const seed = Number(today().replace(/-/g, '')) + period.length;
  return pool[seed % pool.length] || items[0];
}

export async function todayState() {
  const progress = new Map((await db.all('lessonProgress')).map((p) => [p.lessonId, p]));
  const pick = await todayPick();
  const lesson = pick.lesson;
  const due = await dueCount();
  const tasks = [];
  if (lesson) {
    tasks.push({ label: `閱讀教材：${lesson.titleZh}`, href: `#/lesson/${lesson.id}`, done: !!(progress.get(lesson.id) || {}).done, reward: store.REWARDS.readLesson.coins });
    tasks.push({ label: '完成今日文法練習', href: `#/lesson/${lesson.id}?section=grammar`, done: await store.hasReward(`grammarPractice:${lesson.id}`), reward: store.REWARDS.grammarPractice.coins });
  }
  const reviewDone = await store.hasReward(`dailyReview:${today()}`);
  tasks.push({ label: due ? `複習 ${due} 個待複習項目` : (reviewDone ? '今日複習已完成' : '今天沒有待複習項目'), href: '#/review?mode=due', done: reviewDone || !due, reward: store.REWARDS.dailyReview.coins });
  // 地圖標記：書店有今日閱讀或文法練習沒完成、自習室有待複習 →「！」；今天的新教材還沒讀 →「★」
  const marks = {};
  if (lesson && tasks.slice(0, 2).some((x) => !x.done)) marks.bookstore = { task: true };
  if (due && !reviewDone) marks.study = { task: true };
  if (lesson && pick.isToday && lessonStatus(progress.get(lesson.id)) === 'new') marks.bookstore = { ...(marks.bookstore || {}), fresh: true };
  return { progress, pick, lesson, tasks, marks };
}
