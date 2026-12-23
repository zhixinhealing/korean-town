// 韓文標準雙式虛擬鍵盤（畫面元件）：觸控、滑鼠、實體鍵盤都能輸入。
// 只負責「按了哪個鍵」，組字交給 core/hangul.js；不讀寫任何學習資料。
// 用法：const kb = hangulKeyboard({ onKey, onBackspace, onSpace, onEnter }); 容器.append(kb.el); 離開頁面時 kb.destroy()。
// 版面：鍵盤放在頁面內容裡（不是浮在畫面上），所以不會蓋住題目或按鈕；寬度跟著容器，最寬 560px。
import { h } from './ui.js';
import { LAYOUT, KEY_OF, jamoFromCode } from './hangul.js';

const LONG_PRESS = 450; // 長按（毫秒）輸入雙子音、ㅒ、ㅖ

export function hangulKeyboard({ onKey, onBackspace, onSpace, onEnter, enterLabel = '確認' } = {}) {
  let shift = false;
  const keyEls = new Map(); // 字母 → 按鍵元素
  const el = h('div', { class: 'hkb', role: 'group', 'aria-label': '韓文鍵盤（標準雙式）' });
  const flash = (btn) => { btn.classList.add('press'); setTimeout(() => btn.classList.remove('press'), 120); };

  const setShift = (v) => {
    shift = v;
    el.classList.toggle('shifted', shift);
    shiftBtn.setAttribute('aria-pressed', String(shift));
    for (const k of LAYOUT.flat()) {
      const btn = keyEls.get(k.base);
      const j = shift && k.shift ? k.shift : k.base;
      btn.querySelector('.hk-main').textContent = j;
      btn.setAttribute('aria-label', j);
    }
  };

  // 按鍵：點一下輸入；有雙子音的鍵長按直接輸入雙子音
  const press = (k, long) => {
    const j = (shift || long) && k.shift ? k.shift : k.base;
    if (shift) setShift(false); // Shift 只作用一次
    if (onKey) onKey(j);
  };
  const keyBtn = (k) => {
    const btn = h('button', { type: 'button', class: 'hk', 'data-jamo': k.base, 'data-code': k.code, 'aria-label': k.base },
      h('span', { class: 'hk-main', lang: 'ko' }, k.base),
      k.shift ? h('span', { class: 'hk-alt', lang: 'ko', 'aria-hidden': 'true' }, k.shift) : null,
      h('span', { class: 'hk-en', 'aria-hidden': 'true' }, k.en));
    let timer = null, longDone = false;
    btn.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      longDone = false;
      if (k.shift) timer = setTimeout(() => { longDone = true; flash(btn); press(k, true); }, LONG_PRESS);
    });
    const cancel = () => { clearTimeout(timer); timer = null; };
    btn.addEventListener('pointerleave', cancel);
    btn.addEventListener('pointercancel', cancel);
    btn.addEventListener('click', (e) => {
      cancel();
      if (longDone) { longDone = false; return; }
      e.preventDefault(); flash(btn); press(k, false);
    });
    btn.addEventListener('contextmenu', (e) => e.preventDefault()); // 手機長按不要跳出選單
    keyEls.set(k.base, btn); if (k.shift) keyEls.set(k.shift, btn);
    return btn;
  };

  const shiftBtn = h('button', { type: 'button', class: 'hk hk-fn hk-shift', 'aria-pressed': 'false', 'aria-label': 'Shift（雙子音）', onclick: () => setShift(!shift) }, h('span', { class: 'hk-main' }, '⇧'));
  const backBtn = h('button', { type: 'button', class: 'hk hk-fn hk-back', 'aria-label': '退格（刪一個字母）', onclick: () => { flash(backBtn); if (onBackspace) onBackspace(); } }, h('span', { class: 'hk-main' }, '⌫'));
  const spaceBtn = h('button', { type: 'button', class: 'hk hk-fn hk-space', 'aria-label': '空白', onclick: () => { flash(spaceBtn); if (onSpace) onSpace(); } }, h('span', { class: 'hk-main small' }, '띄어쓰기 空白'));
  const enterBtn = h('button', { type: 'button', class: 'hk hk-fn hk-enter', 'aria-label': enterLabel, onclick: () => { flash(enterBtn); if (onEnter) onEnter(); } }, h('span', { class: 'hk-main small' }, enterLabel));

  const [r1, r2, r3] = LAYOUT;
  el.append(
    h('div', { class: 'hk-row hk-r1' }, ...r1.map(keyBtn)),
    h('div', { class: 'hk-row hk-r2' }, ...r2.map(keyBtn)),
    h('div', { class: 'hk-row hk-r3' }, shiftBtn, ...r3.map(keyBtn), backBtn),
    h('div', { class: 'hk-row hk-r4' }, spaceBtn, enterBtn));

  // 實體鍵盤：用按鍵位置（e.code），所以電腦不用安裝韓文輸入法；正在輸入框打字時不攔截
  const onKeydown = (e) => {
    if (!el.isConnected || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (e.key === 'Backspace') { e.preventDefault(); flash(backBtn); if (onBackspace) onBackspace(); return; }
    if (e.key === 'Enter' && !(t && /^(BUTTON|A)$/.test(t.tagName))) { e.preventDefault(); flash(enterBtn); if (onEnter) onEnter(); return; }
    if (e.code === 'Space' && !(t && /^(BUTTON|A)$/.test(t.tagName))) { e.preventDefault(); flash(spaceBtn); if (onSpace) onSpace(); return; }
    const j = jamoFromCode(e.code, e.shiftKey);
    if (!j) return;
    e.preventDefault();
    const btn = keyEls.get(j); if (btn) flash(btn);
    if (shift) setShift(false);
    if (onKey) onKey(j);
  };
  window.addEventListener('keydown', onKeydown);
  // 用滑鼠點螢幕鍵盤時不要把焦點留在按鍵上（避免之後按實體空白鍵又觸發那個鍵）
  el.addEventListener('mousedown', (e) => { if (e.target.closest('.hk')) e.preventDefault(); });

  return {
    el,
    /** 標示下一個要按的鍵（提示）；null 取消。需要 Shift 時 Shift 鍵也會亮。 */
    setHint(jamo) {
      el.querySelectorAll('.hk-next').forEach((b) => b.classList.remove('hk-next'));
      if (!jamo || !KEY_OF[jamo]) return;
      const btn = keyEls.get(jamo); if (btn) btn.classList.add('hk-next');
      if (KEY_OF[jamo].shift) shiftBtn.classList.add('hk-next');
    },
    setShift,
    destroy() { window.removeEventListener('keydown', onKeydown); }
  };
}
