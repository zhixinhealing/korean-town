// 共用題庫引擎：選擇題、填空題（可接受多種答案）、句子重組。
// 程度測試、每日教材、錯題複習、每週測驗都使用這個引擎，未來的闖關遊戲也會沿用。
import { h, clear, svg, ICON } from './ui.js';
import { speak, ttsAvailable } from './speech.js';

// 比對用：去掉空白與標點，統一字形
export function normalize(s) {
  return String(s || '').normalize('NFC').replace(/[\s.,!?~·…。，！？、'"“”‘’()（）]/g, '').toLowerCase();
}

export function isCorrect(q, given) {
  if (q.type === 'choice') return given === q.answer;
  if (q.type === 'input') return (q.answers || []).some((a) => normalize(a) === normalize(given));
  if (q.type === 'order') return (q.answers || []).some((a) => normalize(a) === normalize(given));
  return false;
}

export function correctText(q) {
  if (q.type === 'choice') return q.options[q.answer];
  return (q.answers || [])[0] || '';
}

function shuffle(a) {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
  return x;
}

/**
 * 在 container 中逐題作答。
 * opts.onAnswer(q, correct, given)：每答一題呼叫（可用來記錄錯題）
 * opts.onFinish(results)：全部完成時呼叫，results = [{ q, correct, given, skipped }]
 * opts.label(q)：題目上方的小標（例如分類）
 */
export function runQuiz(container, questions, opts = {}) {
  const results = [];
  let i = 0;
  const rate = opts.ttsRate || 0.9;

  const next = () => {
    i++;
    if (i >= questions.length) { opts.onFinish && opts.onFinish(results); return; }
    render();
  };

  const render = () => {
    clear(container);
    const q = questions[i];
    const card = h('div', { class: 'quiz-card' });
    const head = h('div', { class: 'quiz-head' },
      h('span', { class: 'px quiz-count' }, `${i + 1} / ${questions.length}`),
      opts.label ? h('span', { class: 'chip' }, opts.label(q)) : null);
    const bar = h('div', { class: 'progress', 'aria-hidden': 'true' }, h('div', { style: `width:${Math.round((i / questions.length) * 100)}%` }));
    card.append(head, bar);
    if (q.passage) card.append(h('div', { class: 'passage', lang: 'ko' }, q.passage));
    if (q.segId && opts.playSegment) {
      card.append(h('div', { class: 'row gap' }, h('button', { class: 'btn btn-soft', type: 'button', onclick: () => opts.playSegment(q.segId) }, svg(ICON.speaker), ' 播放這一段')));
    } else if (q.tts) {
      if (ttsAvailable()) {
        card.append(h('div', { class: 'row gap' },
          h('button', { class: 'btn btn-soft', type: 'button', onclick: () => speak(q.tts, rate) }, svg(ICON.speaker), ' 播放'),
          h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => speak(q.tts, 0.65) }, '慢速')));
      } else {
        card.append(h('p', { class: 'note' }, '這個瀏覽器不支援韓語朗讀，聽力題可以按「略過」。'));
      }
    }
    card.append(h('p', { class: 'quiz-prompt', lang: q.promptLang || null }, q.prompt));
    const feedback = h('div', { class: 'feedback', 'aria-live': 'polite' });
    const actions = h('div', { class: 'quiz-actions' });

    const finish = (given, ok, skipped = false) => {
      results.push({ q, correct: ok, given, skipped });
      if (!skipped && opts.onAnswer) opts.onAnswer(q, ok, given);
      clear(feedback);
      if (skipped) feedback.append(h('p', { class: 'fb-skip' }, '已略過這一題。'));
      else {
        feedback.className = 'feedback ' + (ok ? 'ok' : 'bad');
        feedback.append(h('p', { class: 'fb-title' }, ok ? '答對了！' : '再想想看。'));
        if (!ok) feedback.append(h('p', null, '正確答案：', h('strong', { lang: 'ko' }, correctText(q))));
        if (q.explain) feedback.append(h('p', { class: 'fb-explain' }, q.explain));
      }
      clear(actions);
      actions.append(h('button', { class: 'btn btn-primary', type: 'button', onclick: next }, i + 1 >= questions.length ? '看結果' : '下一題'));
      actions.querySelector('button').focus();
    };

    if (q.type === 'choice') {
      const order = opts.shuffleOptions === false ? q.options.map((_, k) => k) : shuffle(q.options.map((_, k) => k));
      const list = h('div', { class: 'options' });
      for (const k of order) {
        const b = h('button', { class: 'option', type: 'button', lang: q.optionLang || null }, q.options[k]);
        b.addEventListener('click', () => {
          const ok = k === q.answer;
          list.querySelectorAll('button').forEach((x) => { x.disabled = true; });
          b.classList.add(ok ? 'right' : 'wrong');
          if (!ok) list.children[order.indexOf(q.answer)].classList.add('right');
          finish(k, ok);
        });
        list.append(b);
      }
      card.append(list);
    } else if (q.type === 'input') {
      const inp = h('input', { class: 'input', type: 'text', lang: 'ko', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': '輸入答案' });
      const go = h('button', { class: 'btn btn-primary', type: 'button' }, '確認');
      const submit = () => {
        if (!inp.value.trim()) { inp.focus(); return; }
        inp.disabled = true;
        finish(inp.value, isCorrect(q, inp.value));
      };
      go.addEventListener('click', submit);
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) submit(); });
      actions.append(go);
      card.append(inp);
      setTimeout(() => inp.focus(), 0);
    } else if (q.type === 'order') {
      const picked = [];
      const pool = shuffle(q.tokens.map((t, k) => ({ t, k })));
      const ans = h('div', { class: 'order-answer', lang: 'ko', 'aria-label': '已選的字詞' });
      const poolEl = h('div', { class: 'order-pool', lang: 'ko' });
      const draw = () => {
        clear(ans); clear(poolEl);
        if (!picked.length) ans.append(h('span', { class: 'muted small' }, '依序點選下方字詞'));
        picked.forEach((p, idx) => ans.append(h('button', { class: 'token on', type: 'button', onclick: () => { picked.splice(idx, 1); draw(); } }, p.t)));
        pool.filter((p) => !picked.includes(p)).forEach((p) => poolEl.append(h('button', { class: 'token', type: 'button', onclick: () => { picked.push(p); draw(); } }, p.t)));
      };
      draw();
      const go = h('button', { class: 'btn btn-primary', type: 'button' }, '確認');
      go.addEventListener('click', () => {
        if (picked.length !== q.tokens.length) return;
        const given = picked.map((p) => p.t).join(' ');
        ans.querySelectorAll('button').forEach((x) => { x.disabled = true; });
        finish(given, isCorrect(q, given));
      });
      actions.append(h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { picked.length = 0; draw(); } }, '重設'), go);
      card.append(ans, poolEl);
    }

    if (q.tts && opts.allowSkip !== false) {
      actions.prepend(h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => finish(null, false, true) }, '略過'));
    }
    if (q.hint) card.append(h('details', { class: 'hint' }, h('summary', null, '提示'), h('p', null, q.hint)));
    card.append(feedback, actions);
    container.append(card);
  };

  if (!questions.length) { opts.onFinish && opts.onFinish(results); return; }
  render();
}
