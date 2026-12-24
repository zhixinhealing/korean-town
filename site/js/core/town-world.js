// ⚠ V2 地圖，已停用（V3 用 town-map.js）。它用的底圖 map-town-*.webp 與 theme.json 的 map.sections／ground 已移除，要用請從 git 紀錄 d1a1de5 取回。
// （已停用：V3 起改用 core/town-map.js；檔案保留供對照）
// RPG 地圖 V2：可拖曳的大地圖、學習夥伴沿著路走到建築門口、地圖跟著置中、快速傳送。
// 只負責畫面與移動；任務、教材、獎勵都在 pages/town.js。
// 拖曳用瀏覽器原生捲動：手機手指滑動有慣性，滑到地圖邊緣時頁面會接著捲，不會卡住；滑鼠另外加上按住拖曳。
// 夥伴的位置只記在這次開啟的分頁（sessionStorage），不寫進學習紀錄。
import { h } from './ui.js';
import * as art from './art.js';

const SPOT_KEY = 'kt:map-spot';
const HERO = 56;          // 夥伴大小
const SPEED = 430;        // 每秒走幾像素
const MIN_MS = 350, MAX_MS = 1700;
const WAIT_MS = 6000;     // 最多等這麼久，網路慢也不會一直卡在「準備中」
const DRAG_PX = 6;        // 滑鼠移動超過這個距離才算拖曳，否則算點擊
const px = (n) => `${Math.round(n * 10) / 10}px`;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);

export function readSpot() { try { return sessionStorage.getItem(SPOT_KEY); } catch { return null; } }
export function saveSpot(id) { try { sessionStorage.setItem(SPOT_KEY, id); } catch { /* 無痕模式等情況：不記位置 */ } }

// 沿路走：同一條路就直走；不同路先走到最順的直向大道，再轉到目的地那條路
export function route(world, from, to) {
  if (Math.abs(from.y - to.y) < 1) return [from, to];
  const on = world.avenues.find((a) => Math.abs(a.x - from.x) < 1);
  const ax = on ? on.x : world.avenues.map((a) => a.x).sort((a, b) => (Math.abs(from.x - a) + Math.abs(to.x - a)) - (Math.abs(from.x - b) + Math.abs(to.x - b)))[0];
  return [from, { x: ax, y: from.y }, { x: ax, y: to.y }, to].filter((p, i, l) => !i || p.x !== l[i - 1].x || p.y !== l[i - 1].y);
}
const pathLength = (p) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - p[i].x, q.y - p[i].y), 0);
function pointAt(path, d) {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], len = Math.hypot(b.x - a.x, b.y - a.y);
    if (d <= len) return { x: a.x + ((b.x - a.x) * d) / (len || 1), y: a.y + ((b.y - a.y) * d) / (len || 1) };
    d -= len;
  }
  return path[path.length - 1];
}

// 取用底圖裡的花叢：邊緣漸淡，疊在草地上看不出接縫
function softPatch(g, img, u, k, [sx, sy, sw, sh], [dx, dy, dw, dh], flip) {
  const c = document.createElement('canvas');
  c.width = dw * k; c.height = dh * k;
  const p = c.getContext('2d');
  p.scale(c.width, c.height);
  if (flip) { p.translate(1, 0); p.scale(-1, 1); }
  p.drawImage(img, sx * u, sy * u, sw * u, sh * u, 0, 0, 1, 1);
  const m = p.createRadialGradient(0.5, 0.5, 0.3, 0.5, 0.5, 0.5);
  m.addColorStop(0, '#000'); m.addColorStop(1, 'transparent');
  p.globalCompositeOperation = 'destination-in'; p.fillStyle = m; p.fillRect(0, 0, 1, 1);
  g.drawImage(c, dx, dy, dw, dh);
}

// 地面：把主題原本的小鎮底圖裁切後畫到畫布上（鏡射接續，沒有接縫）。主題沒有 ground 設定時只畫草地底色與道路。
function drawGround(cv, world, M, img, moonlight) {
  const k = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  cv.width = world.width * k; cv.height = world.height * k;
  const g = cv.getContext('2d');
  g.scale(k, k);
  g.fillStyle = M.background || '#A8B79D';
  g.fillRect(0, 0, world.width, world.height);
  if (!img) {
    g.fillStyle = '#E8D6B8';
    for (const r of world.roads) g.fillRect(0, r.y - r.h / 2, world.width, r.h);
    for (const a of world.avenues) g.fillRect(a.x - a.w / 2, 0, a.w, world.height);
    return;
  }
  const u = img.naturalWidth / M.width; // 來源圖每單位幾像素
  for (const { s: [sx, sy, sw, sh], d: [dx, dy, dw, dh], repeat, flip, soft } of M.ground.patches) {
    if (soft) { softPatch(g, img, u, k, [sx, sy, sw, sh], [dx, dy, dw, dh], flip); continue; }
    g.save();
    g.beginPath(); g.rect(dx, dy, dw, dh); g.clip();
    const nx = repeat ? Math.ceil(dw / sw) : 1, ny = repeat ? Math.ceil(dh / sh) : 1;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const fx = repeat ? i % 2 === 1 : !!flip, fy = repeat && j % 2 === 1;
      g.save();
      g.translate(dx + i * sw + (fx ? sw : 0), dy + j * sh + (fy ? sh : 0));
      g.scale(fx ? -1 : 1, fy ? -1 : 1);
      g.drawImage(img, sx * u, sy * u, sw * u, sh * u, 0, 0, sw + 0.3, sh + 0.3);
      g.restore();
    }
    g.restore();
  }
  if (moonlight) { g.globalCompositeOperation = 'multiply'; g.fillStyle = moonlight; g.fillRect(0, 0, world.width, world.height); } // 夜晚：灰綠色的地面加上月光的藍
}

// 夜空：固定在地圖視窗上緣的月亮與星星（位置固定，不用亂數，每次看到的都一樣）
const STARS = [[4, 18], [9, 46], [15, 12], [21, 34], [28, 60], [34, 16], [41, 40], [47, 10], [53, 52], [59, 24], [65, 44], [71, 14], [76, 58], [82, 70], [95, 78]];
function nightSky() {
  return h('div', { class: 'map-sky', 'aria-hidden': 'true' }, h('i', { class: 'moon' }),
    ...STARS.map(([x, y], i) => h('i', { class: 'star', style: `left:${x}%;top:${y}px;animation-delay:${(i % 5) * 0.7}s` })));
}

export function createTownWorld({ world, period }) {
  const M = art.map(), L = art.lighting();
  const inner = h('div', { class: 'world', style: `width:${world.width}px;height:${world.height}px` });
  const view = h('section', { class: `map map-v2 t-${period}`, 'aria-label': '小鎮地圖（可以拖曳移動）', tabindex: '0' }, inner);
  const ground = h('canvas', { class: 'ground', 'aria-hidden': 'true' });
  const tint = h('div', { class: 'tint', 'aria-hidden': 'true' });
  const gs = L.glowSize || 80, gc = L.glowColor || '255, 236, 170';
  const glows = (world.glows || []).map(([x, y]) => h('div', { class: 'glow', 'aria-hidden': 'true', style: `left:${x}px;top:${y}px;width:${gs}px;background:radial-gradient(circle, rgba(${gc}, .8), rgba(${gc}, 0) 70%)` }));
  const pools = h('div', { class: 'pools', 'aria-hidden': 'true' }); // 夜晚每棟門口照在地上的光
  inner.append(ground, tint, ...glows, pools);

  // 外框：夜空和「準備中」蓋在地圖視窗上，不跟著地圖捲動
  const bar = h('i');
  const cover = h('div', { class: 'map-cover', role: 'status' }, art.companionEl('happy', 64),
    h('p', { class: 'bubble-ko', lang: 'ko' }, '마을을 준비하고 있어요'), h('p', { class: 'bubble-zh' }, '小鎮準備中…'), h('div', { class: 'cover-bar', 'aria-hidden': 'true' }, bar));
  const frame = h('div', { class: `map-frame t-${period}` }, view, nightSky(), cover);

  const hero = h('div', { class: 'map-fox', style: `width:${HERO}px` });
  const bubble = h('div', { class: 'bubble' });
  inner.append(hero, bubble);

  const places = {};   // id → { x, y（門口）, cx, cy（地圖置中點）, href, ko, zh }
  const feet = (road) => world.roads[road].y + 16;
  const startSpot = { x: world.start.x, y: feet(world.start.road), cx: world.start.cx, cy: world.start.cy }; // cx、cy：剛進小鎮時地圖置中的點
  let pos = startSpot, at = null, walk = null, dead = false;

  function setHero(p) {
    pos = p;
    hero.style.transform = `translate(${px(p.x - HERO / 2)}, ${px(p.y - HERO)})`;
    const bw = bubble.offsetWidth || 200;
    let left = Math.min(world.width - bw - 8, Math.max(8, p.x - bw / 2));
    const sl = view.scrollLeft, vw = view.clientWidth; // 夥伴看得到時，泡泡也完整留在畫面裡
    if (p.x > sl && p.x < sl + vw && bw + 12 < vw) left = Math.min(sl + vw - bw - 6, Math.max(sl + 6, left));
    bubble.style.transform = `translate(${px(left)}, ${px(p.y + 8)})`;
    bubble.style.setProperty('--tail', px(Math.min(bw - 18, Math.max(18, p.x - left))));
  }
  const limit = (x, y) => [Math.min(world.width - view.clientWidth, Math.max(0, x - view.clientWidth / 2)), Math.min(world.height - view.clientHeight, Math.max(0, y - view.clientHeight / 2))];
  function center(x, y) { const [l, t] = limit(x, y); view.scrollLeft = l; view.scrollTop = t; }
  const say = (ko, zh, mood) => {
    if (mood) hero.replaceChildren(art.companionEl(mood, HERO));
    bubble.replaceChildren(h('p', { class: 'bubble-ko', lang: 'ko' }, ko), h('p', { class: 'bubble-zh' }, zh));
    setHero(pos);
  };

  function addPlace(id, info) {
    const w = world.buildings[id];
    places[id] = { ...info, x: w.x, y: feet(w.road), cx: w.x, cy: w.base - 50 };
    pools.append(h('i', { style: `left:${w.x}px;top:${w.base - 8}px` }));
  }
  function stopWalk() {
    if (!walk) return;
    cancelAnimationFrame(walk.raf); clearTimeout(walk.timer);
    walk = null; hero.classList.remove('walking');
  }
  function enter(id) {
    stopWalk();
    if (dead) return;
    at = id; saveSpot(id); setHero(places[id]);
    location.hash = places[id].href;
  }
  // 點建築：走過去、地圖同步置中，到了就進場景。已經在門口、減少動態效果、或走路途中再點一次同一棟 → 直接進去
  function walkTo(id) {
    const to = places[id];
    const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (at === id || calm || (walk && walk.id === id)) { enter(id); return; }
    stopWalk();
    at = null;
    if (to.interior) new Image().src = to.interior; // 走路的時間先載入場景圖，進門時不會空白
    const path = route(world, pos, { x: to.x, y: to.y });
    const total = pathLength(path), ms = Math.min(MAX_MS, Math.max(MIN_MS, (total / SPEED) * 1000));
    const from = [view.scrollLeft, view.scrollTop], t0 = performance.now();
    say(`${to.ko}에 가요!`, `去${to.zh}！`, 'happy');
    hero.classList.add('walking');
    const me = walk = { id, raf: 0, timer: setTimeout(() => { if (walk === me) enter(id); }, ms + 900) }; // 分頁在背景時動畫會暫停，用計時器保底
    const step = (now) => {
      if (walk !== me) return;
      const t = Math.min(1, Math.max(0, (now - t0) / ms));
      const p = pointAt(path, total * ease(t));
      const [l, tp] = limit(p.x + (to.cx - p.x) * t, p.y + (to.cy - p.y) * t);
      const k = ease(Math.min(1, t * 1.8));
      view.scrollLeft = from[0] + (l - from[0]) * k; view.scrollTop = from[1] + (tp - from[1]) * k;
      setHero(p);
      if (t < 1) me.raf = requestAnimationFrame(step);
      else { clearTimeout(me.timer); me.timer = setTimeout(() => { if (walk === me) enter(id); }, 160); }
    };
    me.raf = requestAnimationFrame(step);
  }
  // 快速傳送：不走路，直接換位置並置中；再點建築就進去
  function teleport(id) {
    stopWalk();
    const to = places[id];
    at = id; saveSpot(id); setHero(to); center(to.cx, to.cy);
    say(`${to.ko}에 도착!`, `到${to.zh}了，點建築就能進去`, 'happy');
    hero.classList.remove('pop'); void hero.offsetWidth; hero.classList.add('pop');
    if (view.scrollIntoView) view.scrollIntoView({ block: 'nearest' });
  }

  // 點擊：一般左鍵或觸控才走路；開新分頁等組合鍵維持瀏覽器原本的行為
  let dragged = false;
  view.addEventListener('click', (e) => {
    if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; return; }
    const a = e.target.closest('[data-b]');
    if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    walkTo(a.dataset.b);
  }, true);
  view.addEventListener('dragstart', (e) => e.preventDefault());

  // 滑鼠按住拖曳（觸控由瀏覽器處理）；使用者自己移動地圖時，夥伴停下來，不會突然換頁
  let m = null;
  view.addEventListener('pointerdown', (e) => {
    dragged = false;
    if (e.pointerType !== 'mouse' || e.button) return;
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
  // 掛在 window：滑鼠甩得很快、一下就離開地圖範圍時也不會漏接
  const winEvents = [['pointermove', move], ['pointerup', up], ['pointercancel', up]];
  for (const [t, f] of winEvents) window.addEventListener(t, f);

  // 地圖已經在左右邊界、手指還往外橫滑：這一下不交給瀏覽器，否則手機版 Chrome 會當成「上一頁」離開小鎮（只靠 CSS 擋不住）
  let finger = null;
  view.addEventListener('touchstart', (e) => { finger = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
  view.addEventListener('touchmove', (e) => {
    if (!finger || !e.cancelable || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - finger.x, dy = e.touches[0].clientY - finger.y;
    const edge = dx > 0 ? view.scrollLeft <= 0 : view.scrollLeft >= view.scrollWidth - view.clientWidth - 1;
    if (edge && Math.abs(dx) > Math.abs(dy)) e.preventDefault();
  }, { passive: false });

  // 時段：底圖有這個時段的版本就換圖，不再疊色；沒有就用白天底圖加疊色與燈光（和原本的規則相同）
  let seq = 0;
  // imgs：這個時段要用的建築圖。地面與建築都準備好才一起換，不會一張一張跳出來；太慢（WAIT_MS）就先顯示已經好的
  function setPeriod(p, imgs = [], onSwap = () => {}) {
    for (const x of ['morning', 'afternoon', 'evening', 'night']) for (const el of [view, frame]) el.classList.toggle(`t-${x}`, x === p);
    const cfg = L[p] || { opacity: 0, glow: 0 };
    const sec = M.sections[0], v = M.ground && sec.variants && sec.variants[p] ? p : null;
    const n = ++seq;
    const paint = (img, swapped) => {
      if (dead || n !== seq) return;
      drawGround(ground, world, M, img, swapped && p === 'night' ? world.moonlight : null);
      onSwap();
      ground.dataset.period = p;
      ground.dataset.art = img ? '1' : '';
      tint.style.background = cfg.tint || 'transparent';
      tint.style.opacity = swapped ? 0 : (cfg.opacity || 0);
      glows.forEach((el, i) => { el.style.opacity = swapped ? (p === 'night' && i < (world.nightGlowCount || 0) ? world.nightGlow : 0) : (cfg.glow || 0); });
      cover.classList.add('done');
    };
    const total = imgs.length + (M.ground ? 1 : 0);
    let got = 0;
    const load = (src) => new Promise((res) => {
      const i = new Image();
      const end = (v) => { got++; bar.style.width = `${Math.round((got / total) * 100)}%`; res(v); };
      i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => end(i));
      i.onerror = () => end(null);
      i.src = src;
    });
    const limitTime = new Promise((res) => { setTimeout(res, WAIT_MS); });
    const ready = Promise.race([Promise.all(imgs.map(load)), limitTime]);
    if (!M.ground) { ready.then(() => paint(null, false)); return; }
    if (n === 1) drawGround(ground, world, M, null);
    const base = load(art.mapUrl(sec, v));
    Promise.all([Promise.race([base, limitTime]), ready]).then(([img]) => paint(img || null, !!(img && v)));
    base.then((img) => { ready.then(() => { if (img && ground.dataset.period === p && ground.dataset.art !== '1') paint(img, !!v); }); }); // 底圖比時限晚到：到了再補上
  }

  // 放進頁面後呼叫：夥伴站在上次的建築門口（沒有就在鎮中心），地圖置中
  let ro = null, width = 0;
  function start() {
    const id = readSpot();
    if (id && places[id]) { at = id; pos = places[id]; }
    setHero(pos);
    const recenter = () => center(pos.cx || pos.x, pos.cy || pos.y);
    width = view.clientWidth; recenter(); setHero(pos);
    if (window.ResizeObserver) {
      ro = new ResizeObserver(() => { if (view.clientWidth !== width) { width = view.clientWidth; if (!walk) { recenter(); setHero(pos); } } });
      ro.observe(view);
    }
  }
  function destroy() { dead = true; stopWalk(); if (ro) ro.disconnect(); for (const [t, f] of winEvents) window.removeEventListener(t, f); }

  return { frame, view, inner, addPlace, walkTo, teleport, say, setPeriod, start, destroy };
}
