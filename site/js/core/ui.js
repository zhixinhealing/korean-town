// 共用介面工具：建立元素、提示訊息、確認視窗、下載檔案等。
// 所有教材與使用者資料都以 textContent 顯示，不使用 innerHTML，避免匯入內容被當成程式執行。

export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.setAttribute('style', v);
      else if (k === 'text') el.textContent = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
}

// 只用於程式內建、可信任的 SVG 字串（例如小狐狸），不可傳入使用者資料
export function svg(markup) {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  return t.content.firstElementChild;
}

export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

let toastTimer;
export function toast(msg, ms = 2600) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

// 確認視窗。requireText：要求使用者輸入指定文字才能確認（用於刪除資料）
export function confirmDialog({ title, message, confirmText = '確定', cancelText = '取消', danger = false, requireText = '' }) {
  return new Promise((resolve) => {
    const input = requireText ? h('input', { class: 'input', type: 'text', placeholder: requireText, 'aria-label': `請輸入「${requireText}」` }) : null;
    const ok = h('button', { class: danger ? 'btn btn-danger' : 'btn btn-primary', type: 'button' }, confirmText);
    const cancel = h('button', { class: 'btn btn-ghost', type: 'button' }, cancelText);
    const dlg = h('div', { class: 'modal-backdrop', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div', { class: 'modal' },
        h('h2', { class: 'modal-title' }, title),
        message ? h('p', { class: 'modal-msg' }, message) : null,
        requireText ? h('p', { class: 'muted small' }, `請輸入「${requireText}」以確認：`) : null,
        input,
        h('div', { class: 'modal-actions' }, cancel, ok)));
    const close = (v) => { dlg.remove(); resolve(v); };
    if (input) {
      ok.disabled = true;
      input.addEventListener('input', () => { ok.disabled = input.value.trim() !== requireText; });
    }
    ok.addEventListener('click', () => close(true));
    cancel.addEventListener('click', () => close(false));
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(false); });
    document.body.appendChild(dlg);
    (input || ok).focus();
  });
}

// 回傳 Promise：樣式載入完成（或失敗、最多 8 秒）時完成。需要量畫面大小的頁面要等它。
const cssReady = new Map();
export function ensureCss(href) {
  if (cssReady.has(href)) return cssReady.get(href);
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = href; l.dataset.css = href;
  const p = new Promise((res) => { l.onload = l.onerror = () => res(); setTimeout(res, 8000); });
  cssReady.set(href, p);
  document.head.appendChild(l);
  return p;
}

export async function download(filename, text, mime = 'application/json') {
  // 在 Claude 測試連結中，瀏覽器會擋下一般下載，改用測試環境提供的存檔功能；GitHub Pages 上不會用到這段。
  if (window.claude && typeof window.claude.use === 'function') {
    try {
      const d = await window.claude.use('downloads');
      if (d) { await d.save({ filename, data: text }); return; }
    } catch (e) {
      if (e && e.code === 'declined') return;
      console.warn('downloads', e);
    }
  }
  const blob = text instanceof Blob ? text : new Blob([text], { type: mime + ';charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
}

export function pickFile(accept = '.json,application/json') {
  return new Promise((resolve) => {
    const inp = h('input', { type: 'file', accept, style: 'display:none' });
    inp.addEventListener('change', () => { resolve(inp.files[0] || null); inp.remove(); });
    document.body.appendChild(inp);
    inp.click();
  });
}

export function readFileText(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsText(file, 'utf-8');
  });
}

// 頁面標題列：返回鍵、中文標題、韓文副標
// 從全螢幕小鎮地圖走進來的頁面，返回鍵回到地圖（只記在這個分頁）；回到首頁就清掉
const FROM_MAP = 'kt:from-map';
export function setFromMap(on) { try { if (on) sessionStorage.setItem(FROM_MAP, '1'); else sessionStorage.removeItem(FROM_MAP); } catch { /* 無痕模式：返回首頁 */ } }
function townHref() { try { return sessionStorage.getItem(FROM_MAP) ? '#/map' : '#/'; } catch { return '#/'; } }
export function pageHeader(title, ko, backHref = townHref()) {
  return h('div', { class: 'page-head' },
    h('a', { class: 'back', href: backHref, 'aria-label': '返回' }, svg('<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>')),
    h('div', null, h('h1', { class: 'page-title' }, title), ko ? h('p', { class: 'page-ko', lang: 'ko' }, ko) : null));
}

export function devBadge(text = '開發中') { return h('span', { class: 'badge badge-dev' }, text); }

export function safeUrl(u) {
  try { const x = new URL(u); return (x.protocol === 'https:' || x.protocol === 'http:') ? x.href : null; } catch { return null; }
}

export function emptyState(msg, action) {
  return h('div', { class: 'empty' }, h('p', null, msg), action || null);
}

export const ICON = {
  speaker: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
  chevron: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  play: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg>',
  menu: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
  coin: '<svg width="14" height="14" viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="0" width="3" height="7" fill="#C9973F"/><rect x="1" y="1" width="5" height="5" fill="#C9973F"/><rect x="0" y="2" width="7" height="3" fill="#C9973F"/><rect x="2" y="2" width="3" height="3" fill="#F2E3B0"/></svg>'
};
