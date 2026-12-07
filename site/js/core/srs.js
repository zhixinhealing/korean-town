// 間隔複習：第 1、3、7、14、30 天，依答題結果調整。
import * as db from './db.js';
import { today, addDays } from './date.js';

export const INTERVALS = [1, 3, 7, 14, 30];

// 加入複習排程（已存在就不變）。第一次複習排在明天。
export async function ensure(type, refId) {
  const id = `${type}:${refId}`;
  const ex = await db.get('srs', id);
  if (ex) return ex;
  const rec = { id, type, refId, stage: 0, due: addDays(today(), INTERVALS[0]), reps: 0, lapses: 0, correct: 0, wrong: 0, lastResult: null, lastReviewed: null };
  await db.put('srs', rec);
  return rec;
}

// result：'again'（忘記了）| 'hard'（有點模糊）| 'good'（記得）
export async function grade(id, result) {
  const r = await db.get('srs', id);
  if (!r) return null;
  const t = today();
  r.reps += 1;
  r.lastResult = result;
  r.lastReviewed = t;
  if (result === 'good') {
    r.correct += 1;
    r.stage = Math.min(r.stage + 1, INTERVALS.length - 1);
    r.due = addDays(t, INTERVALS[r.stage]);
    r.mastered = r.stage === INTERVALS.length - 1;
  } else if (result === 'hard') {
    r.due = addDays(t, INTERVALS[Math.max(r.stage - 1, 0)]);
  } else {
    r.wrong += 1;
    r.lapses += 1;
    r.stage = 0;
    r.mastered = false;
    r.due = addDays(t, INTERVALS[0]);
  }
  await db.put('srs', r);
  await syncFamiliarity(r, result);
  return r;
}

// 依複習結果自動調整單字熟悉程度（使用者手動標記的較高等級會保留）
async function syncFamiliarity(r, result) {
  const store = r.type === 'vocab' ? 'vocab' : 'grammar';
  const item = await db.get(store, r.refId);
  if (!item) return;
  const fam = item.familiarity ?? 0;
  let next = fam;
  if (result === 'again') next = Math.min(fam, 1) || 1;
  else if (result === 'good' && r.stage >= 2 && fam < 2) next = 2;
  else if (result === 'good' && fam < 1) next = 1;
  if (next !== fam) { item.familiarity = next; await db.put(store, item); }
}

export async function dueList(date = today()) {
  return (await db.all('srs')).filter((r) => r.due <= date).sort((a, b) => a.due.localeCompare(b.due));
}

export async function dueCount() { return (await dueList()).length; }

export async function remove(type, refId) { await db.del('srs', `${type}:${refId}`); }

// 已掌握：熟悉程度為「聽得懂」以上，或已連續答對到最後一個間隔
export function isMastered(item, srsRec) {
  return (item.familiarity ?? 0) >= 3 || !!(srsRec && srsRec.mastered);
}
