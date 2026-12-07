// 共用小遊戲引擎：單字配對、記憶翻牌、韓文拼字。冒險中心、唱片行、電影院都使用。
// 每個引擎在 container 內執行，完成時呼叫 onFinish({ total, correct, wrong, details })。
import { h, clear } from './ui.js';

export function shuffle(a) {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
  return x;
}

// ---- 單字配對：左邊韓文、右邊中文，依序點兩邊配對 ----
// pairs: [{ ko, zh }]；opts.onWrong(pair)
export function runMatch(container, pairs, opts = {}) {
  clear(container);
  const left = shuffle(pairs.map((p, i) => ({ ...p, i })));
  const right = shuffle(pairs.map((p, i) => ({ ...p, i })));
  let sel = null, done = 0, wrong = 0;
  const status = h('p', { class: 'muted small', 'aria-live': 'polite' }, '先點一個韓文，再點對應的中文。');
  const colL = h('div', { class: 'match-col', lang: 'ko' });
  const colR = h('div', { class: 'match-col' });
  const btns = new Map();
  const pick = (side, item, b) => {
    if (b.disabled) return;
    if (!sel || sel.side === side) {
      if (sel) sel.b.classList.remove('sel');
      sel = { side, item, b }; b.classList.add('sel'); return;
    }
    const a = sel; sel = null; a.b.classList.remove('sel');
    if (a.item.i === item.i) {
      a.b.disabled = true; b.disabled = true; a.b.classList.add('right'); b.classList.add('right');
      done++;
      status.textContent = `配對成功 ${done} / ${pairs.length}`;
      if (done === pairs.length) setTimeout(() => opts.onFinish && opts.onFinish({ total: pairs.length, correct: Math.max(pairs.length - wrong, 0), wrong }), 400);
    } else {
      wrong++;
      a.b.classList.add('wrong'); b.classList.add('wrong');
      status.textContent = '不是這一組，再試試看。';
      if (opts.onWrong) opts.onWrong(pairs[a.side === 'L' ? a.item.i : item.i]);
      setTimeout(() => { a.b.classList.remove('wrong'); b.classList.remove('wrong'); }, 500);
    }
  };
  for (const it of left) { const b = h('button', { class: 'option match-btn', type: 'button' }, it.ko); b.addEventListener('click', () => pick('L', it, b)); colL.append(b); btns.set('L' + it.i, b); }
  for (const it of right) { const b = h('button', { class: 'option match-btn', type: 'button' }, it.zh); b.addEventListener('click', () => pick('R', it, b)); colR.append(b); }
  container.append(h('div', { class: 'quiz-card' }, h('p', { class: 'quiz-prompt' }, opts.title || '單字配對'), status, h('div', { class: 'match-grid' }, colL, colR)));
}

// ---- 記憶翻牌：韓文卡與中文卡配成一對 ----
export function runMemory(container, pairs, opts = {}) {
  clear(container);
  const cards = shuffle(pairs.flatMap((p, i) => [{ i, text: p.ko, lang: 'ko' }, { i, text: p.zh, lang: null }]));
  let open = [], matched = 0, tries = 0, lock = false;
  const status = h('p', { class: 'muted small', 'aria-live': 'polite' }, '翻開兩張卡，找出意思相同的一對。');
  const grid = h('div', { class: 'memory-grid' });
  for (const c of cards) {
    const b = h('button', { class: 'mem-card', type: 'button', 'aria-label': '翻開卡片' }, h('span', { class: 'mem-back' }, '?'));
    b.addEventListener('click', () => {
      if (lock || b.classList.contains('up')) return;
      b.classList.add('up'); b.replaceChildren(h('span', { lang: c.lang }, c.text)); b.setAttribute('aria-label', c.text);
      open.push({ c, b });
      if (open.length === 2) {
        tries++;
        const [x, y] = open; open = [];
        if (x.c.i === y.c.i) {
          x.b.classList.add('right'); y.b.classList.add('right'); x.b.disabled = y.b.disabled = true; matched++;
          status.textContent = `找到 ${matched} / ${pairs.length} 對`;
          if (matched === pairs.length) {
            const wrong = Math.max(tries - pairs.length, 0);
            setTimeout(() => opts.onFinish && opts.onFinish({ total: pairs.length, correct: Math.max(pairs.length - Math.floor(wrong / 2), 0), wrong }), 400);
          }
        } else {
          lock = true;
          setTimeout(() => { for (const z of [x, y]) { z.b.classList.remove('up'); z.b.replaceChildren(h('span', { class: 'mem-back' }, '?')); z.b.setAttribute('aria-label', '翻開卡片'); } lock = false; }, 800);
        }
      }
    });
    grid.append(b);
  }
  container.append(h('div', { class: 'quiz-card' }, h('p', { class: 'quiz-prompt' }, opts.title || '記憶翻牌'), status, grid));
}

// ---- 韓文拼字：把打亂的音節排成正確的單字 ----
// items: [{ word: '도서관', zh: '圖書館' }]
export function runSpell(container, items, opts = {}) {
  let i = 0, correct = 0, wrong = 0;
  const extra = ['가', '나', '다', '리', '마', '사', '요', '하'];
  const next = () => {
    clear(container);
    if (i >= items.length) { opts.onFinish && opts.onFinish({ total: items.length, correct, wrong }); return; }
    const it = items[i];
    const syl = [...it.word.replace(/\s/g, '')];
    const decoy = extra.filter((x) => !syl.includes(x))[Math.floor(Math.random() * 4)];
    const pool = shuffle([...syl.map((s, k) => ({ s, k })), { s: decoy, k: -1 }]);
    const picked = [];
    const ans = h('div', { class: 'order-answer', lang: 'ko' });
    const poolEl = h('div', { class: 'order-pool', lang: 'ko' });
    const fb = h('div', { class: 'feedback', 'aria-live': 'polite' });
    const draw = () => {
      ans.replaceChildren(...(picked.length ? picked.map((p, idx) => h('button', { class: 'token on', type: 'button', onclick: () => { picked.splice(idx, 1); draw(); } }, p.s)) : [h('span', { class: 'muted small' }, '點選音節拼出單字')]));
      poolEl.replaceChildren(...pool.filter((p) => !picked.includes(p)).map((p) => h('button', { class: 'token', type: 'button', onclick: () => { picked.push(p); draw(); } }, p.s)));
    };
    draw();
    const actions = h('div', { class: 'quiz-actions' });
    const check = h('button', { class: 'btn btn-primary', type: 'button' }, '確認');
    check.addEventListener('click', () => {
      if (!picked.length) return;
      const ok = picked.map((p) => p.s).join('') === syl.join('');
      if (ok) correct++; else { wrong++; opts.onWrong && opts.onWrong(it); }
      fb.className = 'feedback ' + (ok ? 'ok' : 'bad');
      fb.replaceChildren(...[h('p', { class: 'fb-title' }, ok ? '拼對了！' : '再想想看。'), ok ? null : h('p', null, '正確拼法：', h('strong', { lang: 'ko' }, it.word))].filter(Boolean));
      actions.replaceChildren(h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { i++; next(); } }, i + 1 >= items.length ? '完成' : '下一題'));
      ans.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      poolEl.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    });
    actions.append(h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { picked.length = 0; draw(); } }, '重設'), check);
    container.append(h('div', { class: 'quiz-card' },
      h('div', { class: 'quiz-head' }, h('span', { class: 'px quiz-count' }, `${i + 1} / ${items.length}`), h('span', { class: 'chip' }, opts.title || '韓文拼字')),
      h('p', { class: 'quiz-prompt' }, `拼出「${it.zh}」的韓文`), ans, poolEl, fb, actions));
  };
  next();
}

// 星數：正確率 ≥ 90% 三顆、≥ 75% 兩顆、≥ 60% 一顆（及格）
export function stars(acc) { return acc >= 0.9 ? 3 : acc >= 0.75 ? 2 : acc >= 0.6 ? 1 : 0; }
export function starText(n) { return '★'.repeat(n) + '☆'.repeat(3 - n); }
