// 全螢幕小鎮地圖（V3）：直立／橫式兩種版面、四季與節日、日夜、拖曳、夥伴沿彎曲道路走路、快速傳送。
// 只負責畫面與移動；任務、設定、大學城內容在 pages/map.js。座標在 content/town-map-v3.json。
// 位置用底圖座標乘上縮放倍率 --k；名牌、泡泡、標記維持固定大小，任何螢幕都看得清楚。
import { h, svg } from './ui.js';
import * as art from './art.js';
import { routeFrom, pathLength, pointAt, segments } from './town-paths.js';
import { paintScene } from './town-scene.js';

const SPOT_KEY = 'kt:map-spot'; // 和 V2 共用：夥伴上次站的門口，只記在這個分頁
const SPEED = 330;              // 每秒走幾個底圖單位
const MIN_MS = 350, MAX_MS = 2100;
const WAIT_MS = 6000;           // 圖片最多等這麼久，網路慢也不會一直卡在「準備中」
const DRAG_PX = 6;              // 滑鼠移動超過這個距離才算拖曳
const MAX_PIXELS = 9e6;         // 暫用底圖畫布上限：手機瀏覽器的畫布太大會變空白
const MIN_K = 0.62;
const px = (n) => `${Math.round(n * 10) / 10}px`;
const at = (n) => `calc(var(--k) * ${Math.round(n * 10) / 10}px)`;
const box = (x, y, w, hh) => `left:${at(x)};top:${at(y)};width:${at(w)};height:${at(hh)}`;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function readSpot() { try { return sessionStorage.getItem(SPOT_KEY); } catch { return null; } }
function saveSpot(id) { try { sessionStorage.setItem(SPOT_KEY, id); } catch { /* 無痕模式等情況：不記位置 */ } }

// 版面：寬螢幕或橫放的手機用橫式，其餘直立
export const pickLayout = (w, hh) => (w >= 900 || w / hh > 1.2 ? 'landscape' : 'portrait');

// 大學城的暫用外觀（M 的插畫放進 townV3.buildings.university 後自動換掉）
const CAMPUS = `<svg class="campus" viewBox="0 0 220 176" aria-hidden="true"><ellipse cx="110" cy="166" rx="106" ry="9" fill="#3c4a2d" opacity=".2"/>
<g stroke="#5B4636" stroke-width="2" stroke-linejoin="round"><path d="M10 92h64v70H10zM146 92h64v70h-64z" fill="#F1DFC2"/><path d="M4 94l14-24h54l8 24zM140 94l8-24h54l14 24z" fill="#8C4B3F"/>
<path d="M66 76h88v86H66z" fill="#FBEFD9"/><path d="M58 78l52-32 52 32z" fill="#A4584A"/><path d="M94 22h32v34H94z" fill="#FBEFD9"/><path d="M89 24l21-20 21 20z" fill="#8C4B3F"/><circle cx="110" cy="38" r="10" fill="#FFFDF6"/><path d="M110 32v6l4 3" fill="none" stroke-linecap="round"/>
<path d="M97 162v-34a13 13 0 0 1 26 0v34z" fill="#7A5138"/><path d="M110 118v44" fill="none"/></g>
<g class="win" fill="#A9CBD6" stroke="#5B4636" stroke-width="1.5"><path d="M20 104h13v16H20zM42 104h13v16H42zM20 132h13v16H20zM42 132h13v16H42zM165 104h13v16h-13zM187 104h13v16h-13zM165 132h13v16h-13zM187 132h13v16h-13zM75 90h12v18H75zM133 90h12v18h-12zM75 124h12v18H75zM133 124h12v18h-12z"/></g>
<g fill="#FBEFD9" stroke="#8A6A4E" stroke-width="2"><path d="M73 82v80M88 82v80M132 82v80M147 82v80" stroke-width="5" stroke="#F7E6C8" opacity=".6"/></g><path d="M110 4V-6" stroke="#5B4636" stroke-width="2"/></svg>`;

const STARS = [[4, 18], [9, 66], [15, 32], [21, 94], [28, 60], [34, 26], [41, 80], [47, 40], [53, 102], [59, 24], [65, 74], [71, 34], [76, 108], [82, 90], [95, 118]];

// 季節飄落物：春花瓣、夏光點、秋落葉、冬雪
function particles(season) {
  const n = season === 'winter' ? 26 : 16;
  return Array.from({ length: n }, (_, i) => h('i', { style: `left:${(i * 61.8) % 100}%;top:${season === 'summer' ? `${(i * 37) % 90 + 5}%` : '-24px'};--s:${0.6 + ((i * 7) % 6) / 7};--dx:${((i * 29) % 90) - 30}px;animation-duration:${9 + ((i * 5) % 8)}s;animation-delay:-${(i * 2.3) % 15}s` }));
}
// 節日裝飾：掛在畫面上緣
function festival(id) {
  if (!id) return [];
  const row = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  if (id === 'christmas') return [h('div', { class: 'fest-line' }), ...row(14, (i) => h('i', { class: 'bulb', style: `left:${3 + i * 7.2}%;--c:${['#E5484D', '#F5C443', '#4CA66B', '#5A9BE0'][i % 4]};animation-delay:${(i % 4) * 0.4}s` }))];
  if (id === 'hangul') return ['ㄱ', 'ㅏ', 'ㄴ', 'ㅗ', 'ㅎ', 'ㅣ', 'ㅁ', 'ㅜ'].map((c, i) => h('i', { class: 'jamo', lang: 'ko', style: `left:${5 + i * 12.4}%;animation-delay:${(i % 4) * 0.5}s` }, c));
  if (id === 'newyear') return row(5, (i) => h('i', { class: 'spark', style: `left:${10 + i * 20}%;top:${[60, 24, 74, 30, 56][i]}px;--c:${['#F5C443', '#E5688C', '#7FB4F0', '#8FD0A0', '#F0955A'][i]};animation-delay:${i * 0.6}s` }));
  return [h('div', { class: 'fest-line' }), ...row(6, (i) => h('i', { class: 'lantern', style: `left:${7 + i * 16.6}%;--c:${id === 'seollal' ? (i % 2 ? '#2F6DB5' : '#C73E3A') : (i % 2 ? '#E9B44C' : '#D9803F')};animation-delay:${(i % 3) * 0.5}s` }))];
}

// buildings：[{ id, ko, zh, desc, href, open, sign }]；onEnter(id)：走到門口；onSpot：點地圖時（debug 用）
export function createTownMap({ data, buildings, look, onEnter, debug = false }) {
  let L = null, name = '', key = '', k = 1, dead = false; // name：直立或橫式；key：目前用哪一組座標（正式底圖和暫用底圖各有一組）
  const failed = new Set();
  const layoutOf = (n) => { const d = data[n]; return d.base ? { ...data[d.base], ...d } : d; };
  let pos = { x: 0, y: 0 }, spot = null, walk = null, seq = 0;
  let marks = {}, now = { ...look }, painted = 0;
  const imgs = {};

  const ground = h('div', { class: 'tm-ground' });
  const tint = h('div', { class: 'tm-tint', 'aria-hidden': 'true' });
  const glows = h('div', { class: 'tm-glows', 'aria-hidden': 'true' });
  const things = h('div', { class: 'tm-things' });
  const hero = h('div', { class: 'tm-hero' });
  const bubble = h('div', { class: 'tm-bubble', role: 'status' });
  const world = h('div', { class: 'tm-world' }, ground, tint, glows, things, hero, bubble);
  const view = h('section', { class: 'tm-view', 'aria-label': '小鎮地圖（可以拖曳移動）', tabindex: '0' }, world);
  const sky = h('div', { class: 'tm-sky', 'aria-hidden': 'true' }, h('i', { class: 'moon' }), ...STARS.map(([x, y], i) => h('i', { class: 'star', style: `left:${x}%;top:${y}px;animation-delay:${(i % 5) * 0.7}s` })));
  const air = h('div', { class: 'tm-air', 'aria-hidden': 'true' });
  const fest = h('div', { class: 'tm-fest', 'aria-hidden': 'true' });
  const bar = h('i');
  const cover = h('div', { class: 'tm-cover', role: 'status' }, art.companionEl('happy', 64), h('p', { lang: 'ko' }, h('b', null, '마을을 준비하고 있어요')), h('p', null, '小鎮準備中…'), h('div', { class: 'tm-bar', 'aria-hidden': 'true' }, bar));
  const frame = h('div', { class: 'tm-frame' }, view, sky, air, fest, cover);

  // ---- 位置與鏡頭 ----
  const heroSize = () => clamp(56 * k, 44, 84);
  const nodeAt = (n) => ({ x: L.nodes[n][0], y: L.nodes[n][1] });
  const place = (id) => (id === 'university' ? L.university : L.buildings[id]);
  const nodeOf = (id) => place(id).node || `d_${id}`;
  const focus = (id) => { const b = place(id), d = nodeAt(nodeOf(id)); return { x: b.x, y: (b.base + d.y) / 2 - 30 }; };
  function setHero(p) {
    pos = p;
    if (!L) return; // 版面還沒決定（畫面大小是 0）：先記位置，fit() 之後會再畫
    const s = heroSize(), X = p.x * k, Y = p.y * k;
    hero.style.width = px(s);
    hero.style.transform = `translate(${px(X - s / 2)}, ${px(Y - s)})`;
    const bw = bubble.offsetWidth || 200, bh = bubble.offsetHeight || 50, sl = view.scrollLeft, vw = view.clientWidth;
    let left = clamp(X - bw / 2, 8, L.width * k - bw - 8);
    if (X > sl && X < sl + vw && bw + 12 < vw) left = Math.min(sl + vw - bw - 6, Math.max(sl + 6, left)); // 夥伴看得到時，泡泡也完整留在畫面裡
    // 靠近地圖底邊、會被下方按鈕列擋住時，泡泡改放到夥伴頭上
    const low = vw < 900 && !(vw >= 640 && view.clientHeight <= 480) ? 68 : 4, up = Y + 8 + bh > L.height * k - low;
    bubble.classList.toggle('up', up);
    bubble.style.transform = `translate(${px(left)}, ${px(up ? Y - s - bh - 10 : Y + 8)})`;
    bubble.style.setProperty('--tail', px(clamp(X - left, 18, bw - 18)));
  }
  const limit = (x, y) => [clamp(x * k - view.clientWidth / 2, 0, Math.max(0, L.width * k - view.clientWidth)), clamp(y * k - view.clientHeight / 2, 0, Math.max(0, L.height * k - view.clientHeight))];
  const center = (p) => { const [l, t] = limit(p.x, p.y); view.scrollLeft = l; view.scrollTop = t; };
  function say(ko, zh, mood) {
    if (mood) hero.replaceChildren(art.companionEl(mood, 84));
    bubble.replaceChildren(h('p', { class: 'ko', lang: 'ko' }, ko), h('p', { class: 'zh' }, zh));
    setHero(pos);
  }

  // ---- 建築 ----
  const themeBox = (id) => {
    const b = place(id);
    if (b.box) return { x: b.box[0], y: b.box[1], w: b.box[2], h: b.box[3] };
    if (id === 'university') return { x: b.x - b.w / 2, y: b.base - b.h, w: b.w, h: b.h };
    const a = art.building(id) || { w: 156, h: 156 };
    return { x: b.x - (a.w * b.scale) / 2, y: b.base - a.h * b.scale, w: a.w * b.scale, h: a.h * b.scale };
  };
  function build() {
    things.replaceChildren(); glows.replaceChildren();
    for (const b of buildings) {
      if (!place(b.id)) { console.warn(`地圖沒有設定建築位置：${b.id}`); continue; }
      const r = themeBox(b.id), d = nodeAt(nodeOf(b.id)), painted = !!place(b.id).box; // painted：已經畫在底圖裡，只放點擊範圍
      const old = imgs[b.id];
      const pic = old || (imgs[b.id] = b.id === 'university' ? svg(CAMPUS) : h('img', { alt: '', decoding: 'async', draggable: 'false' }));
      pic.classList.add('tm-pic');
      const m = marks[b.id] || {};
      const a = h('a', { class: `tm-bd${painted ? ' painted' : ''}`, href: b.href, 'data-b': b.id, draggable: 'false', style: box(r.x, r.y, r.w, r.h),
        'aria-label': `${b.ko} ${b.zh}：${b.desc}${b.open ? '' : '（施工中，即將開放）'}${m.fresh ? '（有今天的新教材）' : ''}${m.task ? '（有今日任務）' : ''}` }, painted ? null : pic);
      const label = h('a', { class: 'tm-label', href: b.href, 'data-b': b.id, tabindex: '-1', 'aria-hidden': 'true', draggable: 'false', style: `left:${at(place(b.id).x)};top:${at(place(b.id).base + 3)};--c:${data.colors[b.id]}` },
        b.sign ? h('img', { src: b.sign, alt: '' }) : null, h('span', { lang: 'ko' }, b.ko), b.tag ? h('em', { lang: 'ko' }, b.tag) : null, b.open ? null : h('em', null, '施工中'));
      const mk = h('div', { class: 'tm-marks', 'data-marks': b.id, style: `left:${at(r.x + r.w / 2)};top:${at(r.y)}` },
        m.fresh ? h('span', { class: 'mk mk-new', title: '今天的新教材' }, '★') : null, m.task ? h('span', { class: 'mk mk-task', title: '有今日任務' }, '!') : null);
      things.append(a, label, mk);
      glows.append(h('i', { class: 'pool', style: `left:${at(d.x)};top:${at((d.y + place(b.id).base) / 2)}` }));
    }
    for (const [x, y] of L.lamps) glows.append(h('i', { class: 'lamp', style: `left:${at(x)};top:${at(y - 37)}` }));
    if (debug) {
      const el = svg(`<svg class="tm-debug" viewBox="0 0 ${L.width} ${L.height}" aria-hidden="true">${segments(L).map((s) => `<polyline points="${s.pts.map((p) => `${p.x},${p.y}`).join(' ')}"/>`).join('')}${Object.entries(L.nodes).map(([n, [x, y]]) => `<circle cx="${x}" cy="${y}" r="4"/><text x="${x + 5}" y="${y - 5}">${n}</text>`).join('')}</svg>`);
      things.append(el);
    }
  }

  // ---- 走路與傳送 ----
  function stopWalk() {
    if (!walk) return;
    cancelAnimationFrame(walk.raf); clearTimeout(walk.timer);
    walk = null; hero.classList.remove('walking');
  }
  function arrive(id) {
    stopWalk();
    if (dead) return;
    spot = id; saveSpot(id); setHero(nodeAt(nodeOf(id)));
    onEnter(id);
  }
  // 點建築：沿著路走過去、鏡頭跟著走，到了就進去。已在門口、減少動態效果、或再點一次同一棟 → 直接進去
  function walkTo(id) {
    const b = buildings.find((x) => x.id === id);
    const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (spot === id || calm || (walk && walk.id === id)) { arrive(id); return; }
    stopWalk(); spot = null;
    if (b.interior) new Image().src = b.interior; // 走路的時間先載入場景圖，進門時不會空白
    const path = routeFrom(L, pos, nodeOf(id)), total = pathLength(path), ms = clamp((total / SPEED) * 1000, MIN_MS, MAX_MS);
    const from = [view.scrollLeft, view.scrollTop], goal = focus(id), t0 = performance.now();
    say(`${b.ko}에 가요!`, `去${b.zh}！`, 'happy');
    hero.classList.add('walking');
    const me = walk = { id, raf: 0, timer: setTimeout(() => { if (walk === me) arrive(id); }, ms + 900) }; // 分頁在背景時動畫會暫停，用計時器保底
    const step = (t1) => {
      if (walk !== me) return;
      const t = clamp((t1 - t0) / ms, 0, 1), p = pointAt(path, total * ease(t));
      const [l, tp] = limit(p.x + (goal.x - p.x) * t, p.y + (goal.y - p.y) * t), q = ease(Math.min(1, t * 1.8));
      view.scrollLeft = from[0] + (l - from[0]) * q; view.scrollTop = from[1] + (tp - from[1]) * q;
      setHero(p);
      if (t < 1) me.raf = requestAnimationFrame(step);
      else { clearTimeout(me.timer); me.timer = setTimeout(() => { if (walk === me) arrive(id); }, 160); }
    };
    me.raf = requestAnimationFrame(step);
  }
  function teleport(id) {
    stopWalk();
    const b = buildings.find((x) => x.id === id);
    spot = id; saveSpot(id); setHero(nodeAt(nodeOf(id))); center(focus(id));
    say(`${b.ko}에 도착!`, `到${b.zh}了，點建築就能進去`, 'happy');
    hero.classList.remove('pop'); void hero.offsetWidth; hero.classList.add('pop');
  }

  // ---- 點擊與拖曳 ----
  let dragged = false, m = null;
  view.addEventListener('click', (e) => {
    if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; return; }
    if (debug) { const r = world.getBoundingClientRect(); console.info(`座標 [${Math.round((e.clientX - r.left) / k)}, ${Math.round((e.clientY - r.top) / k)}]`); }
    const a = e.target.closest('[data-b]');
    if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // 開新分頁等組合鍵維持瀏覽器原本的行為
    e.preventDefault(); walkTo(a.dataset.b);
  }, true);
  view.addEventListener('dragstart', (e) => e.preventDefault());
  view.addEventListener('pointerdown', (e) => {
    dragged = false;
    if (e.pointerType !== 'mouse' || e.button) return; // 觸控由瀏覽器原生捲動處理，保留慣性
    m = { id: e.pointerId, x: e.clientX, y: e.clientY, l: view.scrollLeft, t: view.scrollTop, on: false };
  });
  const move = (e) => {
    if (!m || e.pointerId !== m.id) return;
    const dx = e.clientX - m.x, dy = e.clientY - m.y;
    if (!m.on) {
      if (Math.hypot(dx, dy) < DRAG_PX) return;
      m.on = true; stopWalk(); view.classList.add('dragging');
      try { view.setPointerCapture(e.pointerId); } catch { /* 指標已離開 */ }
    }
    view.scrollLeft = m.l - dx; view.scrollTop = m.t - dy;
  };
  const up = (e) => {
    if (e.type === 'pointercancel' && e.pointerType !== 'mouse' && view.contains(e.target)) stopWalk(); // 手指開始滑動地圖
    if (!m || e.pointerId !== m.id) return;
    dragged = m.on && e.type === 'pointerup'; m = null;
    view.classList.remove('dragging');
    if (dragged) setTimeout(() => { dragged = false; }, 60); // 放開的位置不在建築上時不會有 click
  };
  const winEvents = [['pointermove', move], ['pointerup', up], ['pointercancel', up]];
  for (const [t, f] of winEvents) window.addEventListener(t, f);
  // 橫式地圖：一般滾輪（上下）也能左右移動
  view.addEventListener('wheel', (e) => {
    stopWalk();
    if (name !== 'landscape' || e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (view.scrollHeight - view.clientHeight > 4) return;
    e.preventDefault(); view.scrollLeft += e.deltaY * (e.deltaMode ? 24 : 1);
  }, { passive: false });
  // 已在左右邊界還往外橫滑：不交給瀏覽器，否則手機版 Chrome 會當成「上一頁」離開
  let finger = null;
  view.addEventListener('touchstart', (e) => { finger = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
  view.addEventListener('touchmove', (e) => {
    if (!finger || !e.cancelable || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - finger.x, dy = e.touches[0].clientY - finger.y;
    const edge = dx > 0 ? view.scrollLeft <= 0 : view.scrollLeft >= view.scrollWidth - view.clientWidth - 1;
    if (edge && Math.abs(dx) > Math.abs(dy)) e.preventDefault();
  }, { passive: false });

  // ---- 外觀：底圖與建築都準備好才一起換 ----
  const load = (src, tick) => new Promise((res) => {
    const i = new Image(), end = (v) => { tick(); res(v); };
    i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => end(i));
    i.onerror = () => end(null);
    i.src = src;
  });
  function paintTemp() {
    const cv = h('canvas', { 'aria-hidden': 'true' });
    const q = Math.min(k * Math.min(2, window.devicePixelRatio || 1), Math.sqrt(MAX_PIXELS / (L.width * L.height)));
    paintScene(cv, L, now.season, buildings.filter((b) => place(b.id)).map((b) => themeBox(b.id)), q);
    painted = q;
    return cv;
  }
  async function setLook(next) {
    now = { ...now, ...next };
    const n = ++seq, { season, period, holiday } = now;
    const g = art.townGround(name, season, period, holiday);
    const want = buildings.map((b) => [b.id, art.townBuilding(b.id, season, period)]).filter(([, v]) => v);
    let got = 0;
    const inPic = (id) => { const d = layoutOf(g ? g.map : name); return !!(id === 'university' ? d.university : d.buildings[id]).box; }; // 底圖已經畫了的建築不用先載入
    const need = want.filter(([id]) => !inPic(id)), total = need.length + (g ? 1 : 0), tick = () => { bar.style.width = `${Math.round((++got / total) * 100)}%`; };
    const slow = new Promise((res) => { setTimeout(res, WAIT_MS); });
    const base = g ? load(g.url, tick) : null;
    const [img] = await Promise.all([Promise.race([base, slow]), Promise.race([Promise.all(need.map(([, v]) => load(v.url, tick))), slow])]);
    if (dead || n !== seq) return;
    const put = (pic) => { if (g && !pic) failed.add(g.url); else if (g) failed.delete(g.url); useLayout(pic ? g.map : name); if (pic) { pic.className = ''; pic.alt = ''; } ground.replaceChildren(pic || paintTemp()); ground.dataset.art = pic ? 'image' : 'temp'; };
    put(img || null);
    if (g && !img) base.then((late) => { if (late && !dead && n === seq) put(late); }); // 底圖比時限晚到：到了再補上
    for (const [id, v] of want) {
      let el = imgs[id];
      if (!el || !el.isConnected) continue;
      if (el.tagName !== 'IMG') { const i = h('img', { class: 'tm-pic', alt: '', draggable: 'false' }); el.replaceWith(i); el = imgs[id] = i; }
      if (el.getAttribute('src') !== v.url) el.src = v.url;
      el.classList.toggle('is-night', v.night);
    }
    frame.className = `tm-frame lay-${name} s-${season} t-${period}${holiday ? ` f-${holiday}` : ''}`;
    const cfg = art.lighting()[period] || {};
    const own = !!(g && img && g.night);
    tint.style.background = cfg.tint || 'transparent'; tint.style.opacity = own ? 0 : cfg.opacity || 0;
    air.replaceChildren(...particles(season)); fest.replaceChildren(...festival(holiday));
    Object.assign(ground.dataset, { period, season, layout: name, map: key });
    cover.classList.add('done');
  }

  // ---- 版面：依視窗大小選直立或橫式，並縮放到剛好鋪滿 ----
  let ro = null, size = '', timer = 0;
  function scale() {
    const vw = view.clientWidth, vh = view.clientHeight;
    k = Math.max(vw / L.width, vh / L.height, L.minK || MIN_K);
    world.style.setProperty('--k', k); world.style.width = px(L.width * k); world.style.height = px(L.height * k);
  }
  // 換一組座標：夥伴站回同一棟的門口（沒有就回鎮中心）
  function useLayout(n) {
    if (n === key) return;
    stopWalk(); key = n; L = layoutOf(n);
    scale(); build();
    setHero(nodeAt(spot ? nodeOf(spot) : L.start)); center(spot ? focus(spot) : pos); setHero(pos);
  }
  function fit() {
    const vw = view.clientWidth, vh = view.clientHeight;
    if (!vw || !vh || `${vw}x${vh}` === size) return;
    const [ow, oh] = size ? size.split('x').map(Number) : [vw, vh]; // 用改變前的大小找原本的畫面中心
    size = `${vw}x${vh}`;
    const want = pickLayout(vw, vh), change = want !== name;
    stopWalk();
    const rel = L ? [(view.scrollLeft + ow / 2) / k, (view.scrollTop + oh / 2) / k] : null;
    name = want;
    if (change) {
      const g = art.townGround(name, now.season, now.period, now.holiday);
      useLayout(g && !failed.has(g.url) ? g.map : name);
      setLook({});
    } else {
      scale();
      setHero(pos); center({ x: rel[0], y: rel[1] });
      clearTimeout(timer);
      if (ground.dataset.art === 'temp') timer = setTimeout(() => { if (!dead && Math.abs(k / painted - 1) > 0.25) ground.replaceChildren(paintTemp()); }, 300);
    }
  }
  // 放進頁面後呼叫：夥伴站在上次的門口（沒有就在鎮中心）
  function start() {
    const id = readSpot();
    if (id && buildings.some((b) => b.id === id)) spot = id;
    fit();
    if (window.ResizeObserver) { ro = new ResizeObserver(fit); ro.observe(view); } else window.addEventListener('resize', fit);
  }
  function setMarks(v) { marks = v; if (L) build(); }
  function setTag(id, tag) { buildings.find((b) => b.id === id).tag = tag; if (L) build(); }
  function destroy() { dead = true; stopWalk(); clearTimeout(timer); if (ro) ro.disconnect(); window.removeEventListener('resize', fit); for (const [t, f] of winEvents) window.removeEventListener(t, f); }

  return { frame, view, teleport, walkTo, say, setLook, setMarks, setTag, start, destroy, stop: stopWalk };
}
