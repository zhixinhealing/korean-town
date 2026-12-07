// 更新紀錄與未來開發清單（內容來自 content/changelog.json）
import { h, pageHeader } from '../core/ui.js';
import { fetchJSON } from '../core/content.js';

export async function render({ app }) {
  const c = await fetchJSON('changelog.json');
  const sec = (title, arr) => arr && arr.length ? [h('h3', null, title), h('ul', null, ...arr.map((x) => h('li', null, x)))] : null;
  app.append(pageHeader('更新紀錄', '업데이트', '#/me'),
    ...c.versions.map((v) => h('div', { class: 'card' },
      h('h2', null, `v${v.version}`, h('span', { class: 'muted small', style: 'font-weight:400' }, `　${v.date}`)),
      v.summary ? h('p', null, v.summary) : null,
      sec('新增功能', v.added), sec('調整功能', v.changed), sec('修正問題', v.fixed))),
    h('h2', { class: 'section-title' }, '未來開發清單'),
    ...c.roadmap.map((r) => h('div', { class: 'card' }, h('h2', null, r.version, '　', h('span', { class: 'muted small', style: 'font-weight:400' }, r.title)), h('ul', null, ...r.items.map((x) => h('li', null, x))))));
}
