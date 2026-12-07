// 書店：每日教材清單（歷史紀錄、日期搜尋、主題分類）
import * as art from '../core/art.js';
import { h, pageHeader, emptyState } from '../core/ui.js';
import { listLessons, THEMES } from '../core/content.js';
import * as db from '../core/db.js';
import { prettyDate } from '../core/date.js';

export async function render({ app, query }) {
  const lessons = await listLessons();
  const progress = new Map((await db.all('lessonProgress')).map((p) => [p.lessonId, p]));
  let theme = query.theme || '';
  let date = '';

  const listEl = h('div', { class: 'list' });
  const draw = () => {
    const items = lessons.filter((l) => (!theme || l.theme === theme) && (!date || l.date === date));
    listEl.replaceChildren(...(items.length ? items.map((l) => {
      const p = progress.get(l.id) || {};
      return h('a', { class: 'list-item', href: `#/lesson/${encodeURIComponent(l.id)}` },
        h('span', { class: 'li-main' },
          h('span', { class: 'li-title', lang: 'ko' }, l.titleKo),
          h('span', { class: 'li-sub' }, `${prettyDate(l.date)}・${THEMES[l.theme] || l.theme}・${l.titleZh}`)),
        p.done ? h('span', { class: 'badge badge-ok' }, '已讀') : null,
        l.origin === 'user' ? h('span', { class: 'chip' }, '匯入') : null);
    }) : [emptyState('找不到符合條件的教材。')]));
  };

  const dateInput = h('input', { class: 'input', type: 'date', 'aria-label': '依日期搜尋' });
  dateInput.addEventListener('change', () => { date = dateInput.value; draw(); });
  const themeSel = h('select', { class: 'select', 'aria-label': '主題分類' },
    h('option', { value: '' }, '全部主題'),
    ...Object.entries(THEMES).map(([k, v]) => h('option', { value: k, selected: k === theme }, v)));
  themeSel.addEventListener('change', () => { theme = themeSel.value; draw(); });

  app.append(
    pageHeader('書店・每日教材', '서점'),
    art.interiorBanner('bookstore'),
    h('div', { class: 'row gap', style: 'margin-bottom:12px' },
      h('div', { class: 'grow' }, themeSel), h('div', { class: 'grow' }, dateInput),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { date = ''; theme = ''; dateInput.value = ''; themeSel.value = ''; draw(); } }, '清除')),
    listEl,
    h('p', { class: 'note', style: 'margin-top:16px' }, '每週主題：一 日常生活、二 韓國文化、三 心理與自我成長、四 旅遊與美食、五 韓國時事、六 興趣與生活風格、日 每週總複習。新增教材請到「我的 › 網站管理」匯入 JSON。'));
  draw();
}
