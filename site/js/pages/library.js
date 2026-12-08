// 圖書館：單字庫與文法庫（搜尋、篩選、匯出、新增）
import * as art from '../core/art.js';
import { h, pageHeader, emptyState, download } from '../core/ui.js';
import * as db from '../core/db.js';
import { FAMILIARITY, setLast } from '../core/store.js';
import { THEMES } from '../core/content.js';
import { vocabCsv, grammarJson } from '../core/backup.js';
import { today } from '../core/date.js';

export async function render({ app, query }) {
  let tab = query.tab === 'grammar' ? 'grammar' : 'vocab';
  await setLast(`#/library${tab === 'grammar' ? '?tab=grammar' : ''}`, tab === 'grammar' ? '圖書館・文法庫' : '圖書館・單字庫');
  const srsMap = new Map((await db.all('srs')).map((r) => [r.id, r]));
  const data = { vocab: await db.all('vocab'), grammar: await db.all('grammar') };
  let q = '', fam = '', src = '', theme = '', starOnly = false;

  const tabs = h('div', { class: 'tabs', role: 'tablist' });
  const listEl = h('div', { class: 'list' });
  const countEl = h('p', { class: 'muted small' });
  const search = h('input', { class: 'input', type: 'search', placeholder: '搜尋韓文或中文…', 'aria-label': '搜尋' });
  search.addEventListener('input', () => { q = search.value.trim().toLowerCase(); draw(); });
  const famSel = h('select', { class: 'select', 'aria-label': '熟悉程度' }, h('option', { value: '' }, '全部熟悉程度'), ...FAMILIARITY.map((f, i) => h('option', { value: String(i) }, f)));
  famSel.addEventListener('change', () => { fam = famSel.value; draw(); });
  const srcSel = h('select', { class: 'select', 'aria-label': '來源' }, h('option', { value: '' }, '全部來源'),
    ...[['lesson', '每日教材'], ['song', '歌曲'], ['video', '影音'], ['manual', '自行新增']].map(([k, v]) => h('option', { value: k }, v)));
  srcSel.addEventListener('change', () => { src = srcSel.value; draw(); });
  const themeSel = h('select', { class: 'select', 'aria-label': '主題' }, h('option', { value: '' }, '全部主題'), ...Object.entries(THEMES).map(([k, v]) => h('option', { value: k }, v)));
  themeSel.addEventListener('change', () => { theme = themeSel.value; draw(); });

  const drawTabs = () => {
    tabs.replaceChildren(...[['vocab', `單字庫（${data.vocab.length}）`], ['grammar', `文法庫（${data.grammar.length}）`]].map(([k, label]) => {
      const b = h('button', { type: 'button', role: 'tab', class: tab === k ? 'on' : '', 'aria-selected': String(tab === k) }, label);
      b.addEventListener('click', () => { tab = k; history.replaceState(null, '', `#/library${k === 'grammar' ? '?tab=grammar' : ''}`); drawTabs(); draw(); });
      return b;
    }));
    themeSel.hidden = tab !== 'vocab';
  };

  const draw = () => {
    const items = data[tab].filter((it) => {
      const text = tab === 'vocab' ? [it.lemma, ...it.senses.map((s) => s.meaning)].join(' ') : [it.form, it.meaning].join(' ');
      if (q && !text.toLowerCase().includes(q)) return false;
      if (fam !== '' && String(it.familiarity ?? 0) !== fam) return false;
      if (src && !(it.sources || []).some((s) => s.type === src) && !(src === 'manual' && !(it.sources || []).length)) return false;
      if (theme && tab === 'vocab' && !(it.themes || []).includes(theme)) return false;
      if (starOnly && !it.starred) return false;
      return true;
    }).sort((a, b) => (b.addedDate || '').localeCompare(a.addedDate || '') || (a.lemma || a.form).localeCompare(b.lemma || b.form, 'ko'));
    countEl.textContent = `共 ${items.length} 筆`;
    listEl.replaceChildren(...(items.length ? items.map((it) => {
      const r = srsMap.get(`${tab}:${it.id}`);
      const f = it.familiarity ?? 0;
      return h('a', { class: 'list-item', href: `#/${tab === 'vocab' ? 'word' : 'grammar'}/${encodeURIComponent(it.id)}` },
        h('span', { class: 'li-main' },
          h('span', { class: 'li-title', lang: 'ko' }, it.starred ? '★ ' : '', tab === 'vocab' ? it.lemma : it.form),
          h('span', { class: 'li-sub' }, tab === 'vocab' ? it.senses.map((s) => s.meaning).join('；') : it.meaning, ...(it.sources || []).filter((s) => s.type === 'song' || s.type === 'video').slice(0, 1).map((s) => h('span', { class: 'src-chip' }, ` ・♪ ${s.title.replace(/^(歌曲|影片)：/, '')}`)))),
        r ? h('span', { class: 'chip' }, r.due <= today() ? '待複習' : `下次 ${r.due.slice(5)}`) : null,
        h('span', { class: `badge badge-fam-${f}` }, FAMILIARITY[f]));
    }) : [emptyState(data[tab].length ? '沒有符合條件的項目。' : (tab === 'vocab' ? '單字庫還是空的。讀完一篇每日教材，單字就會自動收進來。' : '文法庫還是空的。完成每日教材的文法練習後會自動收進來。'),
      h('a', { class: 'btn btn-primary', href: '#/bookstore' }, '去書店看教材'))]));
  };

  const exportBtn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '匯出');
  exportBtn.addEventListener('click', async () => {
    if (tab === 'vocab') download(`單字庫-${today()}.csv`, await vocabCsv(), 'text/csv');
    else download(`文法庫-${today()}.json`, JSON.stringify(await grammarJson(), null, 2));
  });

  drawTabs();
  app.append(
    pageHeader('圖書館', '도서관'),
    art.sceneEl('library'),
    tabs,
    h('div', { class: 'stack' }, search,
      h('div', { class: 'row gap' }, h('div', { class: 'grow' }, famSel), h('div', { class: 'grow' }, srcSel), h('div', { class: 'grow' }, themeSel)),
      h('label', { class: 'row gap small' }, h('input', { type: 'checkbox', onchange: (e) => { starOnly = e.target.checked; draw(); } }), '只看收藏'),
      h('div', { class: 'row gap' }, countEl, h('span', { class: 'grow' }),
        h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: () => { location.hash = `#/edit/${tab}/new`; } }, '＋ 新增'),
        exportBtn),
      listEl));
  draw();
}
