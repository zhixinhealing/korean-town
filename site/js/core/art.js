// 美術主題：網站所有圖片都從這裡取得，功能程式不直接寫死圖片路徑。
// 每個主題是 assets/art/<主題 id>/ 一個資料夾，裡面的 theme.json 描述圖片位置與尺寸。
// 新主題缺少的素材，會自動改用 placeholder（V0.1 暫用素材），所以換美術不會讓功能壞掉。
// 換主題只會改變外觀，不會碰到學習紀錄。
import { h, svg } from './ui.js';
import { foxSvg } from './fox.js';
import * as CP from './companion.js';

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
  // 清單與暫用素材同時下載，少等一趟網路
  const [registry, fallback] = await Promise.all([getJSON(ROOT + 'themes.json'), getJSON(`${ROOT}${FALLBACK}/theme.json`)]);
  const ids = registry.themes.map((t) => t.id);
  const wanted = preferred && ids.includes(preferred) ? preferred : registry.default;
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

// 加上主題版本號：素材換新（檔名不變）時，改 theme.json 的 version，瀏覽器就會重新下載
const url = (theme, rel) => (rel ? `${ROOT}${theme.id}/${rel}${theme.version ? `?v=${theme.version}` : ''}` : null);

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
  const signIcon = b.signIcon ? url(state.theme, b.signIcon) : null; // 名牌上的小招牌圖（沿用主題既有圖示）
  return { ...b, srcUrl: src, nightUrl: night, signIconUrl: signIcon, hit: b.hit || { x: b.x, y: b.y, w: b.w, h: b.h } };
}

// 地圖 V3：底圖（直立 portrait／橫式 landscape × 四季）與建築四季圖。theme.json 的 townV3，檔名規則見 docs/MAP_V3_ART_SLOTS.md。
// 夜晚版用「季節-night」；night 為 true 表示圖本身就是夜晚，不用再疊色。沒有圖時回傳 null，由程式畫暫用底圖／沿用原本的建築圖。
function seasonal(slot, season, period) {
  if (!slot) return null;
  if (period === 'night' && slot[`${season}-night`]) return { url: url(state.theme, slot[`${season}-night`]), night: true };
  return slot[season] ? { url: url(state.theme, slot[season]), night: false } : null;
}
// 回傳 { url, night, map }：map 是這張圖用的座標名稱（沒寫就用該版面的預設座標）
export function townGround(layout, season, period, holiday) {
  const v = state.theme.townV3, all = v && v.ground && v.ground[layout];
  if (!all) return null;
  const src = {}, map = {};
  for (const [n, x] of Object.entries(all)) { src[n] = x.src || x; map[url(state.theme, src[n])] = x.map || layout; }
  const g = (holiday && seasonal(src, `${season}-${holiday}`, period)) || seasonal(src, season, period);
  return g && { ...g, map: map[g.url] };
}
// 首頁小鎮入口的橫幅：theme.json 的 townV3.banner，鍵的寫法與底圖相同（季節、季節-night、季節-節日）。沒有圖時回傳 null。
// 值可以是檔名，或 { src, w, small, smallW }：有小張時回傳 srcset，手機只下載小張。
export function townBanner(season, period, holiday) {
  const all = (state.theme.townV3 && state.theme.townV3.banner) || {}, src = {}, set = {};
  for (const [n, x] of Object.entries(all)) { src[n] = x.src || x; if (x.small) set[url(state.theme, x.src)] = `${url(state.theme, x.small)} ${x.smallW}w, ${url(state.theme, x.src)} ${x.w}w`; }
  const b = (holiday && seasonal(src, `${season}-${holiday}`, period)) || seasonal(src, season, period);
  return b && (set[b.url] ? { ...b, srcset: set[b.url] } : b);
}
export function townBuilding(id, season, period) {
  const v = state.theme.townV3, own = seasonal(v && v.buildings && v.buildings[id], season, period);
  if (own) return own;
  const b = building(id);
  if (!b) return null;
  return period === 'night' && b.nightUrl ? { url: b.nightUrl, night: true } : { url: b.srcUrl, night: false };
}

export function signUrl() { return resolve('fx', 'constructionSign'); }
export function lighting() { return state.theme.lighting || state.fallback.lighting; }
export function foxPlacement() { return { onMap: (state.theme.fox || {}).onMap || state.fallback.fox.onMap, bubble: (state.theme.fox || {}).bubble || state.fallback.fox.bubble }; }

// 學習夥伴圖片：theme.json 的 companions.<角色>.expressions.<表情>、companions.<角色>.actions.<動作>。
// 找圖順序：目前主題 → 暫用素材主題 → 小狐狸用內建像素 SVG。
// 舊主題的 fox.moods／fox.actions 仍可使用。
function companionRel(t, id, expr, action) {
  const c = t.companions && t.companions[id];
  const legacy = id === 'fox' && t.fox ? { expressions: t.fox.moods || {}, actions: t.fox.actions || {} } : null;
  for (const src of [c, legacy]) {
    if (!src) continue;
    const rel = (action && src.actions && src.actions[action]) || (src.expressions && (src.expressions[expr] || (expr === 'neutral' && src.expressions.normal)));
    if (rel) return rel;
  }
  return null;
}
export function companionUrl(id, expr = 'neutral', action = null) {
  if (!state) return null;
  const e = CP.normExpression(expr);
  for (const t of [state.theme, state.fallback]) {
    const rel = companionRel(t, id, e, action) || (action ? companionRel(t, id, e, null) : null);
    if (rel) return url(t, rel);
  }
  return null;
}
// 這位夥伴現在能不能選：內建角色（小狐狸）一定可以；其他角色要主題至少有「平常」表情圖片
export function themeInfo() { return state ? state.theme : null; }
export function companionAvailable(id) { return CP.info(id).builtin || !!companionUrl(id, 'neutral'); }

// 目前選擇的學習夥伴。action（reading、listening…）沒有圖片時改用表情；
// 選了還沒有圖片的角色時，暫時顯示小狐狸，避免畫面空白。
export function companionEl(expr = 'neutral', width = 56, action = null, id = CP.currentId()) {
  const who = companionAvailable(id) ? id : 'fox';
  const e = CP.normExpression(expr);
  const u = companionUrl(who, e, action);
  const label = `${CP.info(who).zh}（${action ? CP.ACTION_LABEL[action] || action : CP.EXPRESSION_LABEL[e]}）`;
  if (u) return h('img', { class: `fox-img companion-img companion-${who}`, src: u, width, height: width, alt: label, decoding: 'async' });
  return svg(foxSvg(e === 'neutral' ? 'normal' : e, width));
}
// 舊名稱：各頁面原本呼叫 foxEl，現在一律顯示目前選擇的學習夥伴
export const foxEl = companionEl;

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
// 場景圖載入完成才淡入；已經在快取裡就直接顯示
function fadeIn(img) {
  if (img.complete && img.naturalWidth) return img;
  img.classList.add('loading-img');
  for (const t of ['load', 'error']) img.addEventListener(t, () => img.classList.remove('loading-img'), { once: true });
  return img;
}
export function characterUrl(id) { return resolve('characters', id); }

export function sceneEl(id) {
  const box = h('section', { class: 'scene', 'data-scene': id, 'aria-label': '場景對話' });
  (async () => {
    const sc = (await scenes()).scenes[id];
    if (!sc || !sc.lines || !sc.lines.length) { box.remove(); return; }
    const bg = resolve('interiors', id);
    const b = state && state.theme.buildings && building(id);
    const isBuddy = sc.character === 'fox' || sc.character === 'companion';
    const charUrl = sc.character && !isBuddy ? characterUrl(sc.character) : null;
    const speaker = isBuddy ? { ko: CP.info().ko, zh: CP.info().zh } : sc.speaker;
    let i = 0;
    const stage = h('div', { class: 'scene-stage' + (bg ? ' has-bg' : '') });
    if (bg) stage.append(fadeIn(h('img', { class: 'scene-bg', src: bg, alt: '', decoding: 'async' })));
    else if (b && b.srcUrl) stage.append(h('img', { class: 'scene-bldg', src: b.srcUrl, alt: '', decoding: 'async' }));
    const who = isBuddy ? h('span', { class: 'scene-char scene-fox' }, companionEl('happy', 48))
      : charUrl ? h('img', { class: 'scene-char', src: charUrl, alt: '', decoding: 'async' })
        : h('span', { class: 'scene-char scene-avatar', lang: 'ko', 'aria-hidden': 'true' }, [...(speaker.ko || '?')][0]);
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
      h('div', { class: 'scene-who' }, h('strong', { lang: 'ko' }, speaker.ko), ' ', h('span', { class: 'muted small' }, speaker.zh), count),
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
// 冒險地圖背景：adventureMaps.<章節 id>，沒有就用 adventureMaps.default。
// nodes（關卡點座標，單位 %）可以是一串座標，或依關卡數量分組：{ "10": [...], "8": [...] }。
export function adventureMap(chapterId, levelCount) {
  if (!state) return null;
  for (const t of [state.theme, state.fallback]) {
    const m = t.adventureMaps && (t.adventureMaps[chapterId] || t.adventureMaps.default);
    if (!m) continue;
    if (typeof m === 'string') return { srcUrl: url(t, m) };
    return { ...m, srcUrl: url(t, m.src), nodes: pickNodes(m.nodes, levelCount) };
  }
  return null;
}
function pickNodes(nodes, n) {
  if (!nodes) return null;
  if (Array.isArray(nodes)) return nodes.length >= n ? nodes : null;
  if (nodes[n]) return nodes[n];
  // 沒有剛好的組數：從最長的一組平均挑出 n 個點（保留第一個與最後一個）
  const longest = Object.values(nodes).sort((a, b) => b.length - a.length)[0];
  if (!longest || longest.length < n || n < 2) return longest && n === 1 ? [longest[longest.length - 1]] : null;
  return Array.from({ length: n }, (_, i) => longest[Math.round((i * (longest.length - 1)) / (n - 1))]);
}
