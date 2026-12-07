// 冒險中心資料：章節（網站內建＋匯入）、關卡、成績、我的單字練功場。
import * as db from './db.js';
import { fetchJSON } from './content.js';
import { shuffle } from './games.js';

export const DIFF = [{ id: 1, name: '初級' }, { id: 2, name: '中級' }, { id: 3, name: '高級' }];

export async function chapters() {
  const idx = await fetchJSON('adventure/index.json');
  const list = [];
  for (const c of idx.chapters) list.push({ ...(await fetchJSON(c.file)), origin: 'site' });
  for (const p of await db.all('userPacks')) if (p.kind === 'adventure-chapter') list.push({ ...p.data, origin: 'user' });
  return list;
}

export async function findLevel(levelId) {
  if (levelId === 'my-practice') return { chapter: { id: 'mine', title: '我的單字練功場' }, level: await myPracticeLevel() };
  for (const c of await chapters()) {
    const i = c.levels.findIndex((l) => l.id === levelId);
    if (i >= 0) return { chapter: c, level: c.levels[i], next: c.levels[i + 1] || null };
  }
  return null;
}

export async function progressMap() { return new Map((await db.all('gameProgress')).map((p) => [p.levelId, p])); }

// 用學過的單字與文法（來自每日教材、歌曲、影片等）自動組出練習關卡
export async function myPracticeLevel() {
  const vocab = shuffle(await db.all('vocab'));
  const grammar = shuffle(await db.all('grammar'));
  if (vocab.length < 4) return null;
  const meaning = (v) => v.senses[0].meaning;
  const pairs = vocab.slice(0, 6).map((v) => ({ ko: v.lemma, zh: meaning(v) }));
  const qs = vocab.slice(0, 6).map((v, i) => ({
    id: 'v' + i, type: 'choice', level: 1, prompt: `「${v.lemma}」的意思是？`,
    options: [meaning(v), ...shuffle(vocab.filter((x) => x.id !== v.id).map(meaning)).filter((m, k, a) => m !== meaning(v) && a.indexOf(m) === k).slice(0, 3)], answer: 0,
    explain: v.examples && v.examples[0] ? `例句：${v.examples[0].ko}（${v.examples[0].zh || ''}）` : ''
  }));
  for (const [i, g] of grammar.slice(0, 3).entries()) {
    const others = grammar.filter((x) => x.id !== g.id).map((x) => x.meaning);
    if (others.length >= 1) qs.push({ id: 'g' + i, type: 'choice', level: 2, prompt: `「${g.form}」是什麼意思？`, options: [g.meaning, ...shuffle(others).slice(0, 3)], answer: 0 });
  }
  const spell = vocab.filter((v) => /^[가-힣]{2,4}$/.test(v.lemma)).slice(0, 3).map((v) => ({ word: v.lemma, zh: meaning(v) }));
  const stages = [{ game: 'match', title: '單字配對', pairs }];
  if (spell.length) stages.push({ game: 'spell', title: '韓文拼字', items: spell });
  stages.push({ game: 'quiz', title: '意思挑戰', questions: qs });
  return { id: 'my-practice', title: '我的單字練功場', ko: '나의 단어 연습장', intro: '用你在每日教材、歌曲與影片學過的單字和文法出題，每次題目都不一樣。', stages, dynamic: true };
}

// 一般關卡最後加上 3 題「複習學過的單字」（單字庫至少 4 個時）
export async function reviewStage() {
  const vocab = shuffle(await db.all('vocab'));
  if (vocab.length < 4) return null;
  const meaning = (v) => v.senses[0].meaning;
  return {
    game: 'quiz', title: '複習學過的單字', review: true,
    questions: vocab.slice(0, 3).map((v, i) => ({ id: 'r' + i, type: 'choice', level: 1, prompt: `複習：「${v.lemma}」的意思是？`, options: [meaning(v), ...shuffle(vocab.filter((x) => x.id !== v.id).map(meaning)).filter((m) => m !== meaning(v)).slice(0, 3)], answer: 0 }))
  };
}

export function validateChapter(c) {
  const errors = [];
  if (!c || c.kind !== 'adventure-chapter') errors.push('kind 必須是 "adventure-chapter"');
  if (!c || !c.id || !c.title) errors.push('缺少 id 或 title');
  if (!c || !Array.isArray(c.levels) || !c.levels.length) errors.push('levels 必須是陣列且至少一關');
  else c.levels.forEach((l, i) => {
    if (!l.id || !l.title) errors.push(`levels[${i}] 缺少 id 或 title`);
    if (!Array.isArray(l.stages) || !l.stages.length) errors.push(`levels[${i}] 缺少 stages`);
    else l.stages.forEach((s, j) => { if (!['match', 'memory', 'spell', 'quiz'].includes(s.game)) errors.push(`levels[${i}].stages[${j}] 的 game 須為 match、memory、spell 或 quiz`); });
  });
  return { ok: !errors.length, errors };
}
