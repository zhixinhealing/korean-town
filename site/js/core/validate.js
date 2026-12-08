// 教材格式檢查：匯入 GPT／Gemini 產生的教材前，先確認欄位齊全。
import { THEMES } from './content.js';

const isStr = (v) => typeof v === 'string' && v.trim() !== '';
const isArr = (v) => Array.isArray(v);

export function validateLesson(L) {
  const errors = [];
  const warns = [];
  if (!L || typeof L !== 'object') return { ok: false, errors: ['不是有效的 JSON 物件'], warns };
  if (L.kind !== 'lesson') errors.push('kind 必須是 "lesson"');
  if (!isStr(L.id)) errors.push('缺少 id');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(L.date || '')) errors.push('date 格式須為 YYYY-MM-DD');
  if (!THEMES[L.theme]) errors.push(`theme 須為：${Object.keys(THEMES).join(', ')}`);
  if (!L.title || !isStr(L.title.ko) || !isStr(L.title.zh)) errors.push('缺少 title.ko 或 title.zh');
  const src = L.source || {};
  if (!['original', 'cited', 'news', 'song'].includes(src.type)) errors.push('source.type 須為 "original"（自編）、"cited"（引用文章）、"news"（新聞學習改寫）或 "song"（歌曲教材）');
  if ((src.type === 'cited' || src.type === 'news') && !isStr(src.url)) errors.push('引用文章或新聞時必須提供 source.url，以便查核');
  if ((src.type === 'cited' || src.type === 'news') && !isStr(src.name)) errors.push('引用文章或新聞時必須提供 source.name');
  if (src.type === 'news' && !isStr(src.eventDate)) errors.push('新聞教材須提供 source.eventDate（事件日期）');
  if (!L.body || !isArr(L.body.ko) || !L.body.ko.length) errors.push('缺少 body.ko（韓文段落陣列）');
  else if (!isArr(L.body.zh) || L.body.zh.length !== L.body.ko.length) errors.push('body.zh 的段落數須與 body.ko 相同');
  if (!isArr(L.keyPoints) || L.keyPoints.length < 1) warns.push('建議提供 keyPoints（文章重點）');
  if (!isArr(L.vocab) || !L.vocab.length) errors.push('缺少 vocab（單字）');
  else L.vocab.forEach((v, i) => { if (!isStr(v.lemma) || !isStr(v.meaning) || !isStr(v.pos)) errors.push(`vocab[${i}] 缺少 lemma／meaning／pos`); });
  if (!L.grammar || !isStr(L.grammar.form) || !isStr(L.grammar.meaning)) errors.push('缺少 grammar.form 或 grammar.meaning');
  checkQuestions(L.quiz, 'quiz', errors);
  if (L.grammar && L.grammar.practice) checkQuestions(L.grammar.practice, 'grammar.practice', errors);
  return { ok: errors.length === 0, errors, warns };
}

export function checkQuestions(list, name, errors) {
  if (!list) return;
  if (!isArr(list)) { errors.push(`${name} 須為陣列`); return; }
  list.forEach((q, i) => {
    const p = `${name}[${i}]`;
    if (!isStr(q.id)) errors.push(`${p} 缺少 id`);
    if (q.type === 'choice') {
      if (!isArr(q.options) || q.options.length < 2) errors.push(`${p} 至少需要兩個選項`);
      if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= (q.options || []).length) errors.push(`${p} answer 須為正確選項的索引（從 0 開始）`);
    } else if (q.type === 'input') {
      if (!isArr(q.answers) || !q.answers.length) errors.push(`${p} 需要 answers（可接受的答案陣列）`);
    } else if (q.type === 'order') {
      if (!isArr(q.tokens) || !isArr(q.answers) || !q.answers.length) errors.push(`${p} 需要 tokens 與 answers`);
    } else errors.push(`${p} type 須為 choice、input 或 order`);
  });
}
