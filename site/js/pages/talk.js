// 咖啡廳・日常情境會話：情境清單與對話練習（選擇題、句子重組、自由回答），敬語／半語／正式切換，答錯說明原因。
import { h, svg, pageHeader, clear, toast, pickFile, readFileText, ICON } from '../core/ui.js';
import { fetchJSON } from '../core/content.js';
import { speak, ttsAvailable } from '../core/speech.js';
import { normalize, isCorrect } from '../core/quiz.js';
import { shuffle } from '../core/games.js';
import * as art from '../core/art.js';
import * as db from '../core/db.js';
import * as store from '../core/store.js';
import * as lib from '../core/library.js';
import { nowIso } from '../core/date.js';

const REG = { formal: '正式（합니다體）', polite: '敬語（해요體）', casual: '半語（반말）' };

async function scenarios() {
  const site = await fetchJSON('talk/scenarios.json');
  const list = site.scenarios.map((s) => ({ ...s, origin: 'site' }));
  for (const p of await db.all('userPacks')) if (p.kind === 'talk-pack') list.push(...p.data.scenarios.map((s) => ({ ...s, origin: 'user' })));
  return list;
}

export function validateTalkPack(p) {
  const errors = [];
  if (!p || p.kind !== 'talk-pack') errors.push('kind 必須是 "talk-pack"');
  if (!p || !Array.isArray(p.scenarios) || !p.scenarios.length) errors.push('scenarios 必須是陣列且至少一個情境');
  else p.scenarios.forEach((s, i) => {
    if (!s.id || !s.title || !Array.isArray(s.lines)) errors.push(`scenarios[${i}] 缺少 id、title 或 lines`);
    else s.lines.forEach((l, j) => {
      if (!['npc', 'choice', 'order', 'free'].includes(l.type)) errors.push(`scenarios[${i}].lines[${j}] 的 type 須為 npc、choice、order 或 free`);
      if (l.type === 'choice' && !(l.options || []).some((o) => o.correct)) errors.push(`scenarios[${i}].lines[${j}] 至少要有一個 correct: true 的選項`);
    });
  });
  return { ok: !errors.length, errors };
}

export async function render({ app, params }) {
  const list = await scenarios();
  if (!params.id) return renderList(app, list);
  const sc = list.find((s) => s.id === params.id);
  if (!sc) { app.append(pageHeader('找不到情境', null, '#/talk')); return; }
  return renderScenario(app, sc);
}

async function renderList(app, list) {
  await store.setLast('#/talk', '咖啡廳・情境會話');
  const prog = new Map((await db.all('talkProgress')).map((p) => [p.scenarioId, p]));
  const importBtn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '匯入情境包');
  importBtn.addEventListener('click', async () => {
    const f = await pickFile(); if (!f) return;
    let p; try { p = JSON.parse(await readFileText(f)); } catch (e) { toast('JSON 格式錯誤：' + e.message, 5000); return; }
    const v = validateTalkPack(p);
    if (!v.ok) { toast('無法匯入：' + v.errors[0], 6000); return; }
    await db.put('userPacks', { id: 'talk-' + (p.id || Date.now()), kind: 'talk-pack', data: p });
    toast(`已匯入 ${p.scenarios.length} 個情境`); location.reload();
  });
  app.append(pageHeader('咖啡廳・情境會話', '카페'), art.interiorBanner('cafe'),
    h('p', { class: 'note' }, '選一個情境，和店員、朋友或同事對話。每一題答錯都會說明原因；對話中可以切換敬語、半語與正式說法。基礎版本使用預設對話，未來可串接 AI 自由會話與語音辨識（尚未啟用）。'),
    h('div', { class: 'list', style: 'margin-top:14px' }, ...list.map((s) => {
      const p = prog.get(s.id);
      return h('a', { class: 'list-item', href: `#/talk/${encodeURIComponent(s.id)}` },
        h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, s.title, ' ', h('span', { class: 'muted small', lang: 'ko' }, s.ko)), h('span', { class: 'li-sub' }, `${s.place}・對象：${s.npc}`)),
        p ? h('span', { class: 'badge badge-ok' }, `最佳 ${Math.round(p.bestAcc * 100)}%`) : null, s.origin === 'user' ? h('span', { class: 'chip' }, '匯入') : null);
    })),
    h('div', { class: 'row gap', style: 'margin-top:12px' }, importBtn, h('a', { class: 'btn btn-ghost btn-sm', href: '#/prompts?type=talk' }, '用 AI 產生新情境')));
}

async function renderScenario(app, sc) {
  const settings = await store.getSettings();
  await store.setLast(`#/talk/${encodeURIComponent(sc.id)}`, `咖啡廳・${sc.title}`);
  let reg = sc.register || 'polite';
  const T = (o) => (typeof o === 'string' ? o : o[reg] || o.polite);
  const fallback = (o) => typeof o !== 'string' && !o[reg];
  const say = (t) => ttsAvailable() ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': '朗讀', onclick: () => speak(t, settings.ttsRate) }, svg(ICON.speaker)) : null;

  const chat = h('div', { class: 'chat', 'aria-live': 'polite' });
  const panel = h('div', { class: 'talk-panel' });
  const regBtns = h('div', { class: 'tabs', role: 'group', 'aria-label': '語體' });
  let i = 0, right = 0, total = 0, answered = false;
  const log = [];

  const bubble = (who, ko, zh, note) => h('div', { class: 'bubble-row ' + who },
    who === 'npc' ? h('span', { class: 'speaker' }, sc.npc.split('（')[0]) : null,
    h('div', { class: 'chat-bubble' }, h('p', { lang: 'ko' }, ko, ' ', say(ko)), zh ? h('p', { class: 'muted small' }, zh) : null, note ? h('p', { class: 'muted small' }, note) : null));

  const redrawChat = () => {
    clear(chat);
    for (const e of log) chat.append(e.npc ? bubble('npc', T(e.ko), e.zh, fallback(e.ko) && reg !== 'polite' ? '（這句沒有此語體版本，顯示해요體）' : null) : bubble('me', e.text, e.zh));
  };
  const drawReg = () => regBtns.replaceChildren(...Object.entries(REG).map(([k, label]) => {
    const b = h('button', { type: 'button', class: k === reg ? 'on' : '', 'aria-pressed': String(k === reg) }, label);
    b.addEventListener('click', () => { reg = k; drawReg(); redrawChat(); if (!answered) step(true); });
    return b;
  }));

  const mistake = (q, given) => lib.addMistake({ source: 'talk', sourceId: sc.id, sourceLabel: `會話・${sc.title}`, category: '情境會話', q, given });

  const advance = () => { i++; step(); };
  const step = (redraw = false) => {
    clear(panel);
    answered = false;
    while (i < sc.lines.length && sc.lines[i].type === 'npc') {
      if (!redraw) log.push({ npc: true, ko: sc.lines[i].ko, zh: sc.lines[i].zh });
      i++;
    }
    redrawChat();
    if (i >= sc.lines.length) return finish();
    const l = sc.lines[i];
    const fb = h('div', { class: 'feedback', 'aria-live': 'polite' });
    const nextBtn = h('button', { class: 'btn btn-primary', type: 'button', hidden: true, onclick: advance }, '繼續');
    panel.append(h('p', { class: 'quiz-prompt' }, l.prompt));
    if (l.type === 'choice') {
      const opts = shuffle(l.options);
      const box = h('div', { class: 'options' });
      for (const o of opts) {
        const b = h('button', { class: 'option', type: 'button', lang: 'ko' }, T(o.ko));
        b.addEventListener('click', async () => {
          box.querySelectorAll('button').forEach((x) => { x.disabled = true; });
          answered = true;
          total++;
          const good = opts.find((x) => x.correct);
          if (o.correct) { right++; b.classList.add('right'); fb.className = 'feedback ok'; fb.replaceChildren(h('p', { class: 'fb-title' }, '很自然！'), good.zh ? h('p', null, good.zh) : '');
          } else {
            b.classList.add('wrong'); box.children[opts.indexOf(good)].classList.add('right');
            fb.className = 'feedback bad';
            fb.replaceChildren(h('p', { class: 'fb-title' }, '這樣說不太對。'), h('p', null, '原因：', o.why || '意思或文法不合適。'), h('p', null, '比較自然的說法：', h('strong', { lang: 'ko' }, T(good.ko))), good.zh ? h('p', { class: 'muted small' }, good.zh) : '');
            await mistake({ id: `${sc.id}-${i}`, type: 'choice', prompt: l.prompt, options: [T(good.ko), ...l.options.filter((x) => !x.correct).map((x) => T(x.ko))], answer: 0, optionLang: 'ko', explain: o.why || '' }, T(o.ko));
          }
          log.push({ text: T(good.ko), zh: good.zh });
          nextBtn.hidden = false; nextBtn.focus();
        });
        box.append(b);
      }
      panel.append(box);
    } else if (l.type === 'order') {
      const picked = [];
      const pool = shuffle(l.tokens.map((t, k) => ({ t, k })));
      const ans = h('div', { class: 'order-answer', lang: 'ko' });
      const poolEl = h('div', { class: 'order-pool', lang: 'ko' });
      const draw = () => {
        ans.replaceChildren(...(picked.length ? picked.map((p, k) => h('button', { class: 'token on', type: 'button', onclick: () => { picked.splice(k, 1); draw(); } }, p.t)) : [h('span', { class: 'muted small' }, '依序點選字詞')]));
        poolEl.replaceChildren(...pool.filter((p) => !picked.includes(p)).map((p) => h('button', { class: 'token', type: 'button', onclick: () => { picked.push(p); draw(); } }, p.t)));
      };
      draw();
      const check = h('button', { class: 'btn btn-primary', type: 'button' }, '確認');
      check.addEventListener('click', async () => {
        if (picked.length !== l.tokens.length) return;
        answered = true;
        const given = picked.map((p) => p.t).join(' ');
        const ok = isCorrect({ type: 'order', answers: l.answers }, given);
        total++; if (ok) right++;
        fb.className = 'feedback ' + (ok ? 'ok' : 'bad');
        fb.replaceChildren(h('p', { class: 'fb-title' }, ok ? '排對了！' : '順序不太對。'), ok ? '' : h('p', null, '正確句子：', h('strong', { lang: 'ko' }, l.answers[0])));
        if (!ok) await mistake({ id: `${sc.id}-${i}`, type: 'order', prompt: l.prompt, tokens: l.tokens, answers: l.answers }, given);
        log.push({ text: l.answers[0] });
        check.remove(); nextBtn.hidden = false; nextBtn.focus();
      });
      panel.append(ans, poolEl, h('div', { class: 'quiz-actions' }, check));
    } else if (l.type === 'free') {
      const inp = h('textarea', { class: 'textarea', lang: 'ko', 'aria-label': '你的回答', style: 'min-height:70px', placeholder: '用韓文回答…' });
      const check = h('button', { class: 'btn btn-primary', type: 'button' }, '送出');
      check.addEventListener('click', () => {
        const v = inp.value.trim(); if (!v) { inp.focus(); return; }
        const n = normalize(v);
        const ok = (l.accept || []).some((a) => normalize(a) === n) || (l.keywordsAny || []).some((k) => v.includes(k)) ||
          ((l.keywordsAll || []).length && l.keywordsAll.every((k) => v.includes(k))) || (l.pattern && new RegExp(l.pattern).test(v));
        answered = true;
        log.push({ text: v });
        check.remove(); inp.disabled = true;
        const models = h('div', null, h('p', null, '參考說法：'), h('ul', null, ...l.models.map((m) => h('li', { lang: 'ko' }, m, ' ', say(m)))));
        if (ok) { right++; total++; fb.className = 'feedback ok'; fb.replaceChildren(h('p', { class: 'fb-title' }, '回答得很好！'), models); nextBtn.hidden = false; }
        else {
          fb.className = 'feedback bad';
          const self = (good) => { total++; if (good) right++; fb.querySelector('.self-check')?.remove(); nextBtn.hidden = false; nextBtn.focus(); };
          fb.replaceChildren(h('p', { class: 'fb-title' }, '自由回答有很多種說法，請和參考說法比較：'), models,
            h('div', { class: 'row gap self-check' },
              h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: () => self(true) }, '我的說法也正確'),
              h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => self(false) }, '我需要再練習')));
        }
        redrawChat();
      });
      panel.append(inp, h('div', { class: 'quiz-actions' }, check));
      setTimeout(() => inp.focus(), 0);
    }
    panel.append(fb, h('div', { class: 'quiz-actions' }, nextBtn));
  };

  const finish = async () => {
    const acc = total ? right / total : 0;
    const p = (await db.get('talkProgress', sc.id)) || { scenarioId: sc.id, plays: 0, bestAcc: 0 };
    p.plays++; p.bestAcc = Math.max(p.bestAcc, acc); p.lastPlayed = nowIso(); p.lastRegister = reg;
    await db.put('talkProgress', p);
    const got = acc >= 0.6 ? await store.grant('talkClear', sc.id) : null;
    await store.touchActivity('talk');
    panel.append(h('div', { class: 'card', style: 'text-align:center' }, art.foxEl(acc >= 0.6 ? 'happy' : 'cheer', 56),
      h('h2', null, '對話完成！'), h('p', { class: 'result-big' }, `${right} / ${total}`),
      got ? h('p', { class: 'muted small' }, `獲得 ${got.coins} 金幣、${got.xp} XP`) : null,
      h('p', { class: 'muted small' }, '可以切換語體再練習一次，比較不同說法。'),
      h('div', { class: 'row gap', style: 'justify-content:center' }, h('button', { class: 'btn btn-soft', type: 'button', onclick: () => { i = 0; right = 0; total = 0; log.length = 0; step(); } }, '再練習一次'), h('a', { class: 'btn btn-ghost', href: '#/talk' }, '情境清單'))));
  };

  drawReg();
  app.append(pageHeader(sc.title, `${sc.ko}・${sc.place}`, '#/talk'),
    h('p', { class: 'muted small' }, `對話對象：${sc.npc}。切換語體可以看到同一句話的不同說法。`), regBtns, chat, panel);
  step();
}
