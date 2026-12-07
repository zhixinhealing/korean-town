// 美術主題：網站所有圖片都從這裡取得，功能程式不直接寫死圖片路徑。
// 每個主題是 assets/art/<主題 id>/ 一個資料夾，裡面的 theme.json 描述圖片位置與尺寸。
// 新主題缺少的素材，會自動改用 placeholder（V0.1 暫用素材），所以換美術不會讓功能壞掉。
// 換主題只會改變外觀，不會碰到學習紀錄。
import { h, svg } from './ui.js';
import { foxSvg } from './fox.js';

const ROOT = 'assets/art/';
const FALLBACK = 'placeholder';
let state = null;

async function getJSON(path) {
  const r = await fetch(path, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`無法讀取 ${path}（${r.status}）`);
  return r.json();
}

// 依設定載入主題；指定的主題壞掉或不存在時，退回預設主題
export async function loadArt(preferred) {
  const registry = await getJSON(ROOT + 'themes.json');
  const ids = registry.themes.map((t) => t.id);
  const wanted = preferred && ids.includes(preferred) ? preferred : registry.default;
  const fallback = await getJSON(`${ROOT}${FALLBACK}/theme.json`);
  let theme = fallback;
  if (wanted !== FALLBACK) {
    try { theme = await getJSON(`${ROOT}${wanted}/theme.json`); } catch (e) { console.warn('美術主題載入失敗，改用暫用素材：', e); }
  }
  state = { registry, theme, fallback };
  document.documentElement.dataset.artRendering = theme.rendering || 'smooth';
  return state;
}

export function art() { return state; }
export function themeList() { return state ? state.registry.themes : []; }
export function themeId() { return state ? state.theme.id : FALLBACK; }

const url = (theme, rel) => (rel ? `${ROOT}${theme.id}/${rel}` : null);

// 依「分類.名稱」找圖片，例如 resolve('icons', 'tab-town')；找不到時用暫用素材，再找不到回傳 null
export function resolve(group, key) {
  if (!state) return null;
  for (const t of [state.theme, state.fallback]) {
    const rel = t[group] && t[group][key];
    if (typeof rel === 'string') return url(t, rel);
    if (rel && rel.src) return url(t, rel.src);
  }
  return null;
}

export function map() { return state.theme.map; }
export function mapUrl(section, variant) {
  const src = variant && section.variants && section.variants[variant] ? section.variants[variant] : section.src;
  return url(state.theme, src);
}

// 建築：位置、點擊範圍、圖片。新主題沒有提供圖片時，用暫用素材的圖片放在新主題的位置。
export function building(id) {
  const b = state.theme.buildings && state.theme.buildings[id];
  if (!b) return null;
  const fb = state.fallback.buildings[id] || {};
  const src = b.src ? url(state.theme, b.src) : url(state.fallback, fb.src);
  const night = b.variants && b.variants.night ? url(state.theme, b.variants.night) : null;
  return { ...b, srcUrl: src, nightUrl: night, hit: b.hit || { x: b.x, y: b.y, w: b.w, h: b.h } };
}

export function signUrl() { return resolve('fx', 'constructionSign'); }
export function lighting() { return state.theme.lighting || state.fallback.lighting; }
export function foxPlacement() { return { onMap: (state.theme.fox || {}).onMap || state.fallback.fox.onMap, bubble: (state.theme.fox || {}).bubble || state.fallback.fox.bubble }; }

// 小狐狸：主題有圖片就用圖片，否則用內建像素 SVG。action（讀書、聽歌…）沒有圖片時改用表情。
export function foxEl(mood = 'normal', width = 56, action = null) {
  const f = state && state.theme.fox;
  const rel = f && ((action && f.actions && f.actions[action]) || (f.moods && f.moods[mood]));
  if (rel) return h('img', { class: 'fox-img', src: url(state.theme, rel), width, height: width, alt: `小狐狸（${mood}）`, decoding: 'async' });
  return svg(foxSvg(mood, width));
}

// 介面圖示：主題有圖片就用圖片，否則用 fallbackSvg（內建圖示字串）
export function iconEl(name, fallbackSvg, size = 24) {
  const u = resolve('icons', name);
  if (u) return h('img', { class: 'ui-icon', src: u, width: size, height: size, alt: '', decoding: 'async' });
  return fallbackSvg ? svg(fallbackSvg) : null;
}

// 建築室內場景：放在功能頁頂端當橫幅；主題沒有提供就不顯示
export function interiorBanner(id) {
  const u = resolve('interiors', id);
  if (!u) return document.createTextNode(''); // 沒有圖片時回傳空節點，避免畫面出現 null
  return h('figure', { class: 'scene-banner' }, h('img', { src: u, alt: '', decoding: 'async', loading: 'lazy' }));
}

// 家具（V0.5 我的小屋使用）
export function furnitureUrl(id) { return resolve('furniture', id); }
