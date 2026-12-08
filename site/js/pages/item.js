// 單字／文法詳細頁：完整資訊、熟悉程度、複習紀錄、筆記、編輯、刪除。
import { h, svg, pageHeader, toast, confirmDialog, ICON } from '../core/ui.js';
import * as db from '../core/db.js';
import { FAMILIARITY } from '../core/store.js';
import * as srs from '../core/srs.js';
import { deleteItem } from '../core/library.js';
import { speak, ttsAvailable } from '../core/speech.js';
import { THEMES } from '../core/content.js';

// 學習來源：每日教材連回教材；歌曲與影片連回原曲的時間點
const srcClock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function srcEl(s) {
  if (s.type === 'lesson') return h('p', { style: 'margin:0' }, h('a', { href: `#/lesson/${encodeURIComponent(s.id)}` }, s.title));
  if (s.type === 'song' || s.type === 'video') {
    const href = `#/media/${encodeURIComponent(s.id)}${s.t !== undefined && s.t !== null ? `?t=${s.t}` : ''}`;
    return h('p', { style: 'margin:0' }, h('a', { class: 'src-link', href }, `${s.type === 'song' ? '♪' : '▶'} ${s.title}${s.t !== undefined && s.t !== null ? `（${srcClock(s.t)}）` : ''}`), ' ', h('a', { class: 'btn btn-soft btn-sm', href }, '回原曲聽'));
  }
  return h('p', { style: 'margin:0' }, s.title);
}

export async function render({ app, params }) {
  const isVocab = location.hash.startsWith('#/word/');
  const store = isVocab ? 'vocab' : 'grammar';
  const it = await db.get(store, params.id);
  const back = isVocab ? '#/library' : '#/library?tab=grammar';
  if (!it) { app.append(pageHeader('找不到項目', null, back), h('p', null, '這個項目可能已被刪除。')); return; }
  const r = await db.get('srs', `${store}:${it.id}`);
  const title = isVocab ? it.lemma : it.form;
  const say = (t) => ttsAvailable() ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': '朗讀', onclick: () => speak(t) }, svg(ICON.speaker)) : null;
  const row = (label, val) => (val && (!Array.isArray(val) || val.length)) ? [h('dt', null, label), h('dd', null, val)] : null;

  // 熟悉程度
  const famRow = h('div', { class: 'fam-row', role: 'group', 'aria-label': '熟悉程度' });
  const drawFam = () => famRow.replaceChildren(...FAMILIARITY.map((f, i) => {
    const b = h('button', { type: 'button', class: 'chip' + ((it.familiarity ?? 0) === i ? ' chip-on' : ''), 'aria-pressed': String((it.familiarity ?? 0) === i), style: 'min-height:40px;border:0;cursor:pointer' }, f);
    b.addEventListener('click', async () => {
      it.familiarity = i; await db.put(store, it);
      if (i > 0) await srs.ensure(store, it.id);
      drawFam(); toast(`已標記為「${f}」`);
    });
    return b;
  }));
  drawFam();

  const star = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'aria-pressed': String(!!it.starred) }, it.starred ? '★ 已收藏' : '☆ 收藏');
  star.addEventListener('click', async () => { it.starred = !it.starred; await db.put(store, it); star.textContent = it.starred ? '★ 已收藏' : '☆ 收藏'; star.setAttribute('aria-pressed', String(it.starred)); });
  const notes = h('textarea', { class: 'textarea', 'aria-label': '個人筆記' });
  notes.value = it.notes || '';
  notes.addEventListener('change', async () => { it.notes = notes.value; await db.put(store, it); toast('已儲存筆記'); });

  const total = r ? r.correct + r.wrong : 0;
  const dl = isVocab ? h('dl', { class: 'word-dl' },
    row('中文意思', h('div', null, ...it.senses.map((s) => h('p', { style: 'margin:0' }, s.meaning, s.pos ? h('span', { class: 'chip', style: 'margin-left:6px' }, s.pos) : null)))),
    row('實際發音', it.pronunciation ? h('span', { lang: 'ko' }, it.pronunciation) : null),
    row('音變', it.soundChange),
    row('常用搭配', it.collocations.length ? h('span', { lang: 'ko' }, it.collocations.join('、')) : null),
    row('活用', it.conjugations.length ? h('span', { lang: 'ko' }, it.conjugations.join('、')) : null),
    row('例句', it.examples.length ? h('div', null, ...it.examples.map((e) => h('p', { style: 'margin:0 0 6px' }, h('span', { lang: 'ko' }, e.ko), ' ', say(e.ko), h('br'), h('span', { class: 'muted' }, e.zh || ''), e.label ? h('span', { class: 'chip', style: 'margin-left:6px' }, e.label) : null))) : null),
    row('主題', (it.themes || []).map((t) => THEMES[t] || t).join('、')),
    row('學習來源', (it.sources || []).length ? h('div', null, ...it.sources.map(srcEl)) : '自行新增'),
    row('新增日期', it.addedDate))
    : h('dl', { class: 'word-dl' },
      row('中文意思', [it.meaning, ...(it.altMeanings || [])].join('；')),
      row('接續方式', it.attach), row('收尾音變化', it.batchim), row('使用情境', it.usage),
      row('例句', it.examples.length ? h('div', null, ...it.examples.map((e) => h('p', { style: 'margin:0 0 6px' }, h('span', { lang: 'ko' }, e.ko), ' ', say(e.ko), h('br'), h('span', { class: 'muted' }, e.zh || '')))) : null),
      row('相似文法', it.similar.length ? h('div', null, ...it.similar.map((s) => h('p', { style: 'margin:0 0 4px' }, h('strong', { lang: 'ko' }, s.form), '：', s.diff))) : null),
      row('常見錯誤', it.mistakes.length ? h('ul', null, ...it.mistakes.map((m) => h('li', null, m))) : null),
      row('原始學習來源', (it.sources || []).length ? h('div', null, ...it.sources.map(srcEl)) : '自行新增'),
      row('新增日期', it.addedDate));

  const del = h('button', { class: 'btn btn-ghost', type: 'button' }, '刪除');
  del.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: `刪除「${title}」？`, message: '刪除後，這個項目的複習排程也會一併刪除。可以到「我的 › 資料備份」用還原點復原。', confirmText: '刪除', danger: true }))) return;
    await deleteItem(store, it.id);
    toast('已刪除');
    location.hash = back;
  });

  app.append(pageHeader(isVocab ? '單字' : '文法', isVocab ? '단어' : '문법', back),
    h('div', { class: 'card' },
      h('div', { class: 'row gap' }, h('h2', { lang: 'ko', style: 'font-size:28px;margin:0' }, title), say(title), h('span', { class: 'grow' }), star),
      h('h3', null, isVocab ? '熟悉程度' : '掌握程度'), famRow,
      h('p', { class: 'muted small' }, r ? `複習 ${r.reps} 次・正確率 ${total ? Math.round((r.correct / total) * 100) + '%' : '—'}・下次複習 ${r.due}` : '尚未加入複習排程（標記為「不熟悉」以上就會開始安排複習）'),
      dl),
    h('div', { class: 'card' }, h('h2', null, '個人筆記'), notes),
    h('div', { class: 'row gap', style: 'margin-top:14px' },
      h('a', { class: 'btn btn-soft', href: `#/edit/${store}/${encodeURIComponent(it.id)}` }, '編輯'), del));
}
