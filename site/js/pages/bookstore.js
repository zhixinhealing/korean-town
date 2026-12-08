// 書店：所有已發布的每日教材（日期、主題、未讀／閱讀中／已完成篩選）。首頁「今日一篇」與這裡讀的是同一份教材與進度。
import * as art from '../core/art.js';
import { h, pageHeader, emptyState } from '../core/ui.js';
import { listLessons, THEMES, WEEK_PLAN, lessonStatus, STATUS_ZH, taipeiToday } from '../core/content.js';
import * as db from '../core/db.js';
import { prettyDate } from '../core/date.js';

let theme = '', date = '', status = '';

export async function render({ app, query }) {
  const lessons = await listLessons();
  const progress = new Map((await db.all('lessonProgress')).map((p) => [p.lessonId, p]));
  if (query.theme !== undefined) theme = query.theme;
  if (query.status !== undefined) status = query.status;
  const today = taipeiToday();

  const listEl = h('div', { class: 'list' });
  const countEl = h('p', { class: 'muted small', 'aria-live': 'polite' });
  const draw = () => {
    const items = lessons.filter((l) => (!theme || l.theme === theme) && (!date || l.date === date) && (!status || lessonStatus(progress.get(l.id)) === status));
    countEl.textContent = `共 ${items.length} 篇`;
    listEl.replaceChildren(...(items.length ? items.map((l) => {
      const st = lessonStatus(progress.get(l.id));
      return h('a', { class: 'list-item lesson-item', href: `#/lesson/${encodeURIComponent(l.id)}` },
        h('span', { class: 'li-main' },
          h('span', { class: 'li-title', lang: 'ko' }, l.titleKo),
          h('span', { class: 'li-sub' }, [prettyDate(l.date), THEMES[l.theme] || l.theme, l.topic, l.level, l.minutes ? `約 ${l.minutes} 分鐘` : null].filter(Boolean).join('・')),
          h('span', { class: 'li-sub' }, l.titleZh)),
        l.date === today ? h('span', { class: 'chip chip-on' }, '今日') : null,
        h('span', { class: `badge st-${st}` + (st === 'done' ? ' badge-ok' : '') }, STATUS_ZH[st]),
        l.origin === 'user' ? h('span', { class: 'chip' }, '匯入') : null);
    }) : [emptyState('找不到符合條件的教材。')]));
  };

  const dateInput = h('input', { class: 'input', type: 'date', 'aria-label': '依日期搜尋', value: date });
  dateInput.addEventListener('change', () => { date = dateInput.value; draw(); });
  const used = new Set(lessons.map((l) => l.theme));
  const themeSel = h('select', { class: 'select', 'aria-label': '主題分類' }, h('option', { value: '' }, '全部主題'),
    ...Object.entries(THEMES).filter(([k]) => used.has(k)).map(([k, v]) => h('option', { value: k, selected: k === theme }, v)));
  themeSel.addEventListener('change', () => { theme = themeSel.value; draw(); });
  const statusSel = h('select', { class: 'select', 'aria-label': '閱讀狀態' }, h('option', { value: '' }, '全部狀態'),
    ...Object.entries(STATUS_ZH).map(([k, v]) => h('option', { value: k, selected: k === status }, v)));
  statusSel.addEventListener('change', () => { status = statusSel.value; draw(); });

  app.append(
    pageHeader('書店・每日教材', '서점'),
    art.sceneEl('bookstore'),
    h('div', { class: 'filters' }, themeSel, statusSel, dateInput,
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { date = ''; theme = ''; status = ''; dateInput.value = ''; themeSel.value = ''; statusSel.value = ''; draw(); } }, '清除')),
    countEl, listEl,
    h('details', { class: 'note', style: 'margin-top:16px' }, h('summary', null, '每週安排與發布時間'),
      h('p', null, '每天臺灣時間 06:00 發布一篇，約 5～10 分鐘能讀完。'), h('ul', null, ...WEEK_PLAN.slice(1).concat(WEEK_PLAN[0]).map((x) => h('li', null, x))),
      h('p', { class: 'muted small' }, '新聞教材會附上原始來源、事件日期與發布日期，並標示「學習改寫」。')));
  draw();
}
