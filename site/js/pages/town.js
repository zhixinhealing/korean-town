// 首頁：今日一篇、全螢幕小鎮地圖的入口、今日任務、快速前往、小鎮導覽。
// 地圖從 2026-12-24 的 V3 起是獨立的全螢幕頁（pages/map.js，#/map）；季節與時間也在那裡切換。
import { h, svg, ensureCss, confirmDialog, setFromMap, ICON } from '../core/ui.js';
import { fetchJSON, getIndex, THEMES, lessonStatus, STATUS_ZH, PUBLISH_HOUR, taipeiNow } from '../core/content.js';
import * as art from '../core/art.js';
import * as store from '../core/store.js';
import { lastBackupAt } from '../core/backup.js';
import { SEASONS, holidayInfo, currentLook } from '../core/season.js';
import { todayState } from '../core/town-today.js';
import { today, timeOfDay, daysBetween, prettyDate } from '../core/date.js';

export async function render({ app }) {
  ensureCss('css/town.css');
  setFromMap(false);
  const [town, settings] = await Promise.all([fetchJSON('town.json'), store.getSettings(), getIndex()]);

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

  // ---- 小鎮入口：點進去是全螢幕地圖 ----
  const t = today();
  const { progress, pick, lesson: todayLesson, tasks, marks } = await todayState();
  const doneN = tasks.filter((x) => x.done).length;
  const look = currentLook(settings), season = SEASONS.find(([id]) => id === look.season), fest = holidayInfo(look.holiday);
  const period = settings.timeMode === 'auto' ? timeOfDay() : settings.timeMode;
  const todo = Object.values(marks).filter((m) => m.task).length;
  // 橫幅跟著地圖的季節、節日與時間；圖裡已經有狐狸和企鵝，所以不再疊學習夥伴。
  // 還沒有橫幅或圖讀不到時，沿用原本的建築小場景。
  const plainScene = () => h('span', { class: 'te-scene', 'aria-hidden': 'true' }, ...['library', 'cafe', 'home'].map((id) => { const v = art.townBuilding(id, look.season, period); return v ? h('img', { src: v.url, alt: '', decoding: 'async' }) : null; }), h('span', { class: 'te-hero' }, art.companionEl('happy', 48)));
  const bannerScene = (b) => {
    const light = (!b.night && (art.lighting() || {})[period]) || {};
    const img = h('img', { alt: '', decoding: 'async' });
    const box = h('span', { class: 'te-scene te-banner', 'aria-hidden': 'true' }, img, h('span', { class: 'te-tint', style: `background:${light.tint || 'transparent'};opacity:${light.opacity || 0}` }));
    img.addEventListener('error', () => box.replaceWith(plainScene()), { once: true });
    // 手機用小張；左右各留白約 16px
    if (b.srcset) { img.sizes = '(min-width: 900px) 60vw, 100vw'; img.srcset = b.srcset; }
    img.fetchPriority = 'high';
    img.src = b.url;
    return box;
  };
  const banner = art.townBanner(look.season, period, look.holiday);
  const enter = h('a', { class: `town-enter s-${look.season} t-${period}`, href: '#/map', 'aria-label': `進入小鎮：全螢幕地圖，現在是${season[1]}天${fest ? `、${fest.zh}` : ''}` },
    banner ? bannerScene(banner) : plainScene(),
    h('span', { class: 'te-text' }, h('span', { class: 'col' }, h('strong', null, '小鎮 ', h('span', { lang: 'ko' }, '마을')), h('span', { class: 'small' }, `${fest ? `${fest.zh}限定` : `${season[1]}天的小鎮`}${todo ? `・${todo} 個地方有任務` : ''}`)), h('span', { class: 'te-go' }, '進入小鎮 ▸')));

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
      const a = art.townBuilding(b.id, look.season, 'afternoon'); // 冬天用冬版外觀
      return h('a', { class: 'guide-card', href: b.status === 'open' ? b.route : `#/coming/${b.id}` },
        a ? h('img', { dataset: { src: a.url }, alt: '', loading: 'lazy' }) : null,
        h('span', { class: 'gc-text' }, h('b', null, b.zh, ' ', h('span', { lang: 'ko', class: 'muted small' }, b.ko)), h('span', { class: 'small' }, b.guide || b.desc)));
    })));
  // 展開時才放入圖片網址：收合時只靠 loading=lazy，再次回首頁仍會把看不到的圖全部下載
  const showGuide = () => { gBody.hidden = gCollapsed; if (!gCollapsed) for (const i of gBody.querySelectorAll('img[data-src]')) { i.src = i.dataset.src; i.removeAttribute('data-src'); } };
  showGuide();
  const gToggle = h('button', { class: 'task-toggle', type: 'button', 'aria-expanded': String(!gCollapsed), 'aria-controls': 'guide-body' },
    h('span', { class: 'task-title' }, '第一次來？小鎮怎麼逛'), h('span', { class: 'small accent' }, gCollapsed ? '展開 ▼' : '收合 ▲'));
  gToggle.addEventListener('click', async () => {
    gCollapsed = !gCollapsed; showGuide();
    gToggle.setAttribute('aria-expanded', String(!gCollapsed)); gToggle.lastChild.textContent = gCollapsed ? '展開 ▼' : '收合 ▲';
    await store.saveSettings({ guideCollapsed: gCollapsed });
  });
  const guide = h('section', { class: 'card tasks guide', 'aria-label': '小鎮導覽' }, gToggle, gBody);
  const intro = h('div', { class: 'town-intro' }, todayCard);

  // 手機：今日一篇 → 小鎮入口 → 今日任務 → 快速前往 → 導覽；電腦：小鎮入口在左，今日一篇在右側最上方、導覽在最下方
  const mapCol = h('div', { class: 'town-map-col' }, top, enter);
  const side = h('div', { class: 'town-side' }, h('p', { class: 'muted small today-line' }, `今天是 ${prettyDate(t)}`), taskCard, quick, guide);
  const mql = window.matchMedia ? window.matchMedia('(min-width: 900px)') : null;
  const place = () => { if (mql && mql.matches) side.prepend(intro); else mapCol.insertBefore(intro, enter); };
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
