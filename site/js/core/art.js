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

// 建築室內場景：功能頁頂端的「場景圖＋角色＋對話框」。
// 三個位置都已預留，美術主題提供哪一張就顯示哪一張：
//   interiors.<建築 id>   室內場景圖（寬 1200、比例 12:5）
//   characters.<角色 id>  站在場景裡說話的角色（去背 PNG／WebP）
// 還沒有室內圖時，用這棟建築的外觀圖代替；還沒有角色圖時，小狐狸用內建圖，其他角色用名字縮寫圓章。
// 對話內容在 content/scenes.json，換美術時不用改。
let scenesCache = null;
async function scenes() {
  if (!scenesCache) scenesCache = fetch('content/scenes.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : { scenes: {} })).catch(() => ({ scenes: {} }));
  return scenesCache;
}
export function characterUrl(id) { return resolve('characters', id); }

export function sceneEl(id) {
  const box = h('section', { class: 'scene', 'data-scene': id, 'aria-label': '場景對話' });
  (async () => {
    const sc = (await scenes()).scenes[id];
    if (!sc || !sc.lines || !sc.lines.length) { box.remove(); return; }
    const bg = resolve('interiors', id);
    const b = state && state.theme.buildings && building(id);
    const charUrl = sc.character && sc.character !== 'fox' ? characterUrl(sc.character) : null;
    let i = 0;
    const stage = h('div', { class: 'scene-stage' + (bg ? ' has-bg' : '') });
    if (bg) stage.append(h('img', { class: 'scene-bg', src: bg, alt: '', decoding: 'async', loading: 'lazy' }));
    else if (b && b.srcUrl) stage.append(h('img', { class: 'scene-bldg', src: b.srcUrl, alt: '', decoding: 'async' }));
    const who = sc.character === 'fox' ? h('span', { class: 'scene-char scene-fox' }, foxEl('happy', 48))
      : charUrl ? h('img', { class: 'scene-char', src: charUrl, alt: '', decoding: 'async' })
        : h('span', { class: 'scene-char scene-avatar', lang: 'ko', 'aria-hidden': 'true' }, [...(sc.speaker.ko || '?')][0]);
    stage.append(who);
    const ko = h('p', { class: 'scene-ko', lang: 'ko' });
    const zh = h('p', { class: 'scene-zh' });
    const count = h('span', { class: 'scene-count px' });
    const next = h('button', { class: 'scene-next', type: 'button' }, '下一句 ▸');
    const say = h('button', { class: 'icon-btn scene-say', type: 'button', 'aria-label': '朗讀這句韓文' }, svg(ICON_SPEAKER));
    const draw = () => { const l = sc.lines[i]; ko.textContent = l.ko; zh.textContent = l.zh || ''; count.textContent = `${i + 1}/${sc.lines.length}`; };
    next.addEventListener('click', () => { i = (i + 1) % sc.lines.length; draw(); });
    say.addEventListener('click', async () => { const sp = await import('./speech.js'); if (!sp.speak(ko.textContent)) say.disabled = true; });
    draw();
    box.append(stage, h('div', { class: 'scene-dialog' },
      h('div', { class: 'scene-who' }, h('strong', { lang: 'ko' }, sc.speaker.ko), ' ', h('span', { class: 'muted small' }, sc.speaker.zh), count),
      h('div', { class: 'scene-line' }, h('div', { class: 'grow' }, ko, zh), say),
      h('div', { class: 'scene-actions' }, next)));
  })();
  return box;
}
const ICON_SPEAKER = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>';
// 舊名稱：保留相容
export const interiorBanner = sceneEl;

// 家具：主題有圖片就用圖片（去背、已裁邊），沒有就由小屋頁面畫色塊
export function furnitureUrl(id) { return resolve('furniture', id); }
// 冒險地圖背景：adventureMaps.<章節 id>，可附 nodes（關卡點座標，單位 %）
export function adventureMap(chapterId) {
  if (!state) return null;
  for (const t of [state.theme, state.fallback]) {
    const m = t.adventureMaps && t.adventureMaps[chapterId];
    if (m) return typeof m === 'string' ? { srcUrl: url(t, m) } : { ...m, srcUrl: url(t, m.src) };
  }
  return null;
}
