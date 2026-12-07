// 檢查 site/content 裡的教材 JSON 是否格式正確，並回報網站容量。
// 使用方式（需要 Node.js）：node tools/validate-content.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('../site/', import.meta.url).pathname;
const THEMES = ['daily', 'culture', 'growth', 'travel', 'news', 'lifestyle', 'weekly'];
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
  if (L.source?.type === 'cited' && !L.source.url) fail(file, '引用真實文章必須附 source.url');
  if ((L.body?.ko || []).length !== (L.body?.zh || []).length) fail(file, 'body.ko 與 body.zh 段落數不同');
  (L.vocab || []).forEach((v, i) => { if (!v.lemma || !v.meaning || !v.pos) fail(file, `vocab[${i}] 缺少 lemma／meaning／pos`); });
  if (!L.grammar?.form) fail(file, '缺少 grammar.form');
  checkQuestions(file, L.quiz, 'quiz');
  checkQuestions(file, L.grammar?.practice, 'grammar.practice');
}
const pl = JSON.parse(readFileSync(join(ROOT, 'content', index.placement), 'utf8'));
checkQuestions(index.placement, pl.questions, 'questions');

// 網站容量
let total = 0;
const walk = (d) => readdirSync(d).forEach((f) => { const p = join(d, f); const s = statSync(p); if (s.isDirectory()) walk(p); else total += s.size; });
walk(ROOT);
console.log(problems ? `\n發現 ${problems} 個問題。` : `\n✓ ${index.lessons.length} 篇教材與程度測試格式正確。`);
console.log(`網站容量：${(total / 1024 / 1024).toFixed(2)} MB（目標 15 MB 以內）`);
process.exit(problems ? 1 : 0);
