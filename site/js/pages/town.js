// 小鎮首頁：可點選建築的像素小鎮地圖、小狐狸問候、今日任務、快速前往。
import { h, svg, ensureCss, confirmDialog, ICON } from '../core/ui.js';
import { fetchJSON, getIndex } from '../core/content.js';
import { foxSvg } from '../core/fox.js';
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
  return null;
}

export async function render({ app }) {
  ensureCss('css/town.css');
  const [town, greetings, settings, idx] = await Promise.all([
    fetchJSON('town.json'), fetchJSON('greetings.json'), store.getSettings(), getIndex()
  ]);
  const W = town.base.width, H = town.base.height;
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
        map.className = `map t-${period}`;
        drawSeg(k);
        drawBubble();
      });
      return b;
    }));
  };
  drawSeg(settings.timeMode);
  timeBar.append(seg);

  // ---- 地圖 ----
  map.append(h('img', { class: 'scene', src: 'assets/town/scene.svg', alt: '', width: W, height: H, decoding: 'async' }));
  map.append(h('div', { class: 'tint', 'aria-hidden': 'true' }));
  for (const [x, y] of town.glows) map.append(h('div', { class: 'glow', 'aria-hidden': 'true', style: `left:${pct(x + 4, W)};top:${pct(y + 3, H)}` }));

  for (const b of town.buildings) {
    const open = b.status === 'open';
    const href = open ? b.route : `#/coming/${b.id}`;
    const sprite = h('span', { class: 'sprite' },
      h('img', { src: `assets/town/${b.id}.svg`, alt: '', width: b.w, height: b.h, loading: 'lazy', decoding: 'async' }));
    if (!open) sprite.append(h('img', { class: 'sign ' + (b.h > 120 ? 'sign-big' : ''), src: 'assets/town/sign.svg', alt: '', width: 32, height: 32 }));
    const label = h('span', { class: 'nm', style: b.featured ? `border-color:${b.featured};box-shadow:0 2px 0 ${b.featured}` : null },
      buildingIcon(b.icon), b.icon ? ' ' : null, h('span', { lang: 'ko', class: 'nm-ko' }, b.ko), ' ', b.zh);
    map.append(h('a', {
      class: 'bd' + (open ? '' : ' soon'), href,
      style: `left:${pct(b.x, W)};top:${pct(b.y, H)};width:${pct(b.w, W)}`,
      'aria-label': `${b.ko} ${b.zh}：${b.desc}${open ? '' : '（施工中，即將開放）'}`
    }, sprite, label, open ? null : h('span', { class: 'soon-tag' }, '施工中・即將開放')));
  }

  // 小狐狸與問候
  const foxEl = h('div', { class: 'map-fox', style: `left:${pct(town.fox.x, W)};top:${pct(town.fox.y, H)};width:${pct(town.fox.w, W)}` });
  const bubble = h('div', { class: 'bubble', style: `left:${pct(town.bubble.x, W)};top:${pct(town.bubble.y, H)};width:${pct(town.bubble.w, W)}` });
  const wd = await store.weekDays();
  const drawBubble = () => {
    const g = pickGreeting(greetings.items, period);
    const mood = period === 'night' ? 'sleepy' : wd >= 3 ? 'cheer' : g.mood;
    foxEl.replaceChildren(svg(foxSvg(mood, 56)));
    bubble.replaceChildren(h('p', { class: 'bubble-ko', lang: 'ko' }, g.ko), h('p', { class: 'bubble-zh' }, g.zh));
  };
  drawBubble();
  map.append(foxEl, bubble);

  // ---- 今日任務 ----
  const t = today();
  const lessons = idx.lessons || [];
  const progress = new Map((await db.all('lessonProgress')).map((p) => [p.lessonId, p]));
  const todayLesson = lessons.find((l) => l.date === t) || lessons.filter((l) => !(progress.get(l.id) || {}).done).sort((a, b) => b.date.localeCompare(a.date))[0] || lessons[0];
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
      h('a', { class: 'quick-btn soon', href: '#/coming/records' }, '聽歌學韓文', h('span', { class: 'sr-only' }, '（開發中）'))));

  app.append(h('div', { class: 'town' },
    h('div', { class: 'town-map-col' }, top, timeBar, map),
    h('div', { class: 'town-side' }, h('p', { class: 'muted small today-line' }, `今天是 ${prettyDate(t)}`), taskCard, quick)));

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
}
