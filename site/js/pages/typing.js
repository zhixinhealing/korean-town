// 自習室・韓文打字練習：標準雙式鍵盤，練字母位置 → 組字 → 基礎單字。
// 觸控（螢幕鍵盤）與實體鍵盤都能用；電腦不需要安裝韓文輸入法（依按鍵位置對應）。
// 每完成一輪（10 題）可領一次當日獎勵（typingPractice，每天一次），其他學習紀錄不變。
import { h, pageHeader, ensureCss, toast, clear } from '../core/ui.js';
import { fetchJSON } from '../core/content.js';
import * as HG from '../core/hangul.js';
import { hangulKeyboard } from '../core/hangul-keyboard.js';
import * as store from '../core/store.js';
import { speak, ttsAvailable } from '../core/speech.js';
import { today } from '../core/date.js';

const ROUND = 10;
const MODES = [
  { id: 'jamo', name: '字母位置', ko: '자모', desc: '看到字母，找到它在鍵盤上的位置' },
  { id: 'syllable', name: '組字', ko: '글자', desc: '初聲＋中聲＋終聲，組成一個字' },
  { id: 'word', name: '單字', ko: '단어', desc: '打出基礎單字' }
];
const JAMO_ALL = HG.KEYS.flatMap((k) => (k.shift ? [k.base, k.shift] : [k.base]));

const shuffle = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

export async function render({ app, query }) {
  ensureCss('css/keyboard.css');
  await store.setLast('#/typing', '自習室・韓文打字練習');
  let data;
  try { data = await fetchJSON('typing/practice.json'); } catch { data = { syllables: ['가', '나', '한'], words: [{ ko: '한국어', zh: '韓語' }] }; }

  let mode = MODES.some((m) => m.id === (query && query.mode)) ? query.mode : 'jamo';
  let items = [], idx = 0, keys = [], tries = 0, helped = false, results = [], wrongKeys = 0, totalKeys = 0, solved = false;
  let guide = mode !== 'word'; // 鍵位提示：亮起下一個要按的鍵
  let itemHint = false;        // 只在這一題亮提示（按「確認」但還沒打對時）
  let nextTimer = null;        // 答對後進下一題的計時；換模式或離開頁面要取消，避免跳題

  const modeBar = h('div', { class: 'seg tp-modes', role: 'group', 'aria-label': '練習項目' });
  const progress = h('span', { class: 'px muted tp-progress' });
  const targetEl = h('div', { class: 'tp-target', lang: 'ko', 'aria-live': 'polite' });
  const meaningEl = h('div', { class: 'tp-meaning muted' });
  const explainEl = h('div', { class: 'tp-explain small' });
  const typedEl = h('div', { class: 'tp-typed', lang: 'ko', tabindex: '0', role: 'textbox', 'aria-readonly': 'true', 'aria-label': '你打的字' });
  const msgEl = h('div', { class: 'tp-msg small', role: 'status' });
  const guideInp = h('input', { type: 'checkbox' });
  const speakBtn = ttsAvailable() ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'aria-label': '朗讀題目', onclick: () => { const it = items[idx]; if (it) speak(it.ko); } }, '🔊 朗讀') : null;
  const skipBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => next(false) }, '跳過');
  const clearBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { keys = []; draw(); } }, '清除');
  const practice = h('section', { class: 'card tp-card', 'aria-label': '打字練習' });
  const summary = h('section', { class: 'card tp-summary', hidden: true });

  const kb = hangulKeyboard({
    onKey: (j) => { if (solved || !items[idx]) return; keys.push(j); totalKeys++; afterInput(); },
    onBackspace: () => { if (solved) return; keys.pop(); draw(); },
    onSpace: () => { if (solved || !items[idx]) return; keys.push(' '); totalKeys++; afterInput(); },
    onEnter: () => check()
  });

  const target = () => items[idx] ? items[idx].ko : '';
  const targetKeys = () => HG.toKeys(target());

  function newRound() {
    clearTimeout(nextTimer);
    const pool = mode === 'jamo' ? JAMO_ALL.map((j) => ({ ko: j }))
      : mode === 'syllable' ? data.syllables.map((s) => ({ ko: s }))
        : data.words.map((w) => ({ ko: w.ko, zh: w.zh }));
    items = shuffle(pool).slice(0, ROUND);
    idx = 0; results = []; wrongKeys = 0; totalKeys = 0;
    summary.hidden = true; practice.hidden = false;
    startItem();
  }
  function startItem() { keys = []; tries = 0; helped = guide; itemHint = false; solved = false; msgEl.textContent = ''; msgEl.className = 'tp-msg small'; draw(); }

  // 輸入後：完全正確就過關；打錯字母時提醒退格
  function afterInput() {
    const tk = targetKeys();
    const m = HG.firstMismatch(keys, tk);
    if (m < keys.length) {
      wrongKeys++;
      setMsg('這個字母不對，按 ⌫ 退格再試一次', 'bad');
    } else if (keys.length === tk.length) {
      solved = true;
      setMsg('答對了！', 'ok');
      draw();
      nextTimer = setTimeout(() => next(true), 650);
      return;
    } else setMsg('', '');
    draw();
  }

  function check() {
    if (!items[idx] || solved) return;
    const tk = targetKeys();
    if (HG.firstMismatch(keys, tk) === tk.length && keys.length === tk.length) return afterInput();
    tries++;
    helped = true;
    if (tries === 1) { itemHint = true; setMsg('還沒完成：紅色是打錯的字，鍵盤上亮起的是下一個要按的鍵', 'bad'); }
    else setMsg(`按鍵順序：${tk.map((k) => (k === ' ' ? '空白' : (HG.KEY_OF[k] && HG.KEY_OF[k].shift ? `Shift+${HG.KEY_OF[k].key.base}` : k))).join('  ')}`, 'bad');
    draw();
  }

  function next(done) {
    results.push({ ko: target(), done, clean: done && !helped });
    idx++;
    if (idx >= items.length) return finish();
    startItem();
  }

  async function finish() {
    practice.hidden = true; summary.hidden = false;
    kb.setHint(null);
    const done = results.filter((r) => r.done).length, clean = results.filter((r) => r.clean).length;
    const acc = totalKeys ? Math.round(((totalKeys - wrongKeys) / totalKeys) * 100) : 0;
    let g = null;
    if (done >= Math.ceil(ROUND / 2)) g = await store.grant('typingPractice', today());
    if (!g && done) await store.touchActivity('typingPractice'); // 全部跳過不算學習紀錄
    clear(summary).append(h('h2', null, '這一輪完成了！'),
      h('div', { class: 'tp-stats' },
        h('div', null, h('span', { class: 'px big' }, `${done}/${results.length}`), h('span', { class: 'small muted' }, '完成')),
        h('div', null, h('span', { class: 'px big' }, String(clean)), h('span', { class: 'small muted' }, '沒看提示')),
        h('div', null, h('span', { class: 'px big' }, `${acc}%`), h('span', { class: 'small muted' }, '按鍵正確率'))),
      h('p', { class: 'small' }, g ? `今日打字練習獎勵：+${g.coins} 金幣、+${g.xp} XP` : done >= Math.ceil(ROUND / 2) ? '今天已經領過打字練習獎勵，繼續練習一樣會進步。' : `完成 ${Math.ceil(ROUND / 2)} 題以上可以領今日獎勵。`),
      h('div', { class: 'row gap' }, h('button', { type: 'button', class: 'btn btn-primary', onclick: newRound }, '再練一輪'), h('a', { class: 'btn btn-ghost', href: '#/study' }, '回自習室')));
    if (g) toast(`打字練習完成（+${g.coins} 金幣）`);
  }

  function setMsg(t, cls) { msgEl.textContent = t; msgEl.className = 'tp-msg small' + (cls ? ' ' + cls : ''); }

  function draw() {
    const it = items[idx];
    progress.textContent = it ? `${idx + 1} / ${items.length}` : '';
    targetEl.textContent = it ? it.ko : '';
    meaningEl.textContent = it && it.zh ? it.zh : mode === 'jamo' ? (it && HG.KEY_OF[it.ko] && HG.KEY_OF[it.ko].shift ? '雙子音／複合字母：按 Shift（或長按）' : '找到這個字母') : '';
    meaningEl.hidden = !meaningEl.textContent;
    explainEl.textContent = it && mode !== 'jamo' ? [...it.ko].filter((c) => c !== ' ').map((c) => `${c}＝${HG.explain(c)}`).join('　') : '';
    explainEl.hidden = !explainEl.textContent;
    // 你打的字：正確的照常顯示、錯的標紅、組字中的字加底線
    const { text, composing } = HG.compose(keys);
    const t = target();
    const tk = targetKeys();
    const okPrefix = HG.firstMismatch(keys, tk) === keys.length;
    clear(typedEl);
    if (!text) typedEl.append(h('span', { class: 'tp-ph' }, '用下面的鍵盤或實體鍵盤輸入'));
    [...text].forEach((c, i) => {
      const pending = i === composing && okPrefix;
      const cls = c === t[i] && !(i === composing && !okPrefix) ? 'ok' : pending ? 'pending' : 'bad';
      typedEl.append(h('span', { class: `tp-ch ${cls}` + (i === composing ? ' composing' : '') }, c === ' ' ? '\u00A0' : c));
    });
    typedEl.append(h('span', { class: 'tp-caret', 'aria-hidden': 'true' }));
    // 鍵位提示：下一個要按的鍵（打錯時提示退格）
    if ((guide || itemHint) && !solved && it) {
      const m = HG.firstMismatch(keys, tk);
      kb.setHint(m < keys.length ? null : tk[keys.length] === ' ' ? null : tk[keys.length]);
    } else kb.setHint(null);
    skipBtn.disabled = solved;
  }

  // 練習項目切換
  const drawModes = () => modeBar.replaceChildren(...MODES.map((m) => h('button', { type: 'button', class: 'seg-btn' + (mode === m.id ? ' on' : ''), 'aria-pressed': String(mode === m.id), title: m.desc, onclick: () => {
    if (mode === m.id) return;
    mode = m.id; guide = mode !== 'word'; guideInp.checked = guide; drawModes(); newRound();
  } }, m.name)));
  drawModes();
  guideInp.checked = guide;
  guideInp.addEventListener('change', () => { guide = guideInp.checked; if (guide) helped = true; draw(); });

  practice.append(
    h('div', { class: 'row gap tp-head' }, progress, h('span', { class: 'grow' }), h('label', { class: 'tp-guide small' }, guideInp, ' 鍵位提示')),
    h('div', { class: 'tp-q' }, targetEl, meaningEl, explainEl),
    typedEl, msgEl,
    h('div', { class: 'row gap tp-actions' }, speakBtn, clearBtn, skipBtn),
    kb.el);

  app.append(pageHeader('韓文打字練習', '한글 타자 연습', '#/study'),
    modeBar, practice, summary,
    h('p', { class: 'small muted tp-intro' }, '標準雙式鍵盤（和韓國實體鍵盤、手機韓文鍵盤相同）。雙子音與 ㅒ、ㅖ 按 ⇧ 或長按該鍵；⌫ 一次刪一個字母。電腦可以直接用實體鍵盤，不需要安裝韓文輸入法。'));
  newRound();
  // 手機：進頁面就把練習卡捲到頂部狀態列下方，題目到「確認」鍵同時看得到、不被底部選單蓋住
  if (window.matchMedia('(max-width: 599px)').matches) {
    const toCard = () => setTimeout(() => { if (practice.isConnected) practice.scrollIntoView({ block: 'start' }); }, 60);
    const css = document.querySelector('link[href*="css/keyboard.css"]');
    if (css && !css.sheet) css.addEventListener('load', toCard, { once: true }); else toCard(); // 樣式載入後位置才正確
  }
  return () => { clearTimeout(nextTimer); kb.destroy(); };
}
