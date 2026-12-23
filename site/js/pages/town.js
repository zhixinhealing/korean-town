// 小鎮首頁：可點選建築的像素小鎮地圖、小狐狸問候、今日任務、快速前往。
// 手機版順序：今日一篇 → 小鎮時間 → 地圖 → 小鎮導覽（建築物清單，預設收合）→ 今日任務、快速前往。
// 名牌只放招牌圖與名字；有待辦任務的建築加「！」，今天的新教材在書店加「★」。
import { h, svg, ensureCss, confirmDialog, ICON } from '../core/ui.js';
import { fetchJSON, getIndex, todayPick, THEMES, lessonStatus, STATUS_ZH, PUBLISH_HOUR, taipeiNow } from '../core/content.js';
import * as art from '../core/art.js';
import * as store from '../core/store.js';
import * as db from '../core/db.js';
import { dueCount } from '../core/srs.js';
import { lastBackupAt } from '../core/backup.js';
import { today, timeOfDay, daysBetween, prettyDate } from '../core/date.js';

const TIMES = [['auto', '自動'], ['morning', '早晨'], ['afternoon', '午後'], ['evening', '傍晚'], ['night', '夜晚']];

const pct = (v, base) => `${(v / base) * 100}%`;

function pickGreeting(items, period) {
  const pool = items.filter((g) => g.when === period || g.when === 'any');
  const seed = Number(today().replace(/-/g, '')) + period.length;
  return pool[seed % pool.length] || items[0];
}

function buildingIcon(kind) {
  if (kind === 'note') return svg('<svg width="12" height="12" viewBox="0 0 6 6" shape-rendering="crispEdges" aria-hidden="true"><rect x="3" y="0" width="1" height="4" fill="#B5715A"/><rect x="1" y="3" width="3" height="3" fill="#B5715A"/><rect x="4" y="0" width="2" height="1" fill="#B5715A"/></svg>');
  if (kind === 'flag') return svg('<svg width="12" height="12" viewBox="0 0 6 6" shape-rendering="crispEdges" aria-hidden="true"><rect x="1" y="0" width="1" height="6" fill="#6E5641"/><rect x="2" y="0" width="4" height="3" fill="#D98B57"/></svg>');
  // 電影院：主題沒有現成圖示，用像素膠卷（和底部導覽的像素圖示同一種畫法）
  if (kind === 'film') return svg('<svg class="nm-sign" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true"><rect x="0" y="1" width="8" height="6" fill="#3A2E26"/><rect x="1" y="2" width="6" height="4" fill="#F2E3B0"/><rect x="1" y="1" width="1" height="1" fill="#FFF8EE"/><rect x="3" y="1" width="1" height="1" fill="#FFF8EE"/><rect x="5" y="1" width="1" height="1" fill="#FFF8EE"/><rect x="1" y="6" width="1" height="1" fill="#FFF8EE"/><rect x="3" y="6" width="1" height="1" fill="#FFF8EE"/><rect x="5" y="6" width="1" height="1" fill="#FFF8EE"/><rect x="3" y="3" width="1" height="2" fill="#B5715A"/><rect x="4" y="3.5" width="1" height="1" fill="#B5715A"/></svg>');
  return null;
}

export async function render({ app, query }) {
  ensureCss('css/town.css');
  const [town, greetings, settings, idx] = await Promise.all([
    fetchJSON('town.json'), fetchJSON('greetings.json'), store.getSettings(), getIndex()
  ]);
  const M = art.map();
  const W = M.width, H = M.height;
  const L = art.lighting();
  let period = settings.timeMode === 'auto' ? timeOfDay() : settings.timeMode;

  // ---- 備份提醒 ----
  const top = h('div', { class: 'town-top' });
  const lb = await lastBackupAt();
  if (await store.hasAnyData()) {
    const days = lb ? daysBetween(lb, today()) : null;
    if (days === null || days >= 7) {
      top.append(h('a', { class: 'notice', href: '#/data' },
        h('strong', null, days === null ? '還沒有備份過學習紀錄' : `已經 ${days} 天沒有備份了`),
        h('span', null, '學習紀錄只存在這台裝置，點這裡匯出備份 →')));
    }
  }

  // ---- 繼續上次學習 ----
  const last = await store.getLast();
  if (last) {
    top.append(h('a', { class: 'continue', href: last.hash },
      h('span', { class: 'continue-icon' }, svg(ICON.play)),
      h('span', { class: 'col' }, h('strong', null, '繼續上次學習'), h('span', { class: 'muted small' }, last.label))));
  }

  // ---- 小鎮時間切換 ----
  const timeBar = h('div', { class: 'timebar' }, h('span', { class: 'muted small' }, '小鎮時間'));
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': '小鎮時間' });
  const map = h('section', { class: `map t-${period}`, 'aria-label': '小鎮地圖', style: `aspect-ratio:${W}/${H}` });
  const drawSeg = (mode) => {
    seg.replaceChildren(...TIMES.map(([k, label]) => {
      const b = h('button', { type: 'button', class: 'seg-btn' + (mode === k ? ' on' : ''), 'aria-pressed': String(mode === k) }, label);
      b.addEventListener('click', async () => {
        await store.saveSettings({ timeMode: k });
        period = k === 'auto' ? timeOfDay() : k;
        applyPeriod();
        drawSeg(k);
        drawBubble();
      });
      return b;
    }));
  };
  drawSeg(settings.timeMode);
  timeBar.append(seg);

  // ---- 地圖（圖片、位置、點擊範圍都來自美術主題 theme.json） ----
  map.style.background = M.background || '';
  const sections = [];
  let yy = 0;
  for (const sec of M.sections) {
    const img = h('img', { class: 'scene', src: art.mapUrl(sec), alt: '', decoding: 'async', style: `top:${pct(yy, H)};height:${pct(sec.h, H)}` });
    sections.push({ sec, img });
    map.append(img);
    yy += sec.h;
  }
  const tint = h('div', { class: 'tint', 'aria-hidden': 'true' });
  map.append(tint);
  const glows = (L.glows || []).map(([x, y]) => h('div', { class: 'glow', 'aria-hidden': 'true', style: `left:${pct(x, W)};top:${pct(y, H)};width:${pct(L.glowSize || 80, W)};background:radial-gradient(circle, rgba(${L.glowColor || '255, 236, 170'}, .8), rgba(${L.glowColor || '255, 236, 170'}, 0) 70%)` }));
  map.append(...glows);

  const nightImgs = [];
  const nameTags = {}; // 建築 id → 名牌（之後加上任務「！」與新教材「★」）
  const debug = query && query.debug === 'hit';
  for (const b of town.buildings) {
    const a = art.building(b.id);
    if (!a) { console.warn(`美術主題沒有設定建築位置：${b.id}`); continue; }
    const open = b.status === 'open';
    const href = open ? b.route : `#/coming/${b.id}`;
    const hit = a.hit;
    const desc = `${b.ko} ${b.zh}：${b.desc}${open ? '' : '（施工中，即將開放）'}`;
    // 建築圖片放在點擊範圍裡面，以點擊範圍為基準換算位置
    const img = h('img', { class: 'bd-img' + (a.nightUrl ? ' has-night' : ''), src: a.srcUrl, alt: '', loading: 'lazy', decoding: 'async',
      style: `left:${pct(a.x - hit.x, hit.w)};top:${pct(a.y - hit.y, hit.h)};width:${pct(a.w, hit.w)};height:${pct(a.h, hit.h)}` });
    if (a.nightUrl) nightImgs.push({ img, day: a.srcUrl, night: a.nightUrl });
    map.append(h('a', { class: 'bd' + (open ? '' : ' soon') + (debug ? ' debug' : ''), href, 'aria-label': desc,
      style: `left:${pct(hit.x, W)};top:${pct(hit.y, H)};width:${pct(hit.w, W)};height:${pct(hit.h, H)}` }, img));
    if (!open) {
      const sg = a.sign || { x: a.x + a.w * 0.72, y: a.y + a.h * 0.6, w: a.w * 0.25 };
      map.append(h('img', { class: 'sign', src: art.signUrl(), alt: '', 'aria-hidden': 'true', style: `left:${pct(sg.x, W)};top:${pct(sg.y, H)};width:${pct(sg.w, W)}` }));
    }
    // 名牌：預設在建築正下方置中，主題可用 label 指定位置
    const lb = a.label || { x: a.x + a.w / 2, y: a.y + a.h + 2 };
    // 名牌：招牌圖＋名字（功能簡介放在讀屏文字與下方的小鎮導覽，地圖上不再擠兩行）
    const signEl = a.signIconUrl ? h('img', { class: 'nm-sign', src: a.signIconUrl, alt: '', decoding: 'async' }) : buildingIcon(b.id === 'cinema' ? 'film' : b.icon);
    const nm = h('span', { class: 'nm nm-1', style: b.featured ? `border-color:${b.featured};box-shadow:0 2px 0 ${b.featured}` : null },
      signEl, h('span', { class: 'nm-name' }, h('span', { lang: 'ko', class: 'nm-ko' }, b.ko), ' ', b.zh));
    nameTags[b.id] = nm;
    map.append(h('a', { class: 'bd-label', href, tabindex: '-1', 'aria-hidden': 'true', style: `left:${pct(lb.x, W)};top:${pct(lb.y, H)}` },
      nm, open ? null : h('span', { class: 'soon-tag' }, '施工中・即將開放')));
  }

  // 時段光影：底圖有這個時段的版本（variants.morning／afternoon／evening／night）就換圖，
  // 換圖的時段不再疊色、不畫路燈光暈；沒有就用白天底圖加上 CSS 疊色與路燈光暈。
  // 建築目前只有夜晚版（variants.night）。
  function applyPeriod() {
    map.className = `map t-${period}`;
    const p = L[period] || { opacity: 0, glow: 0 };
    const useNight = period === 'night';
    let swapped = false;
    for (const { sec, img } of sections) {
      const v = sec.variants && sec.variants[period] ? period : null;
      if (v) swapped = true;
      img.src = art.mapUrl(sec, v);
    }
    for (const n of nightImgs) n.img.src = useNight ? n.night : n.day;
    tint.style.background = p.tint || 'transparent';
    tint.style.opacity = swapped ? 0 : (p.opacity || 0);
    glows.forEach((g) => { g.style.opacity = swapped ? 0 : (p.glow || 0); });
  }
  applyPeriod();

  // 小狐狸與問候
  const FP = art.foxPlacement();
  const foxEl = h('div', { class: 'map-fox', style: `left:${pct(FP.onMap.x, W)};top:${pct(FP.onMap.y, H)};width:${pct(FP.onMap.w, W)}` });
  const bubble = h('div', { class: 'bubble', style: `left:${pct(FP.bubble.x, W)};top:${pct(FP.bubble.y, H)};width:${pct(FP.bubble.w, W)}` });
  const wd = await store.weekDays();
  const drawBubble = () => {
    const g = pickGreeting(greetings.items, period);
    const mood = period === 'night' ? 'sleepy' : wd >= 3 ? 'cheer' : g.mood;
    foxEl.replaceChildren(art.foxEl(mood, 56));
    bubble.replaceChildren(h('p', { class: 'bubble-ko', lang: 'ko' }, g.ko), h('p', { class: 'bubble-zh' }, g.zh));
  };
  drawBubble();
  map.append(foxEl, bubble);

  // ---- 今日任務 ----
  const t = today();
  void idx;
  const progress = new Map((await db.all('lessonProgress')).map((p) => [p.lessonId, p]));
  const pick = await todayPick();
  const todayLesson = pick.lesson;
  const due = await dueCount();
  const tasks = [];
  if (todayLesson) {
    const done = !!(progress.get(todayLesson.id) || {}).done;
    tasks.push({ label: `閱讀教材：${todayLesson.titleZh}`, href: `#/lesson/${todayLesson.id}`, done, reward: store.REWARDS.readLesson.coins });
    tasks.push({ label: '完成今日文法練習', href: `#/lesson/${todayLesson.id}?section=grammar`, done: await store.hasReward(`grammarPractice:${todayLesson.id}`), reward: store.REWARDS.grammarPractice.coins });
  }
  const reviewDone = await store.hasReward(`dailyReview:${t}`);
  tasks.push({ label: due ? `複習 ${due} 個待複習項目` : (reviewDone ? '今日複習已完成' : '今天沒有待複習項目'), href: '#/review?mode=due', done: reviewDone || !due, reward: store.REWARDS.dailyReview.coins });
  const doneN = tasks.filter((x) => x.done).length;

  // 地圖標記：書店有今日閱讀或文法練習沒完成、自習室有待複習 →「！」；今天的新教材還沒讀 →「★」
  const marks = {};
  if (todayLesson && tasks.slice(0, 2).some((x) => !x.done)) marks.bookstore = { task: true };
  if (due && !reviewDone) marks.study = { task: true };
  if (todayLesson && pick.isToday && lessonStatus(progress.get(todayLesson.id)) === 'new') marks.bookstore = { ...(marks.bookstore || {}), fresh: true };
  for (const [id, m] of Object.entries(marks)) {
    const nm = nameTags[id];
    if (!nm) continue;
    if (m.fresh) nm.append(h('span', { class: 'nm-mark nm-new' + (m.task ? '' : ' solo'), title: '今天的新教材' }, '★'));
    if (m.task) nm.append(h('span', { class: 'nm-mark nm-task', title: '有今日任務' }, '!'));
    const link = map.querySelector(`a.bd[href="${town.buildings.find((b) => b.id === id).route}"]`);
    if (link) link.setAttribute('aria-label', link.getAttribute('aria-label') + (m.fresh ? '（有今天的新教材）' : '') + (m.task ? '（有今日任務）' : ''));
  }

  let collapsed = settings.tasksCollapsed;
  const taskBody = h('div', { class: 'task-list', id: 'task-list' });
  for (const x of tasks) {
    taskBody.append(h('a', { class: 'task' + (x.done ? ' done' : ''), href: x.href },
      h('span', { class: 'check', 'aria-hidden': 'true' }, x.done ? '✓' : ''),
      h('span', { class: 'task-label' }, x.label, x.done ? h('span', { class: 'sr-only' }, '（已完成）') : null),
      x.reward ? h('span', { class: 'px reward' }, `+${x.reward}`) : null));
  }
  const toggle = h('button', { class: 'task-toggle', type: 'button', 'aria-expanded': String(!collapsed), 'aria-controls': 'task-list' },
    h('span', { class: 'task-title' }, '今日任務 ', h('span', { class: 'muted small', lang: 'ko' }, '오늘의 퀘스트')),
    h('span', { class: 'px muted' }, `${doneN} / ${tasks.length}`),
    h('span', { class: 'small accent' }, collapsed ? '展開 ▼' : '收合 ▲'));
  taskBody.hidden = collapsed;
  toggle.addEventListener('click', async () => {
    collapsed = !collapsed;
    taskBody.hidden = collapsed;
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.lastChild.textContent = collapsed ? '展開 ▼' : '收合 ▲';
    await store.saveSettings({ tasksCollapsed: collapsed });
  });
  const taskCard = h('section', { class: 'card tasks', 'aria-label': '今日任務' }, toggle, taskBody);

  // ---- 快速前往 ----
  const quick = h('section', { class: 'quick', 'aria-label': '快速前往' },
    h('h2', { class: 'section-title' }, '快速前往'),
    h('div', { class: 'quick-grid' },
      ...[['每日教材', '#/bookstore'], ['單字庫', '#/library'], ['文法庫', '#/library?tab=grammar'], ['今日複習', '#/review?mode=due'], ['錯題本', '#/mistakes'], ['程度測試', '#/placement']]
        .map(([l, href]) => h('a', { class: 'quick-btn', href }, l)),
      h('a', { class: 'quick-btn quick-records', href: '#/records' }, '♪ 去唱片行聽歌')));

  // ---- 今日一篇 ----
  const tp = todayLesson ? progress.get(todayLesson.id) : null;
  const st = lessonStatus(tp);
  const tn = taipeiNow();
  const lessonHref = todayLesson ? `#/lesson/${encodeURIComponent(todayLesson.id)}${st === 'reading' && tp.lastSection && tp.lastSection !== 'text' ? `?section=${tp.lastSection}` : ''}` : '#/bookstore';
  const todayCard = h('section', { class: 'card today-card', 'aria-label': '今日一篇' },
    h('div', { class: 'row gap today-head' }, h('h2', null, '今日一篇', h('span', { class: 'muted small', lang: 'ko' }, ' 오늘의 한 편')), h('span', { class: 'grow' }), h('span', { class: 'muted small' }, prettyDate(pick.today))),
    todayLesson ? [
      pick.isToday ? null : h('p', { class: 'today-note' }, tn.getUTCHours() < PUBLISH_HOUR && pick.today === tn.toISOString().slice(0, 10) ? `今天的教材 ${String(PUBLISH_HOUR).padStart(2, '0')}:00 發布，先讀最新一篇：` : '今天的教材還沒準備好，先讀最新一篇：', h('b', null, `${prettyDate(todayLesson.date)}`)),
      h('a', { class: 'today-title', href: lessonHref }, h('span', { lang: 'ko' }, todayLesson.titleKo), h('span', { class: 'muted' }, todayLesson.titleZh)),
      h('div', { class: 'row gap wrap today-chips' }, ...[THEMES[todayLesson.theme], todayLesson.topic, todayLesson.level, todayLesson.minutes ? `約 ${todayLesson.minutes} 分鐘` : null].filter(Boolean).map((x) => h('span', { class: 'chip' }, x)),
        h('span', { class: `badge st-${st}` + (st === 'done' ? ' badge-ok' : '') }, STATUS_ZH[st])),
      h('div', { class: 'row gap' }, h('a', { class: 'btn btn-primary grow', href: lessonHref }, st === 'reading' ? '繼續閱讀' : st === 'done' ? '再讀一次' : '開始閱讀'),
        h('a', { class: 'btn btn-ghost', href: '#/bookstore' }, '所有教材'))
    ] : h('p', { class: 'muted' }, '還沒有教材。'));

  // ---- 第一次來？小鎮怎麼逛（建築物清單：預設收合，使用者展開後記住）----
  let gCollapsed = settings.guideCollapsed !== false;
  const gBody = h('div', { class: 'guide-body', id: 'guide-body' });
  const byId = Object.fromEntries(town.buildings.map((b) => [b.id, b]));
  gBody.append(
    h('div', { class: 'guide-quick' },
      h('a', { class: 'gq', href: lessonHref }, h('b', null, '只有 5 分鐘'), h('span', null, '→ 今日一篇')),
      h('a', { class: 'gq', href: '#/records' }, h('b', null, '想輕鬆聽歌'), h('span', null, '→ 唱片行')),
      h('a', { class: 'gq', href: '#/study' }, h('b', null, '想複習'), h('span', null, '→ 自習室'))),
    h('div', { class: 'guide-grid' }, ...(town.guideOrder || town.buildings.map((b) => b.id)).map((id) => byId[id]).filter(Boolean).map((b) => {
      const a = art.building(b.id);
      return h('a', { class: 'guide-card', href: b.status === 'open' ? b.route : `#/coming/${b.id}` },
        a ? h('img', { src: a.srcUrl, alt: '', loading: 'lazy' }) : null,
        h('span', { class: 'gc-text' }, h('b', null, b.zh, ' ', h('span', { lang: 'ko', class: 'muted small' }, b.ko)), h('span', { class: 'small' }, b.guide || b.desc)));
    })));
  gBody.hidden = gCollapsed;
  const gToggle = h('button', { class: 'task-toggle', type: 'button', 'aria-expanded': String(!gCollapsed), 'aria-controls': 'guide-body' },
    h('span', { class: 'task-title' }, '第一次來？小鎮怎麼逛'), h('span', { class: 'small accent' }, gCollapsed ? '展開 ▼' : '收合 ▲'));
  gToggle.addEventListener('click', async () => {
    gCollapsed = !gCollapsed; gBody.hidden = gCollapsed;
    gToggle.setAttribute('aria-expanded', String(!gCollapsed)); gToggle.lastChild.textContent = gCollapsed ? '展開 ▼' : '收合 ▲';
    await store.saveSettings({ guideCollapsed: gCollapsed });
  });
  const guide = h('section', { class: 'card tasks guide', 'aria-label': '小鎮導覽' }, gToggle, gBody);
  const intro = h('div', { class: 'town-intro' }, todayCard, guide);

  // 手機：今日一篇 → 小鎮時間 → 地圖 → 小鎮導覽（地圖不再被導覽清單往下推）；電腦：今日一篇與導覽放在右側任務區最上方
  const mapCol = h('div', { class: 'town-map-col' }, top, timeBar, map);
  const side = h('div', { class: 'town-side' }, h('p', { class: 'muted small today-line' }, `今天是 ${prettyDate(t)}`), taskCard, quick);
  const guideWrap = h('div', { class: 'town-intro town-guide-mobile' });
  const mql = window.matchMedia ? window.matchMedia('(min-width: 900px)') : null;
  const place = () => {
    if (mql && mql.matches) { intro.append(todayCard, guide); side.prepend(intro); guideWrap.remove(); }
    else { intro.replaceChildren(todayCard); mapCol.insertBefore(intro, timeBar); guideWrap.replaceChildren(guide); mapCol.append(guideWrap); }
  };
  place();
  if (mql) mql.addEventListener ? mql.addEventListener('change', place) : mql.addListener(place);
  app.append(h('div', { class: 'town' }, mapCol, side));

  // ---- 第一次使用：詢問是否先做程度測試 ----
  const profile = await store.getProfile();
  if (!profile.onboarded) {
    setTimeout(async () => {
      const yes = await confirmDialog({
        title: '歡迎來到차곡차곡 마을！',
        message: '要先做一份約 15 分鐘的程度測試嗎？測驗結果只作為個人學習參考，不等同正式 TOPIK 成績。之後也可以隨時在「自習室」重新測試。',
        confirmText: '開始測試', cancelText: '稍後再測'
      });
      await store.saveProfile({ onboarded: true });
      if (yes) location.hash = '#/placement';
    }, 300);
  }
  return () => { if (mql) mql.removeEventListener ? mql.removeEventListener('change', place) : mql.removeListener(place); };
}
