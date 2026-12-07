// 錯題本：依來源分類，重新練習連續答對兩次即標記為已解決
import { h, pageHeader, clear, emptyState, confirmDialog, toast } from '../core/ui.js';
import * as db from '../core/db.js';
import * as lib from '../core/library.js';
import * as store from '../core/store.js';
import { runQuiz, correctText } from '../core/quiz.js';

const SOURCES = { '': '全部', lesson: '每日教材', song: '歌曲', video: '影音', adventure: '闖關', talk: '會話', placement: '程度測試', weekly: '每週測驗' };

export async function render({ app, query }) {
  await store.setLast('#/mistakes', '自習室・錯題本');
  let filter = SOURCES[query.source] ? query.source : '';
  let showResolved = false;
  const listEl = h('div', { class: 'list' });
  const tabs = h('div', { class: 'tabs', role: 'tablist', style: 'overflow-x:auto' });
  const practiceBox = h('div');

  const load = async () => (await db.all('mistakes')).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  let all = await load();

  const draw = () => {
    tabs.replaceChildren(...Object.entries(SOURCES).map(([k, v]) => {
      const n = all.filter((m) => m.status === 'open' && (!k || m.source === k)).length;
      const b = h('button', { type: 'button', role: 'tab', class: filter === k ? 'on' : '', 'aria-selected': String(filter === k), style: 'white-space:nowrap' }, `${v} ${n}`);
      b.addEventListener('click', () => { filter = k; draw(); });
      return b;
    }));
    const items = all.filter((m) => (!filter || m.source === filter) && (showResolved || m.status === 'open'));
    listEl.replaceChildren(...(items.length ? items.map((m) => h('div', { class: 'list-item' },
      h('span', { class: 'li-main' },
        h('span', { class: 'li-title' }, m.q.prompt.split('\n')[0]),
        h('span', { class: 'li-sub' }, `${m.sourceLabel || SOURCES[m.source]}・答錯 ${m.wrongCount} 次・正確答案：`, h('span', { lang: 'ko' }, correctText(m.q)))),
      m.status === 'resolved' ? h('span', { class: 'badge badge-ok' }, '已解決') : h('span', { class: 'chip' }, m.category || ''),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'aria-label': '刪除這題', onclick: async () => {
        if (!(await confirmDialog({ title: '從錯題本刪除這一題？', confirmText: '刪除', danger: true }))) return;
        await db.del('mistakes', m.id); all = await load(); draw();
      } }, '刪除'))) : [emptyState(showResolved ? '沒有錯題。' : '目前沒有待練習的錯題，太棒了！')]));
  };

  const practiceBtn = h('button', { class: 'btn btn-primary', type: 'button' }, '重新練習錯題');
  practiceBtn.addEventListener('click', () => {
    const qs = all.filter((m) => m.status === 'open' && (!filter || m.source === filter)).slice(0, 15);
    if (!qs.length) { toast('目前沒有待練習的錯題'); return; }
    listEl.hidden = true; tabs.hidden = true; practiceBtn.hidden = true;
    runQuiz(practiceBox, qs.map((m) => ({ ...m.q, _mid: m.id, _label: m.sourceLabel })), {
      label: (q) => q._label,
      onAnswer: async (q, ok, given) => {
        if (ok) await lib.mistakeCorrect(q._mid);
        else { const m = await db.get('mistakes', q._mid); if (m) await lib.addMistake({ source: m.source, sourceId: m.sourceId, sourceLabel: m.sourceLabel, category: m.category, q: m.q, given }); }
      },
      onFinish: async (res) => {
        const right = res.filter((r) => r.correct).length;
        await store.touchActivity('mistakes');
        await store.grant('quizRetry', new Date().toISOString().slice(0, 13));
        all = await load();
        clear(practiceBox).append(h('div', { class: 'card', style: 'text-align:center' },
          h('h2', null, '錯題練習完成'), h('p', { class: 'result-big' }, `${right} / ${res.length}`),
          h('p', { class: 'muted small' }, '同一題連續答對兩次，就會標記為「已解決」。'),
          h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { clear(practiceBox); listEl.hidden = false; tabs.hidden = false; practiceBtn.hidden = false; draw(); } }, '回錯題本')));
      }
    });
  });

  const resolvedToggle = h('label', { class: 'row gap small muted' }, h('input', { type: 'checkbox', onchange: (e) => { showResolved = e.target.checked; draw(); } }), '顯示已解決的題目');
  app.append(pageHeader('錯題本', '오답 노트', '#/study'), tabs, h('div', { class: 'row gap', style: 'margin-bottom:12px' }, practiceBtn, h('span', { class: 'grow' }), resolvedToggle), practiceBox, listEl);
  draw();
}
