#!/usr/bin/env node
// 每日教材發布：把 site/content/queue/ 裡「日期已到」的教材移到 site/content/lessons/，並更新教材目錄。
// - 以臺灣時間（UTC+8）判斷日期；網站本身也會等到當天 06:00 才顯示當日教材。
// - 發布前驗證格式、來源、答案與必要欄位；不合格的教材留在佇列，不會發布。
// - 同一天重跑不會重複建立（已在目錄裡的日期直接略過）。
// - 週日：如果佇列沒有當天教材，會用「本週已發布的教材」自動產生每週複習。
// - 結果寫進 site/content/publish-status.json，網站「我的 › 網站管理」會顯示最後成功時間與失敗原因。
// 用法：node tools/publish-daily.mjs [--date=YYYY-MM-DD] [--check]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = path.join(ROOT, 'site/content');
const QUEUE = path.join(CONTENT, 'queue');
const INDEX = path.join(CONTENT, 'index.json');
const STATUS = path.join(CONTENT, 'publish-status.json');
const SONGS = path.join(CONTENT, 'songs');

const arg = (k) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1];
const CHECK_ONLY = process.argv.includes('--check');
const taipeiNow = () => new Date(Date.now() + 8 * 3600e3);
const TODAY = arg('date') || taipeiNow().toISOString().slice(0, 10);
const nowIso = () => new Date().toISOString();
const readJSON = (p, d) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { if (d !== undefined) return d; throw new Error(`讀不到 ${path.relative(ROOT, p)}：${e.message}`); } };
const writeJSON = (p, v) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(v, null, 1) + '\n'); };
const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const weekday = (d) => new Date(d + 'T00:00:00Z').getUTCDay(); // 0 = 星期日

const THEMES = ['daily', 'culture', 'growth', 'travel', 'news', 'lifestyle', 'weekly', 'song'];
const LEVELS = ['初級', '初中級', '中級'];
const isStr = (v) => typeof v === 'string' && v.trim() !== '';
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');

// ---- 驗證（比網站匯入時更嚴格，用於每日發布）----
export function validate(L, { publishedNews = [], songIds = new Set(), songDur = {} } = {}) {
  const e = [];
  if (!L || typeof L !== 'object') return ['不是 JSON 物件'];
  if (L.kind !== 'lesson') e.push('kind 必須是 lesson');
  if (!isDate(L.date)) e.push('date 格式須為 YYYY-MM-DD');
  if (L.id !== L.date) e.push('id 須與 date 相同（每天一篇）');
  if (!THEMES.includes(L.theme)) e.push(`theme 須為 ${THEMES.join('/')}`);
  if (!LEVELS.includes(L.level)) e.push(`level 須為 ${LEVELS.join('/')}`);
  if (!(L.minutes >= 3 && L.minutes <= 15)) e.push('minutes（預估閱讀分鐘）須在 3～15');
  if (!isStr(L.topic)) e.push('缺少 topic（主題）');
  if (!L.title || !isStr(L.title.ko) || !isStr(L.title.zh)) e.push('缺少 title.ko／title.zh');
  const ko = (L.body || {}).ko || [], zh = (L.body || {}).zh || [];
  if (L.theme !== 'weekly' && (ko.length < 5 || ko.length > 8)) e.push(`短文須 5～8 句（目前 ${ko.length} 句）`);
  if (ko.length !== zh.length || zh.some((s) => !isStr(s))) e.push('每一句韓文都要有對應的中文翻譯');
  if (ko.some((s) => !isStr(s))) e.push('短文有空白句子');
  const v = L.vocab || [];
  if (v.length < 3 || v.length > 8) e.push(`單字須 3～8 個（目前 ${v.length}）`);
  v.forEach((w, i) => { if (!isStr(w.lemma) || !isStr(w.meaning) || !isStr(w.pos)) e.push(`vocab[${i}] 缺少 lemma／meaning／pos`); });
  if (new Set(v.map((w) => w.lemma)).size !== v.length) e.push('單字重複');
  if (!L.grammar || !isStr(L.grammar.form) || !isStr(L.grammar.meaning)) e.push('缺少文法 form／meaning');
  const q = L.quiz || [];
  if (q.length < 1 || q.length > 12) e.push(`小練習須 1～12 題（目前 ${q.length}）`);
  q.forEach((x, i) => {
    if (!isStr(x.id) || !isStr(x.prompt)) e.push(`quiz[${i}] 缺少 id 或題目`);
    if (x.type !== 'choice') e.push(`quiz[${i}] 目前只接受選擇題`);
    const o = x.options || [];
    if (o.length < 2 || o.some((s) => !isStr(s))) e.push(`quiz[${i}] 選項不足或有空白`);
    if (new Set(o).size !== o.length) e.push(`quiz[${i}] 選項重複`);
    if (!Number.isInteger(x.answer) || x.answer < 0 || x.answer >= o.length) e.push(`quiz[${i}] 答案索引錯誤`);
  });
  if (new Set(q.map((x) => x.id)).size !== q.length) e.push('題目 id 重複');
  const s = L.source || {};
  if (L.theme === 'news') {
    if (s.type !== 'news') e.push('新聞教材的 source.type 須為 news');
    if (!isStr(s.name) || !/^https:\/\/\S+$/.test(s.url || '')) e.push('新聞須有來源名稱與 https 連結');
    if (!isDate(s.articleDate)) e.push('新聞須有 articleDate（新聞發布日期）');
    const ev = String(s.eventDate || '').split('～');
    if (!ev.every(isDate)) e.push('新聞須有 eventDate（事件日期，可用「起～迄」）');
    if (isDate(s.articleDate) && s.articleDate > L.date) e.push('新聞發布日期不能晚於教材發布日');
    if (!isStr(s.eventKey)) e.push('新聞須有 eventKey（避免重複事件）');
    if (!/學習改寫/.test(s.note || '')) e.push('新聞須標示「學習改寫」');
    const dup = publishedNews.find((n) => n.id !== L.id && (n.sourceUrl === s.url || n.eventKey === s.eventKey));
    if (dup) e.push(`和 ${dup.id} 的新聞是同一事件或同一來源`);
  } else if (L.theme === 'song') {
    const sg = L.song || {};
    if (!songIds.has(sg.id)) e.push(`找不到唱片行歌曲 ${sg.id}`);
    if (!(sg.points || []).length) e.push('歌曲教材須有時間點 song.points');
    (sg.points || []).forEach((p, i) => { if (!(p.t >= 0) || (songDur[sg.id] && p.t > songDur[sg.id])) e.push(`song.points[${i}] 時間點超出歌曲長度`); });
    if (!/不含歌詞/.test(s.note || '')) e.push('歌曲教材須註明「不含歌詞」');
  } else if (L.theme !== 'weekly') {
    if (!['original', 'cited'].includes(s.type)) e.push('source.type 須為 original 或 cited');
  }
  return e;
}

// ---- 週日：用本週已發布的教材產生複習 ----
function weeklyReview(date, idx) {
  const from = addDays(date, -6), to = addDays(date, -1);
  const week = idx.lessons.filter((l) => l.date >= from && l.date <= to && l.theme !== 'weekly').sort((a, b) => a.date.localeCompare(b.date));
  if (!week.length) return null;
  const full = week.map((m) => ({ meta: m, L: readJSON(path.join(CONTENT, m.file)) }));
  const words = []; const seen = new Set();
  for (const { meta, L } of full) for (const v of L.vocab || []) if (!seen.has(v.lemma)) { seen.add(v.lemma); words.push({ ...v, from: meta }); }
  const grams = full.map(({ meta, L }) => ({ ...L.grammar, from: meta })).filter((g) => g.form);
  const pick = (arr, n, offset = 0) => arr.filter((_, i) => i % Math.max(1, Math.floor(arr.length / n)) === offset % Math.max(1, Math.floor(arr.length / n))).slice(0, n);
  const vocab = pick(words, 5);
  // 題量依實際資料：每篇 1 題單字＋文法各 1 題，最多 12 題
  const quiz = [];
  const meanings = words.map((w) => w.meaning);
  full.forEach(({ meta, L }, k) => {
    const w = (L.vocab || [])[k % Math.max(1, (L.vocab || []).length)];
    if (w) {
      const wrong = meanings.filter((m) => m !== w.meaning).sort((a, b) => (a.length * 7 + k) % 5 - (b.length * 7 + k) % 5).slice(0, 3);
      if (wrong.length >= 1) quiz.push({ id: `w-${meta.id}`, type: 'choice', prompt: `「${w.lemma}」是什麼意思？（${meta.date.slice(5).replace('-', '/')}〈${meta.titleZh}〉）`, options: [w.meaning, ...wrong], answer: 0, explain: `出自 ${meta.date}〈${meta.titleZh}〉。` });
    }
  });
  grams.forEach((g, k) => {
    const wrong = grams.filter((x) => x.form !== g.form).map((x) => x.meaning).filter((m, i, a) => a.indexOf(m) === i && m !== g.meaning).slice(0, 3);
    if (wrong.length >= 1) quiz.push({ id: `g-${g.from.id}`, type: 'choice', prompt: `文法「${g.form}」是什麼意思？`, options: [g.meaning, ...wrong], answer: 0, explain: `出自 ${g.from.date}〈${g.from.titleZh}〉。` });
  });
  // 選項順序固定打散（用日期當種子，重跑結果相同）
  let seed = Number(date.replace(/-/g, ''));
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (const x of quiz) {
    const ord = x.options.map((_, i) => i);
    for (let i = ord.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ord[i], ord[j]] = [ord[j], ord[i]]; }
    x.options = ord.map((i) => x.options[i]); x.answer = ord.indexOf(0);
  }
  const first = (t) => String(t || '').split(/(?<=[.!?。！？])\s+/)[0];
  const firstLines = full.map(({ meta, L }) => [first((L.body.ko || [])[0]), first((L.body.zh || [])[0]), meta]).filter(([a]) => a);
  const ko = ['이번 주에 배운 내용을 다시 읽어 봐요.', ...firstLines.slice(0, 6).map(([a]) => a), '틀린 문제는 오답 노트에서 다시 풀어 보세요.'].slice(0, 8);
  const zh = ['一起重讀這週學過的內容吧。', ...firstLines.slice(0, 6).map(([, b, m]) => `${b}（${m.date.slice(5).replace('-', '/')}〈${m.titleZh}〉）`), '答錯的題目可以到錯題本再練一次。'].slice(0, 8);
  return {
    kind: 'lesson', schemaVersion: 2, id: date, date, theme: 'weekly', topic: '本週複習', level: '初中級', minutes: Math.min(15, 4 + quiz.length),
    title: { ko: '이번 주 복습', zh: `本週複習（${from.slice(5).replace('-', '/')}～${to.slice(5).replace('-', '/')}）` },
    source: { type: 'original', name: '차곡차곡 한국어 每週複習', note: `只從本週已發布的 ${full.length} 篇教材出題：${week.map((m) => m.date.slice(5)).join('、')}。題量依實際內容產生。` },
    reviewOf: week.map((m) => m.id),
    body: { ko, zh }, vocab: vocab.map(({ from, ...w }) => ({ ...w, examples: w.examples || [], fromLesson: from.id })),
    grammar: (() => { const { from, ...g } = grams[0]; return { ...g, fromLesson: from.id }; })(),
    quiz: quiz.slice(0, 12)
  };
}

const entryOf = (L, file) => ({
  id: L.id, date: L.date, theme: L.theme, topic: L.topic, level: L.level, minutes: L.minutes, titleKo: L.title.ko, titleZh: L.title.zh, file,
  ...(L.theme === 'news' ? { sourceUrl: L.source.url, eventKey: L.source.eventKey } : {}),
  ...(L.theme === 'song' ? { songId: L.song.id } : {})
});

function main() {
  const status = readJSON(STATUS, {});
  const run = { at: nowIso(), target: TODAY, published: [], skipped: [], errors: [], warnings: [] };
  let idx;
  try {
    idx = readJSON(INDEX);
    const songs = new Set(); const songDur = {};
    for (const f of fs.existsSync(SONGS) ? fs.readdirSync(SONGS).filter((f) => f.endsWith('.json') && f !== 'index.json') : []) { const s = readJSON(path.join(SONGS, f)); songs.add(s.id); songDur[s.id] = s.duration || 0; }
    const ids = new Set(idx.lessons.map((l) => l.id));
    const qfiles = fs.existsSync(QUEUE) ? fs.readdirSync(QUEUE).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort() : [];
    const news = () => idx.lessons.filter((l) => l.theme === 'news');
    // 檢查佇列全部內容（--check 只檢查不發布）
    for (const f of qfiles) {
      let L; try { L = readJSON(path.join(QUEUE, f)); } catch (e) { run.errors.push(`${f}：${e.message}`); continue; }
      const errs = validate(L, { publishedNews: news(), songIds: songs, songDur });
      if (f !== `${L.date}.json`) errs.push('檔名須為「日期.json」');
      // 日期還沒到的教材有問題時先提醒（不算今天發布失敗），日期已到的才算失敗
      if (errs.length) { (L.date > TODAY && !CHECK_ONLY ? run.warnings : run.errors).push(`${f}：${errs.join('；')}`); continue; }
      if (CHECK_ONLY || L.date > TODAY) continue;
      if (ids.has(L.id)) { run.skipped.push(`${L.id}（已發布，移除佇列重複檔）`); fs.unlinkSync(path.join(QUEUE, f)); continue; }
      const file = `lessons/${L.date.slice(0, 7)}/${L.date}.json`;
      writeJSON(path.join(CONTENT, file), L);
      idx.lessons.push(entryOf(L, file)); ids.add(L.id);
      fs.unlinkSync(path.join(QUEUE, f));
      run.published.push(L.id);
    }
    // 週日複習
    if (!CHECK_ONLY && weekday(TODAY) === 0 && !ids.has(TODAY)) {
      const W = weeklyReview(TODAY, idx);
      if (W) {
        const errs = validate(W, { songIds: songs });
        if (errs.length) run.errors.push(`每週複習 ${TODAY}：${errs.join('；')}`);
        else { const file = `lessons/${TODAY.slice(0, 7)}/${TODAY}.json`; writeJSON(path.join(CONTENT, file), W); idx.lessons.push(entryOf(W, file)); ids.add(TODAY); run.published.push(`${TODAY}（每週複習，${W.quiz.length} 題）`); }
      } else run.errors.push(`每週複習 ${TODAY}：本週沒有已發布的教材可出題`);
    }
    if (!CHECK_ONLY) {
      idx.lessons.sort((a, b) => b.date.localeCompare(a.date));
      writeJSON(INDEX, idx);
      if (!ids.has(TODAY)) run.errors.push(`沒有 ${TODAY} 的教材可發布（佇列裡沒有這一天，或這一天的教材沒通過檢查）；網站會繼續顯示最新一篇。`);
      else if (!run.published.some((p) => p.startsWith(TODAY))) run.skipped.push(`${TODAY}（今天的教材先前已發布，這次不重複建立）`);
    }
  } catch (e) { run.errors.push(e.message); }

  const left = fs.existsSync(QUEUE) ? fs.readdirSync(QUEUE).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort() : [];
  run.ok = run.errors.length === 0;
  if (!CHECK_ONLY) {
    const next = {
      lastAttempt: run.at, lastTarget: TODAY, lastResult: run.ok ? 'ok' : 'error',
      lastSuccess: run.ok ? run.at : status.lastSuccess || null,
      lastSuccessTarget: run.ok ? TODAY : status.lastSuccessTarget || null,
      lastError: run.ok ? null : run.errors.join('\n'),
      warnings: run.warnings,
      queue: { count: left.length, until: left.length ? left[left.length - 1].slice(0, 10) : null },
      history: [{ at: run.at, target: TODAY, ok: run.ok, published: run.published, skipped: run.skipped, errors: run.errors, warnings: run.warnings }, ...(status.history || [])].slice(0, 20)
    };
    writeJSON(STATUS, next);
  }
  console.log(`發布目標：${TODAY}（臺灣時間）${CHECK_ONLY ? '［只檢查］' : ''}`);
  if (run.published.length) console.log('已發布：' + run.published.join('、'));
  if (run.skipped.length) console.log('略過：' + run.skipped.join('、'));
  if (run.errors.length) console.log('問題：\n- ' + run.errors.join('\n- '));
  if (run.warnings.length) console.log('提醒（之後的教材需要修正）：\n- ' + run.warnings.join('\n- '));
  console.log(`佇列剩下 ${left.length} 篇${left.length ? `（排到 ${left[left.length - 1].slice(0, 10)}）` : ''}`);
  process.exitCode = run.ok ? 0 : 1;
}
main();
