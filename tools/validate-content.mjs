// 檢查 site/content 裡的教材 JSON 是否格式正確，並回報網站容量。
// 使用方式（需要 Node.js）：node tools/validate-content.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('../site/', import.meta.url).pathname;
const THEMES = ['daily', 'culture', 'growth', 'travel', 'news', 'lifestyle', 'weekly', 'song'];
let problems = 0;
const fail = (file, msg) => { problems++; console.log(`✗ ${file}：${msg}`); };

function checkQuestions(file, list, name) {
  (list || []).forEach((q, i) => {
    const p = `${name}[${i}]`;
    if (!q.id) fail(file, `${p} 缺少 id`);
    if (q.type === 'choice' && !(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < (q.options || []).length)) fail(file, `${p} answer 不在選項範圍內`);
    if ((q.type === 'input' || q.type === 'order') && !(q.answers || []).length) fail(file, `${p} 缺少 answers`);
  });
}

const index = JSON.parse(readFileSync(join(ROOT, 'content/index.json'), 'utf8'));
const ids = new Set();
for (const meta of index.lessons) {
  const file = `content/${meta.file}`;
  let L;
  try { L = JSON.parse(readFileSync(join(ROOT, file), 'utf8')); } catch (e) { fail(file, `無法讀取或 JSON 格式錯誤：${e.message}`); continue; }
  if (ids.has(L.id)) fail(file, `id 重複：${L.id}`);
  ids.add(L.id);
  if (L.id !== meta.id || L.date !== meta.date) fail(file, 'index.json 裡的 id／date 與檔案內容不一致');
  if (!THEMES.includes(L.theme)) fail(file, `theme 不正確：${L.theme}`);
  if ((L.source?.type === 'cited' || L.source?.type === 'news') && !L.source.url) fail(file, '引用文章或新聞必須附 source.url');
  if ((L.body?.ko || []).length !== (L.body?.zh || []).length) fail(file, 'body.ko 與 body.zh 段落數不同');
  (L.vocab || []).forEach((v, i) => { if (!v.lemma || !v.meaning || !v.pos) fail(file, `vocab[${i}] 缺少 lemma／meaning／pos`); });
  if (!L.grammar?.form) fail(file, '缺少 grammar.form');
  checkQuestions(file, L.quiz, 'quiz');
  checkQuestions(file, L.grammar?.practice, 'grammar.practice');
}
const pl = JSON.parse(readFileSync(join(ROOT, 'content', index.placement), 'utf8'));
checkQuestions(index.placement, pl.questions, 'questions');

// 冒險關卡
const advIdx = JSON.parse(readFileSync(join(ROOT, 'content/adventure/index.json'), 'utf8'));
let levels = 0;
for (const c of advIdx.chapters) {
  const ch = JSON.parse(readFileSync(join(ROOT, 'content', c.file), 'utf8'));
  for (const l of ch.levels) {
    levels++;
    if (!l.id || !Array.isArray(l.stages) || !l.stages.length) fail(c.file, `關卡 ${l.id} 缺少 stages`);
    for (const st of l.stages || []) {
      if (!['match', 'memory', 'spell', 'quiz'].includes(st.game)) fail(c.file, `關卡 ${l.id} 的 game 不正確：${st.game}`);
      if (st.game === 'quiz') checkQuestions(c.file, st.questions, `${l.id}.questions`);
      if ((st.game === 'match' || st.game === 'memory') && (st.pairs || []).length < 2) fail(c.file, `關卡 ${l.id} 配對少於 2 組`);
    }
  }
}
// 會話情境
const talk = JSON.parse(readFileSync(join(ROOT, 'content/talk/scenarios.json'), 'utf8'));
for (const sc of talk.scenarios) for (const [j, l] of sc.lines.entries()) {
  if (l.type === 'choice' && !l.options.some((o) => o.correct)) fail('content/talk/scenarios.json', `${sc.id} 第 ${j} 行沒有正確選項`);
  if (l.type === 'choice' && l.options.some((o) => !o.correct && !o.why)) fail('content/talk/scenarios.json', `${sc.id} 第 ${j} 行的錯誤選項缺少 why 說明`);
}
// 商店
const cat = JSON.parse(readFileSync(join(ROOT, 'content/shop/catalog.json'), 'utf8'));
const slots = new Set(cat.slots.map((x) => x.id));
for (const it of cat.items) if (!slots.has(it.slot)) fail('content/shop/catalog.json', `${it.id} 的 slot 不存在`);
console.log(`冒險關卡 ${levels} 關、會話情境 ${talk.scenarios.length} 個、商店物品 ${cat.items.length} 件。`);

// 網站容量
let total = 0;
const walk = (d) => readdirSync(d).forEach((f) => { const p = join(d, f); const s = statSync(p); if (s.isDirectory()) walk(p); else total += s.size; });
walk(ROOT);
console.log(problems ? `\n發現 ${problems} 個問題。` : `\n✓ ${index.lessons.length} 篇教材與程度測試格式正確。`);
console.log(`網站容量：${(total / 1024 / 1024).toFixed(2)} MB（目標 15 MB 以內）`);
process.exit(problems ? 1 : 0);
