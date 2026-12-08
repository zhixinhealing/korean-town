// 單字庫、文法庫、錯題本的資料操作。
// 去除重複：同一個韓文原形只保留一筆，但保留不同的學習來源與不同詞義。
import * as db from './db.js';
import * as srs from './srs.js';
import { today, nowIso } from './date.js';

export const vocabId = (lemma) => 'v:' + lemma.trim();
export const grammarId = (form) => 'g:' + form.trim();

function addSource(list, src) {
  const arr = list || [];
  const old = arr.find((s) => s.type === src.type && s.id === src.id);
  if (!old) arr.push(src);
  else if (src.t !== undefined) old.t = src.t; // 同一首歌：記住最新收藏的時間點
  return arr;
}

// 從教材或手動新增單字
export async function upsertVocab(v, source) {
  const id = vocabId(v.lemma);
  const ex = await db.get('vocab', id);
  const sense = { meaning: v.meaning, pos: v.pos || '' };
  if (!ex) {
    const rec = {
      id, lemma: v.lemma.trim(), senses: [sense],
      pronunciation: v.pronunciation || '', soundChange: v.soundChange || '',
      collocations: v.collocations || [], conjugations: v.conjugations || [],
      examples: (v.examples || []).map((e) => ({ ...e, sourceLabel: source ? source.title : '' })),
      sources: source ? [source] : [], themes: source && source.theme ? [source.theme] : [],
      familiarity: v.familiarity ?? 1, notes: v.notes || '', createdAt: nowIso(), addedDate: today()
    };
    await db.put('vocab', rec);
    return rec;
  }
  if (!ex.senses.some((s) => s.meaning === sense.meaning)) ex.senses.push(sense);
  if (source) {
    ex.sources = addSource(ex.sources, source);
    if (source.theme && !(ex.themes || []).includes(source.theme)) ex.themes = [...(ex.themes || []), source.theme];
  }
  for (const k of ['pronunciation', 'soundChange']) if (!ex[k] && v[k]) ex[k] = v[k];
  for (const c of v.collocations || []) if (!ex.collocations.includes(c)) ex.collocations.push(c);
  for (const c of v.conjugations || []) if (!ex.conjugations.includes(c)) ex.conjugations.push(c);
  for (const e of v.examples || []) if (!ex.examples.some((x) => x.ko === e.ko)) ex.examples.push({ ...e, sourceLabel: source ? source.title : '' });
  await db.put('vocab', ex);
  return ex;
}

export async function upsertGrammar(g, source) {
  const id = grammarId(g.form);
  const ex = await db.get('grammar', id);
  if (!ex) {
    const rec = {
      id, form: g.form.trim(), meaning: g.meaning, usage: g.usage || '', attach: g.attach || '',
      batchim: g.batchim || '', mistakes: g.mistakes || [], similar: g.similar || [],
      examples: g.examples || [], sources: source ? [source] : [], familiarity: g.familiarity ?? 1,
      notes: g.notes || '', createdAt: nowIso(), addedDate: today()
    };
    await db.put('grammar', rec);
    return rec;
  }
  if (source) ex.sources = addSource(ex.sources, source);
  if (ex.meaning !== g.meaning && g.meaning && !(ex.altMeanings || []).includes(g.meaning)) ex.altMeanings = [...(ex.altMeanings || []), g.meaning];
  for (const e of g.examples || []) if (!ex.examples.some((x) => x.ko === e.ko)) ex.examples.push(e);
  await db.put('grammar', ex);
  return ex;
}

export async function deleteItem(store, id) {
  await db.del(store, id);
  await srs.remove(store === 'vocab' ? 'vocab' : 'grammar', id);
}

// ---- 錯題本 ----
// q：題目內容快照（之後教材修改也能重新練習）
export async function addMistake({ source, sourceId, sourceLabel, category, q, given }) {
  const id = `${source}:${sourceId}:${q.id}`;
  const ex = await db.get('mistakes', id);
  const rec = ex || { id, source, sourceId, sourceLabel, category: category || '', q, wrongCount: 0, correctStreak: 0, status: 'open', createdAt: nowIso() };
  rec.wrongCount += 1;
  rec.correctStreak = 0;
  rec.status = 'open';
  rec.given = given ?? null;
  rec.lastWrong = today();
  rec.q = q;
  await db.put('mistakes', rec);
  return rec;
}

// 重新練習答對：連續答對兩次就標記為已解決
export async function mistakeCorrect(id) {
  const r = await db.get('mistakes', id);
  if (!r) return null;
  r.correctStreak += 1;
  if (r.correctStreak >= 2) r.status = 'resolved';
  await db.put('mistakes', r);
  return r;
}

export async function openMistakes() { return (await db.all('mistakes')).filter((m) => m.status === 'open'); }
