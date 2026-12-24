// 網站入口：初始化資料庫、頂部狀態列、底部導覽列與頁面路由。
import { APP_VERSION } from './version.js';
import * as db from './core/db.js';
import { route, parse } from './core/router.js';
import { h, clear, svg, ICON } from './core/ui.js';
import { wallet, emit, hasAnyData, addMinutes } from './core/store.js';
import { dueCount } from './core/srs.js';
import { createSnapshot } from './core/backup.js';
import { loadArt, iconEl } from './core/art.js';
import { setCurrent as setCompanion } from './core/companion.js';
import { getSettings } from './core/store.js';

// ---- 防呆：append / replaceChildren 收到 null、undefined、false 時直接略過 ----
// 瀏覽器原本會把 null 當成文字「null」顯示在畫面上；這裡統一擋掉，避免任何頁面再出現 null 字樣。
// 舊版瀏覽器（Chrome 86、Safari 14 以前）沒有 replaceChildren：補上相同功能
for (const proto of [Element.prototype, DocumentFragment.prototype]) {
  if (!proto.replaceChildren) {
    proto.replaceChildren = function (...nodes) { while (this.lastChild) this.removeChild(this.lastChild); this.append(...nodes); };
  }
}
for (const proto of [Element.prototype, DocumentFragment.prototype]) {
  for (const name of ['append', 'prepend', 'replaceChildren']) {
    const orig = proto[name];
    if (!orig || orig.nullSafe) continue; // 瀏覽器沒有這個方法，或已經處理過（例如測試工具先裝了檢查版本）
    const safe = function (...nodes) { return orig.apply(this, nodes.filter((n) => n !== null && n !== undefined && n !== false)); };
    safe.nullSafe = true;
    proto[name] = safe;
  }
}

// ---- 舊版瀏覽器提示：版面需要 CSS aspect-ratio（Chrome 88、Safari 15 以上）----
if (!(window.CSS && CSS.supports && CSS.supports('aspect-ratio', '1 / 1'))) {
  const warn = document.createElement('div');
  warn.className = 'old-browser';
  warn.setAttribute('role', 'alert');
  warn.textContent = '這個瀏覽器版本較舊，部分畫面可能排版錯亂。建議更新到最新版 Chrome（88 以上）或 Safari（15 以上）。';
  document.body.prepend(warn);
}

// ---- 路由表：group 決定底部導覽列哪一個按鈕亮起 ----
route('', () => import('./pages/town.js'), 'town');
route('town', () => import('./pages/town.js'), 'town');
route('map', () => import('./pages/map.js'), 'town');
route('bookstore', () => import('./pages/bookstore.js'), 'learn');
route('lesson/:id', () => import('./pages/lesson.js'), 'learn');
route('library', () => import('./pages/library.js'), 'learn');
route('word/:id', () => import('./pages/item.js'), 'learn');
route('grammar/:id', () => import('./pages/item.js'), 'learn');
route('edit/:kind/:id', () => import('./pages/edit-item.js'), 'learn');
route('study', () => import('./pages/study.js'), 'learn');
route('review', () => import('./pages/review.js'), 'learn');
route('mistakes', () => import('./pages/mistakes.js'), 'learn');
route('placement', () => import('./pages/placement.js'), 'learn');
route('typing', () => import('./pages/typing.js'), 'learn');
route('learn', () => import('./pages/learn.js'), 'learn');
route('games', () => import('./pages/games.js'), 'games');
route('me', () => import('./pages/me.js'), 'me');
route('data', () => import('./pages/data.js'), 'me');
route('manage', () => import('./pages/manage.js'), 'me');
route('changelog', () => import('./pages/changelog.js'), 'me');
route('coming/:id', () => import('./pages/coming.js'), 'town');
route('records', () => import('./pages/records.js'), 'learn');
route('cinema', () => import('./pages/records.js'), 'learn');
route('song/:id', () => import('./pages/song.js'), 'learn');
route('media/:id', () => import('./pages/media-player.js'), 'learn');
route('media-edit/:id', () => import('./pages/media-edit.js'), 'learn');
route('media-card/:id', () => import('./pages/media-card.js'), 'learn');
route('adventure', () => import('./pages/adventure.js'), 'games');
route('level/:id', () => import('./pages/level.js'), 'games');
route('talk', () => import('./pages/talk.js'), 'games');
route('home', () => import('./pages/home.js'), 'town');
route('shop', () => import('./pages/shop.js'), 'town');
route('diary', () => import('./pages/diary.js'), 'town');
route('diary/:id', () => import('./pages/diary.js'), 'town');
route('stats', () => import('./pages/stats.js'), 'me');
route('prompts', () => import('./pages/prompts.js'), 'me');
route('talk/:id', () => import('./pages/talk.js'), 'games');

const app = document.getElementById('app');
const hud = document.getElementById('hud');
const tabbar = document.getElementById('tabbar');
let cleanup = null;

const TABS = [
  { id: 'town', href: '#/', label: '小鎮', icon: '<svg width="24" height="24" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><rect x="5" y="1" width="2" height="1" fill="currentColor"/><rect x="3" y="2" width="6" height="1" fill="currentColor"/><rect x="1" y="3" width="10" height="2" fill="currentColor"/><rect x="2" y="5" width="8" height="6" fill="#A8B79D"/><rect x="5" y="7" width="2" height="4" fill="currentColor"/></svg>' },
  { id: 'learn', href: '#/learn', label: '學習', icon: '<svg width="24" height="24" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><rect x="1" y="2" width="5" height="8" fill="#C9B299"/><rect x="6" y="2" width="5" height="8" fill="#E5E2DB"/><rect x="5.5" y="2" width="1" height="8" fill="currentColor"/><rect x="2" y="4" width="3" height="1" fill="currentColor"/><rect x="7" y="4" width="3" height="1" fill="currentColor"/></svg>' },
  { id: 'games', href: '#/games', label: '遊戲', icon: '<svg width="24" height="24" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><rect x="1" y="4" width="10" height="5" fill="#C9B299"/><rect x="2" y="3" width="8" height="7" fill="#C9B299"/><rect x="3" y="5" width="1" height="3" fill="currentColor"/><rect x="2" y="6" width="3" height="1" fill="currentColor"/><rect x="8" y="5" width="1" height="1" fill="#D98B57"/><rect x="9" y="7" width="1" height="1" fill="#465B43"/></svg>' },
  { id: 'me', href: '#/me', label: '我的', icon: '<svg width="24" height="24" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="1" width="1" height="2" fill="#D98B57"/><rect x="9" y="1" width="1" height="2" fill="#D98B57"/><rect x="2" y="3" width="8" height="4" fill="#D98B57"/><rect x="3" y="7" width="6" height="2" fill="#FFF8EE"/><rect x="4" y="5" width="1" height="1" fill="#3A2E26"/><rect x="7" y="5" width="1" height="1" fill="#3A2E26"/><rect x="3" y="9" width="6" height="2" fill="#D98B57"/></svg>' }
];

function renderTabbar(group) {
  clear(tabbar);
  for (const t of TABS) {
    const a = h('a', { href: t.href, class: 'tab' + (t.id === group ? ' on' : '') }, iconEl(`tab-${t.id}`, t.icon, 24), h('span', null, t.label));
    if (t.id === group) a.setAttribute('aria-current', 'page');
    tabbar.append(a);
  }
}

async function renderHud() {
  const w = await wallet();
  const due = await dueCount();
  clear(hud);
  hud.append(
    h('a', { href: '#/', class: 'hud-title' },
      h('span', { class: 'hud-name', lang: 'ko' }, '차곡차곡 한국어'),
      h('span', { class: 'hud-lv' },
        h('span', { class: 'px' }, `Lv.${w.level}`),
        h('span', { class: 'xpbar', role: 'img', 'aria-label': `經驗值 ${w.into} / ${w.need}` }, h('span', { style: `width:${Math.round((w.into / w.need) * 100)}%` })))),
    h('span', { class: 'hud-pill', title: '金幣', 'aria-label': `金幣 ${w.coins}` }, iconEl('coin', ICON.coin, 16), h('span', { class: 'px' }, String(w.coins))),
    h('a', { class: 'hud-pill hud-review', href: '#/review?mode=due', 'aria-label': `待複習 ${due} 項` }, '複習 ', h('span', { class: 'px' }, String(due))),
    h('a', { class: 'hud-menu', href: '#/me', 'aria-label': '我的與設定' }, iconEl('menu', ICON.menu, 20)));
}

async function render() {
  const m = parse();
  if (!m) { location.replace('#/'); return; }
  if (typeof cleanup === 'function') { try { cleanup(); } catch { /* 忽略 */ } }
  cleanup = null;
  renderTabbar(m.r.group);
  document.body.dataset.route = m.path.split('/')[0] || 'town';
  clear(app);
  app.append(h('p', { class: 'loading' }, '載入中…'));
  try {
    const mod = await m.r.loader();
    clear(app);
    cleanup = await mod.render({ app, params: m.params, query: m.query });
    window.scrollTo(0, 0);
    app.focus({ preventScroll: true });
  } catch (e) {
    console.error(e);
    clear(app);
    app.append(h('div', { class: 'card error-card' },
      h('h2', null, '這一頁暫時打不開'),
      h('p', null, String(e.message || e)),
      h('a', { class: 'btn btn-primary', href: '#/' }, '回到小鎮')));
  }
}

async function boot() {
  await db.initDb();
  db.requestPersist();
  // 網站更新後第一次開啟：先自動建立還原點，避免新版本造成資料問題
  const lastVer = await db.kvGet('appVersion', null);
  if (lastVer && lastVer !== APP_VERSION && (await hasAnyData())) {
    try { await createSnapshot(`更新到 v${APP_VERSION} 前自動建立`); } catch (e) { console.warn(e); }
  }
  await db.kvSet('appVersion', APP_VERSION);
  const bootSettings = await getSettings();
  setCompanion(bootSettings.companion);
  await loadArt(bootSettings.artTheme);
  window.addEventListener('hashchange', render);
  // 學習時間：畫面開著且最近 2 分鐘內有操作，每分鐘記 1 分鐘
  let lastInput = Date.now();
  for (const ev of ['pointerdown', 'keydown', 'scroll']) window.addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true });
  setInterval(() => {
    if (document.visibilityState === 'visible' && Date.now() - lastInput < 120000) addMinutes(1).catch(() => {});
  }, 60000);
  window.addEventListener('kt:update', renderHud);
  await renderHud();
  await render();
}

boot().catch((e) => {
  console.error(e);
  clear(app);
  app.append(h('div', { class: 'card error-card' }, h('h2', null, '網站啟動失敗'), h('p', null, String(e.message || e))));
});

export { emit };
