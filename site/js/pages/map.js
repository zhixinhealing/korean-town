// 全螢幕小鎮地圖（V3）：#/map。首頁的「小鎮」入口點進來；地圖本體在 core/town-map.js。
// 這一頁負責：返回、季節與時間、快速傳送、大學城學年。設定只影響外觀與大學城內容，不影響學習紀錄。
// 網址參數：?debug=map 顯示道路與座標（校正底圖用）。
import { h, svg, clear, ensureCss, setFromMap, ICON } from '../core/ui.js';
import { fetchJSON, listLessons, lessonStatus, STATUS_ZH } from '../core/content.js';
import * as art from '../core/art.js';
import * as store from '../core/store.js';
import { createTownMap } from '../core/town-map.js';
import { SEASONS, HOLIDAYS, holidayInfo, currentLook } from '../core/season.js';
import { todayState, pickGreeting } from '../core/town-today.js';
import { timeOfDay, prettyDate } from '../core/date.js';

const TIMES = [['auto', '自動'], ['morning', '早晨'], ['afternoon', '午後'], ['evening', '傍晚'], ['night', '夜晚']];
const BACK = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';

export async function render({ app, query }) {
  const css = ensureCss('css/town-map.css');
  setFromMap(true);
  const [town, data, uni, greetings, today] = await Promise.all([fetchJSON('town.json'), fetchJSON('town-map-v3.json'), fetchJSON('university.json'), fetchJSON('greetings.json'), todayState(), css]); // css 沒到就量不到畫面大小
  let settings = await store.getSettings();
  const profile = await store.getProfile();
  const weekDays = await store.weekDays();

  // ---- 大學城：目前程度對應的學年 ----
  const level = profile.levels && Number.isInteger(profile.levels.overall) ? profile.levels.overall : null;
  const myYear = level === null ? 1 : (uni.years.find((y) => y.levels.includes(level)) || uni.years[0]).year;
  const yearOf = (n) => uni.years.find((y) => y.year === n);
  const curYear = () => (yearOf(settings.uniYear) ? settings.uniYear : myYear);

  const look = () => ({ ...currentLook(settings), period: settings.timeMode === 'auto' ? timeOfDay() : settings.timeMode });
  const buildings = town.buildings.map((b) => {
    const a = art.building(b.id), open = b.status === 'open';
    return { id: b.id, ko: b.ko, zh: b.zh, desc: b.desc, open, href: open ? b.route : `#/coming/${b.id}`, sign: a && a.signIconUrl, interior: open ? art.resolve('interiors', b.id) : null };
  });
  buildings.push({ id: 'university', ko: uni.ko, zh: uni.zh, desc: '選學年，看適合程度的教材', open: true, href: '#/map?open=university', tag: yearOf(curYear()).ko });

  const tm = createTownMap({
    data, buildings, look: look(), debug: !!query && query.debug === 'map',
    onEnter: (id) => {
      if (id === 'university') { greet('대학가에 도착!', '到大學城了，選一個學年吧'); openPanel('university'); return; }
      location.hash = buildings.find((b) => b.id === id).href;
    }
  });
  const greet = (ko, zh) => tm.say(ko, zh, 'happy');
  function hello() {
    const l = look(), f = holidayInfo(l.holiday);
    if (f) { tm.say(f.ko, f.line, 'cheer'); return; }
    const g = pickGreeting(greetings.items, l.period);
    tm.say(g.ko, g.zh, l.period === 'night' ? 'sleepy' : weekDays >= 3 ? 'cheer' : g.mood);
  }
  async function save(patch) {
    settings = await store.saveSettings(patch);
    if (gone) return;
    tm.setLook(look()); hello(); drawStatus();
  }

  // ---- 面板：同一時間只開一個；手機從下方滑出、電腦在右上角 ----
  const body = h('div', { class: 'tp-body' });
  const title = h('h2', null, '');
  const close = h('button', { class: 'tp-close', type: 'button', 'aria-label': '關閉' }, '✕');
  const panel = h('section', { class: 'tm-panel', role: 'dialog', 'aria-label': '小鎮選單', hidden: true }, h('div', { class: 'tp-top' }, title, close), body);
  let opened = null, opener = null, gone = false;
  const btns = {};
  function closePanel(back = true) {
    if (!opened) return;
    opened = null; panel.hidden = true;
    for (const b of Object.values(btns)) b.setAttribute('aria-expanded', 'false');
    if (back && opener) opener.focus({ preventScroll: true });
  }
  function openPanel(id) {
    if (opened === id) { closePanel(); return; }
    opened = id; opener = btns[id]; ask = null;
    for (const [n, b] of Object.entries(btns)) b.setAttribute('aria-expanded', String(n === id));
    draw(); panel.hidden = false; panel.scrollTop = 0; close.focus({ preventScroll: true });
  }
  close.addEventListener('click', () => closePanel());
  const chips = (label, list, cur, pick) => h('div', { class: 'tp-group' }, h('h3', null, label), h('div', { class: 'tp-chips', role: 'group', 'aria-label': label },
    ...list.map(([id, text]) => h('button', { type: 'button', class: 'tp-chip' + (cur === id ? ' on' : ''), 'data-v': id, 'aria-pressed': String(cur === id), onclick: async () => { await pick(id); redraw(`[aria-label="${label}"] [data-v="${id}"]`); } }, text))));
  // 重畫後把鍵盤焦點放回剛才按的按鈕
  function redraw(sel) { if (!opened || gone) return; draw(); const el = sel && body.querySelector(sel); if (el) el.focus({ preventScroll: true }); }

  function drawLook() {
    title.textContent = '季節與時間';
    clear(body).append(
      chips('季節', [['auto', '自動'], ...SEASONS.map(([id, zh]) => [id, zh])], settings.mapSeason, (v) => save({ mapSeason: v })),
      chips('節日限定', [['auto', '自動'], ['off', '不顯示'], ...HOLIDAYS.map((x) => [x.id, x.zh])], settings.mapHoliday, (v) => save({ mapHoliday: v })),
      chips('小鎮時間', TIMES, settings.timeMode, (v) => save({ timeMode: v })),
      h('p', { class: 'muted small' }, '自動：季節依月份、節日依日期、時間依這台裝置的時鐘。'));
  }
  function drawPort() {
    title.textContent = '快速傳送';
    clear(body).append(h('div', { class: 'tp-ports' }, ...buildings.map((b) => h('button', { type: 'button', class: 'tp-port', 'data-tp': b.id, 'aria-label': `傳送到${b.zh}`, onclick: () => { closePanel(false); tm.teleport(b.id); } }, b.zh))),
      h('p', { class: 'muted small' }, '拖曳地圖逛小鎮，點建築夥伴會走過去。'));
  }

  // 學年：軟鎖定——還沒到的學年先提醒，要進去還是可以；自由模式不提醒
  let ask = null, lessons = null;
  const locked = (y) => !settings.uniFree && y > myYear;
  async function chooseYear(y) {
    ask = null;
    await save({ uniYear: y });
    if (gone) return;
    tm.setTag('university', yearOf(y).ko);
    greet(`${yearOf(y).ko} 수업을 시작해요!`, `開始${yearOf(y).zh}的課！`);
    redraw(`[data-year="${y}"]`);
  }
  function drawUni() {
    title.textContent = `大學城 ${uni.ko}`;
    const cur = curYear(), names = (y) => yearOf(y).levels.map((i) => store.LEVELS[i]).join('・');
    clear(body).append(
      h('p', { class: 'small' }, level === null ? '還沒有程度紀錄，先從一年級開始。' : `你目前的程度是「${store.LEVELS[level]}」，建議${yearOf(myYear).zh}。`, ' ', h('a', { href: '#/placement' }, level === null ? '做程度測試' : '重新評估')),
      h('div', { class: 'uni-years', role: 'group', 'aria-label': '選擇學年' }, ...uni.years.map((y) => h('button', { type: 'button', class: `uni-year${cur === y.year ? ' on' : ''}${locked(y.year) ? ' locked' : ''}`, 'data-year': y.year, 'aria-pressed': String(cur === y.year),
        onclick: () => { if (locked(y.year) && y.year !== cur) { ask = y.year; redraw('.uni-ask .btn'); } else chooseYear(y.year); } },
        h('b', { lang: 'ko' }, y.ko), h('span', null, names(y.year)), locked(y.year) ? h('em', null, '🔒 建議之後再來') : null))));
    if (ask) {
      body.append(h('div', { class: 'uni-ask', role: 'alert' }, h('p', null, `${yearOf(ask).zh}（${names(ask)}）比你目前的程度難一些，要先去看看嗎？`),
        h('div', { class: 'row gap' }, h('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: () => chooseYear(ask) }, '去看看'), h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { const y = ask; ask = null; redraw(`[data-year="${y}"]`); } }, '先不要'))));
    }
    const free = h('input', { type: 'checkbox', id: 'uni-free' });
    free.checked = !!settings.uniFree;
    free.addEventListener('change', async () => { settings = await store.saveSettings({ uniFree: free.checked }); ask = null; redraw('#uni-free'); });
    body.append(h('label', { class: 'uni-free' }, free, h('span', null, h('b', null, '自由模式'), '　四個學年都可以直接選，不再提醒')));
    const list = h('div', { class: 'uni-list' }, h('h3', null, `${yearOf(cur).zh}的每日教材`));
    body.append(list);
    const fill = () => {
      const lv = yearOf(cur).levels.map((i) => store.LEVELS[i]), mine = lessons.filter((l) => lv.includes(l.level));
      list.append(...(mine.length ? mine.slice(0, 4).map((l) => h('a', { class: 'uni-lesson', href: `#/lesson/${encodeURIComponent(l.id)}` }, h('b', { lang: 'ko' }, l.titleKo), h('span', { class: 'small muted' }, `${prettyDate(l.date)}・${l.level}・${STATUS_ZH[lessonStatus(today.progress.get(l.id))]}`)))
        : [h('p', { class: 'muted small' }, '這個程度還沒有每日教材，可以先去書店看看其他程度。')]),
      h('a', { class: 'btn btn-soft btn-sm', href: '#/bookstore' }, '去書店看全部'));
    };
    if (lessons) fill(); else listLessons().then((l) => { lessons = l; if (list.isConnected) fill(); });
  }
  function draw() { if (opened === 'look') drawLook(); else if (opened === 'port') drawPort(); else drawUni(); }

  // ---- 上方返回與狀態、按鈕列 ----
  const status = h('span', { class: 'tm-status' });
  function drawStatus() {
    const l = look(), s = SEASONS.find(([id]) => id === l.season), f = holidayInfo(l.holiday);
    status.replaceChildren(h('b', { lang: 'ko' }, f ? f.name : s[2]), ` ${f ? `${f.zh}・` : ''}${s[1]}天・${TIMES.find(([id]) => id === l.period)[1]}`);
  }
  const btn = (id, icon, text) => (btns[id] = h('button', { type: 'button', class: 'tm-btn', 'data-open': id, 'aria-expanded': 'false', onclick: () => openPanel(id) }, h('span', { 'aria-hidden': 'true' }, icon), text));
  const page = h('div', { class: 'tm-page' }, tm.frame,
    h('div', { class: 'tm-head' }, h('a', { class: 'tm-back', href: '#/', 'aria-label': '回首頁' }, svg(BACK)), status),
    h('div', { class: 'tm-dock', role: 'group', 'aria-label': '小鎮選單' }, btn('port', svg(ICON.play), '快速傳送'), btn('look', '✿', '季節・時間'), btn('university', '♜', '大學城')),
    panel);
  const onKey = (e) => { if (e.key === 'Escape' && opened) { e.preventDefault(); closePanel(); } };
  window.addEventListener('keydown', onKey);
  // 自動模式：開著不動也會跟著時間換（每分鐘看一次，有變才換）
  const timer = setInterval(() => { const a = JSON.stringify(look()); if (a !== last) { last = a; tm.setLook(look()); hello(); drawStatus(); } }, 60000);
  let last = JSON.stringify(look());

  drawStatus();
  app.append(page);
  tm.setMarks(today.marks);
  tm.start();
  hello();
  if (query && query.open === 'university') openPanel('university');
  return () => { gone = true; clearInterval(timer); window.removeEventListener('keydown', onKey); tm.destroy(); };
}
