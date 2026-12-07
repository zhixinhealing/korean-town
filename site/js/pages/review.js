// 複習：單字卡（今日待複習／容易忘記／隨機／主題）與每週總測驗（選擇題）
import { h, svg, pageHeader, clear, emptyState, ICON } from '../core/ui.js';
import * as db from '../core/db.js';
import * as srs from '../core/srs.js';
import * as store from '../core/store.js';
import * as lib from '../core/library.js';
import { runQuiz } from '../core/quiz.js';
import { speak, ttsAvailable } from '../core/speech.js';
import { THEMES } from '../core/content.js';
import { today, weekStart, nowIso } from '../core/date.js';

const TITLES = { due: '今日待複習', forgot: '容易忘記的單字', random: '隨機複習', topic: '主題複習', weekly: '每週總測驗' };

function shuffle(a) { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; }

async function loadItem(r) {
  const it = await db.get(r.type === 'vocab' ? 'vocab' : 'grammar', r.refId);
  return it ? { r, it } : null;
}

export async function render({ app, query }) {
  const mode = TITLES[query.mode] ? query.mode : 'due';
  const settings = await store.getSettings();
  const box = h('div');
  app.append(pageHeader(TITLES[mode] + (mode === 'topic' && THEMES[query.theme] ? `：${THEMES[query.theme]}` : ''), '복습', '#/study'), box);
  await store.setLast(`#/review?mode=${mode}${query.theme ? '&theme=' + query.theme : ''}`, `自習室・${TITLES[mode]}`);

  if (mode === 'weekly') return weeklyTest(box, settings);

  // ---- 選出要複習的項目 ----
  let recs = await db.all('srs');
  if (mode === 'due') recs = await srs.dueList();
  else if (mode === 'forgot') recs = recs.filter((r) => r.lapses >= 2 || (r.wrong > 0 && r.wrong >= r.correct));
  else if (mode === 'random') recs = shuffle(recs).slice(0, 10);
  let cards = (await Promise.all(recs.map(loadItem))).filter(Boolean);
  if (mode === 'topic') cards = shuffle(cards.filter((c) => (c.it.themes || []).includes(query.theme) || (c.it.sources || []).some((s) => s.theme === query.theme))).slice(0, 15);
  if (mode === 'forgot') cards = cards.slice(0, 20);

  if (!cards.length) {
    box.append(emptyState(mode === 'due' ? '今天沒有待複習的項目，做得好！' : '目前沒有符合條件的項目。', h('a', { class: 'btn btn-primary', href: '#/bookstore' }, '去讀每日教材')));
    if (mode === 'due' && (await db.count('srs')) > 0) await store.grant('dailyReview', today());
    return;
  }

  let i = 0;
  const tally = { again: 0, hard: 0, good: 0 };
  const show = () => {
    clear(box);
    if (i >= cards.length) return finish();
    const { r, it } = cards[i];
    const isV = r.type === 'vocab';
    const front = isV ? it.lemma : it.form;
    const back = h('div', { class: 'flash-back' });
    back.hidden = true;
    back.append(
      h('p', { style: 'font-size:18px;margin:0 0 6px' }, isV ? it.senses.map((s) => s.meaning).join('；') : it.meaning),
      isV && it.pronunciation ? h('p', { class: 'muted', lang: 'ko', style: 'margin:0' }, it.pronunciation) : null,
      !isV && it.attach ? h('p', { class: 'muted small', style: 'margin:0' }, it.attach) : null,
      ...(it.examples || []).slice(0, 2).map((e) => h('p', { style: 'margin:8px 0 0' }, h('span', { lang: 'ko' }, e.ko), h('br'), h('span', { class: 'muted small' }, e.zh || ''))));
    const grades = h('div', { class: 'grade-row' });
    grades.hidden = true;
    for (const [k, label, cls] of [['again', '忘記了', 'btn-ghost'], ['hard', '有點模糊', 'btn-soft'], ['good', '記得', 'btn-primary']]) {
      grades.append(h('button', { class: `btn ${cls}`, type: 'button', onclick: async () => {
        await srs.grade(r.id, k);
        tally[k]++;
        i++; show();
      } }, label));
    }
    const reveal = h('button', { class: 'btn btn-soft btn-block', type: 'button', style: 'margin-top:16px' }, '顯示答案');
    reveal.addEventListener('click', () => { back.hidden = false; grades.hidden = false; reveal.remove(); grades.querySelector('.btn-primary').focus(); });
    box.append(h('p', { class: 'px muted', style: 'text-align:center' }, `${i + 1} / ${cards.length}`),
      h('div', { class: 'flash' },
        h('span', { class: 'chip' }, isV ? '單字' : '文法'),
        h('p', { class: 'flash-front', lang: 'ko' }, front),
        ttsAvailable() ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => speak(front, settings.ttsRate) }, svg(ICON.speaker), ' 朗讀') : null,
        back, reveal, grades));
  };

  const finish = async () => {
    let got = null;
    if (mode === 'due') got = await store.grant('dailyReview', today());
    else await store.touchActivity('review');
    box.append(h('div', { class: 'card', style: 'text-align:center' },
      h('h2', null, '複習完成！'),
      h('p', null, `記得 ${tally.good}・有點模糊 ${tally.hard}・忘記了 ${tally.again}`),
      got ? h('p', { class: 'muted' }, `獲得 ${got.coins} 金幣、${got.xp} XP`) : null,
      tally.again ? h('p', { class: 'muted small' }, '忘記的項目已排在明天再複習，也可以到「容易忘記的單字」加強。') : null,
      h('div', { class: 'row gap', style: 'justify-content:center;margin-top:10px' }, h('a', { class: 'btn btn-primary', href: '#/study' }, '回自習室'), h('a', { class: 'btn btn-ghost', href: '#/' }, '回小鎮'))));
  };
  show();
}

// ---- 每週總測驗：從單字庫出 10 題「選出正確意思」 ----
async function weeklyTest(box, settings) {
  const all = await db.all('vocab');
  if (all.length < 4) {
    box.append(emptyState('單字庫至少需要 4 個單字才能出題。先去讀幾篇每日教材吧！', h('a', { class: 'btn btn-primary', href: '#/bookstore' }, '去書店')));
    return;
  }
  const ws = weekStart();
  const thisWeek = all.filter((v) => (v.addedDate || '') >= ws);
  const pool = shuffle(thisWeek.length >= 10 ? thisWeek : [...thisWeek, ...shuffle(all.filter((v) => !thisWeek.includes(v)))]).slice(0, 10);
  const qs = pool.map((v) => {
    const wrong = shuffle(all.filter((x) => x.id !== v.id)).slice(0, 3).map((x) => x.senses[0].meaning);
    const options = [v.senses[0].meaning, ...wrong];
    return { id: v.id, type: 'choice', prompt: `「${v.lemma}」的意思是？`, options, answer: 0, refId: v.id, explain: v.examples && v.examples[0] ? `例句：${v.examples[0].ko}（${v.examples[0].zh || ''}）` : '' };
  });
  box.append(h('p', { class: 'note' }, `本週測驗共 ${qs.length} 題，優先使用本週新學的單字。`));
  const quizBox = h('div', { style: 'margin-top:12px' });
  box.append(quizBox);
  runQuiz(quizBox, qs, {
    ttsRate: settings.ttsRate,
    onAnswer: async (q, ok, given) => {
      const r = await db.get('srs', 'vocab:' + q.refId);
      if (r) await srs.grade(r.id, ok ? 'good' : 'again');
      if (!ok) await lib.addMistake({ source: 'weekly', sourceId: ws, sourceLabel: `每週總測驗 ${ws}`, category: '單字', q, given });
    },
    onFinish: async (res) => {
      const right = res.filter((r) => r.correct).length;
      await db.put('tests', { id: 'weekly-' + Date.now(), type: 'weekly', weekStart: ws, date: today(), at: nowIso(), score: `${right}/${res.length}`, right, total: res.length });
      const got = await store.grant('weeklyTest', ws);
      clear(box).append(h('div', { class: 'card', style: 'text-align:center' },
        h('h2', null, '每週總測驗完成'),
        h('p', { class: 'result-big' }, `${right} / ${res.length}`),
        got ? h('p', { class: 'muted' }, `獲得 ${got.coins} 金幣、${got.xp} XP`) : h('p', { class: 'muted small' }, '本週的測驗獎勵已領過，重測不會重複發放。'),
        h('a', { class: 'btn btn-primary', href: '#/study' }, '回自習室')));
    }
  });
}
