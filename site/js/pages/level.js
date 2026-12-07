// 冒險關卡：依序進行配對、翻牌、拼字、情境題，計分、星數、限時、獎勵與錯題。
import { h, pageHeader, clear, toast } from '../core/ui.js';
import * as A from '../core/adventure.js';
import { runQuiz } from '../core/quiz.js';
import { runMatch, runMemory, runSpell, stars, starText } from '../core/games.js';
import * as art from '../core/art.js';
import * as db from '../core/db.js';
import * as store from '../core/store.js';
import * as lib from '../core/library.js';
import { today, nowIso } from '../core/date.js';

export async function render({ app, params }) {
  const found = await A.findLevel(params.id);
  if (!found || !found.level) {
    app.append(pageHeader('冒險中心', null, '#/adventure'), h('div', { class: 'card' }, h('p', null, params.id === 'my-practice' ? '單字庫至少要有 4 個單字才能開始練功。' : '找不到這個關卡。'), h('a', { class: 'btn btn-primary', href: '#/adventure' }, '回冒險地圖')));
    return;
  }
  const { chapter, level, next } = found;
  const settings = await store.getSettings();
  const prev = (await db.get('gameProgress', level.id)) || null;
  await store.setLast(`#/level/${encodeURIComponent(level.id)}`, `冒險中心・${level.title}`);
  const box = h('div');
  const timerEl = h('span', { class: 'px timer', 'aria-live': 'off' });
  app.append(pageHeader(level.title, level.ko || chapter.title, '#/adventure'), box);
  let timer = null;

  const intro = () => {
    clear(box);
    let diff = 2, timed = !!level.boss;
    const diffBtns = h('div', { class: 'tabs', role: 'group', 'aria-label': '難度' }, ...A.DIFF.map((d) => {
      const b = h('button', { type: 'button', class: d.id === diff ? 'on' : '', 'aria-pressed': String(d.id === diff) }, d.name);
      b.addEventListener('click', () => { diff = d.id; diffBtns.querySelectorAll('button').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); }); });
      return b;
    }));
    const timedBox = h('input', { type: 'checkbox', checked: timed });
    timedBox.addEventListener('change', () => { timed = timedBox.checked; });
    box.append(h('div', { class: 'card stack' },
      h('div', { class: 'row gap' }, art.foxEl(level.boss ? 'cheer' : 'happy', 48), h('p', { class: 'grow', style: 'margin:0' }, level.intro || '')),
      h('p', { class: 'small muted' }, `關卡內容：${level.stages.map((s) => s.title || s.game).join('、')}`),
      h('h3', null, '難度'), diffBtns,
      h('label', { class: 'row gap', style: 'min-height:44px' }, timedBox, '限時挑戰（可關閉）'),
      prev ? h('p', { class: 'small' }, `歷史最佳：${starText(prev.bestStars || 0)}　正確率 ${Math.round((prev.bestAcc || 0) * 100)}%　已挑戰 ${prev.plays} 次`) : null,
      h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: () => start(diff, timed) }, '開始挑戰')));
  };

  const start = async (diff, timed) => {
    const stages = level.stages.map((s) => s.game === 'quiz' ? { ...s, questions: (() => { const f = s.questions.filter((q) => !q.level || q.level <= diff); return f.length ? f : s.questions; })() } : s);
    if (!level.dynamic) { const r = await A.reviewStage(); if (r) stages.push(r); }
    const totalItems = stages.reduce((a, s) => a + (s.questions || s.pairs || s.items || []).length, 0);
    let correct = 0, total = 0, si = 0, ended = false;
    const wrongLog = [];
    const source = { source: 'adventure', sourceId: level.id, sourceLabel: `冒險・${level.title}` };

    if (timed) {
      let left = totalItems * (diff === 3 ? 10 : 14);
      const tick = () => { timerEl.textContent = `⏱ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; if (left <= 0) { finish(true); } left--; };
      tick(); timer = setInterval(tick, 1000);
    }
    const stageHead = h('div', { class: 'row gap stage-head' }, h('span', { class: 'chip' }), h('span', { class: 'grow' }), timed ? timerEl : null);
    const stageBox = h('div');
    clear(box).append(stageHead, stageBox);

    const nextStage = () => {
      if (ended) return;
      if (si >= stages.length) { finish(false); return; }
      const s = stages[si];
      stageHead.firstChild.textContent = `${si + 1} / ${stages.length}　${s.title || ''}`;
      const done = (r) => { total += r.total; correct += r.correct; si++; nextStage(); };
      if (s.game === 'match') runMatch(stageBox, s.pairs, { title: s.title, onWrong: (p) => { wrongLog.push(p); lib.addMistake({ ...source, category: '單字配對', q: { id: 'm-' + p.ko, type: 'choice', prompt: `「${p.ko}」的意思是？`, options: [p.zh, ...s.pairs.filter((x) => x.ko !== p.ko).map((x) => x.zh).slice(0, 3)], answer: 0 } }); }, onFinish: done });
      else if (s.game === 'memory') runMemory(stageBox, s.pairs, { title: s.title, onFinish: done });
      else if (s.game === 'spell') runSpell(stageBox, s.items, { title: s.title, onWrong: (it) => lib.addMistake({ ...source, category: '韓文拼字', q: { id: 'sp-' + it.word, type: 'input', prompt: `寫出「${it.zh}」的韓文`, answers: [it.word] } }), onFinish: done });
      else runQuiz(stageBox, s.questions, {
        ttsRate: settings.ttsRate, label: () => s.title,
        onAnswer: async (q, ok, given) => { if (!ok) await lib.addMistake({ ...source, category: s.review ? '複習' : '情境挑戰', q, given }); },
        onFinish: (res) => done({ total: res.filter((r) => !r.skipped).length, correct: res.filter((r) => r.correct).length })
      });
    };

    const finish = async (timeout) => {
      if (ended) return; ended = true;
      clearInterval(timer); timer = null;
      if (timeout) total += Math.max(totalItems - total, 0);
      const acc = total ? correct / total : 0;
      const st = stars(acc);
      const p = (await db.get('gameProgress', level.id)) || { levelId: level.id, plays: 0, clears: 0, bestAcc: 0, bestStars: 0, history: [] };
      p.plays++; if (st) p.clears++;
      const newBest = acc > p.bestAcc;
      p.bestAcc = Math.max(p.bestAcc, acc); p.bestStars = Math.max(p.bestStars, st); p.lastPlayed = nowIso();
      p.history = [...(p.history || []), { at: nowIso(), acc, stars: st, diff, timed }].slice(-20);
      await db.put('gameProgress', p);
      let got = null;
      if (st) got = (!level.dynamic && await store.grant('adventureClear', level.id)) || await store.grant('adventureReplay', `${level.id}:${today()}`);
      else await store.touchActivity('adventure');
      clear(box).append(h('div', { class: 'card', style: 'text-align:center' },
        art.foxEl(st >= 2 ? 'happy' : st ? 'cheer' : 'surprised', 64),
        h('h2', null, timeout ? '時間到！' : st ? '過關！' : '再挑戰一次吧'),
        h('p', { class: 'stars-big', 'aria-label': `${st} 顆星` }, starText(st)),
        h('p', { class: 'result-big' }, `${Math.round(acc * 100)}%`),
        h('p', null, `答對 ${correct} / ${total}`, newBest && prev ? '・新紀錄！' : ''),
        got ? h('p', { class: 'muted small' }, `獲得 ${got.coins} 金幣、${got.xp} XP`) : st ? h('p', { class: 'muted small' }, '今天已領過這一關的重玩獎勵。') : h('p', { class: 'muted small' }, '答對 60% 以上就能過關。答錯的題目已加入錯題本。'),
        h('div', { class: 'row gap', style: 'justify-content:center;margin-top:10px' },
          h('button', { class: 'btn btn-soft', type: 'button', onclick: intro }, '再玩一次'),
          next ? h('a', { class: 'btn btn-primary', href: `#/level/${encodeURIComponent(next.id)}` }, '下一關') : null,
          h('a', { class: 'btn btn-ghost', href: '#/adventure' }, '冒險地圖'))));
      if (timeout) toast('時間到！未作答的題目算答錯。');
    };
    nextStage();
  };

  intro();
  return () => { clearInterval(timer); };
}
