// 歌曲介紹頁：這首能學什麼（每段的單字與文法，點一下從那個時間點開始聽）、開始聽、加入我的歌單。
import { h, pageHeader, toast, ensureCss, emptyState } from '../core/ui.js';
import * as M from '../core/media.js';
import { thumbUrl } from '../core/youtube.js';

const SUBS = { official: '有官方韓文字幕', auto: '只有自動字幕', inVideo: '歌詞影片' };

export async function render({ app, params }) {
  ensureCss('css/media.css');
  const m = await M.getMedia(params.id);
  if (!m) { app.append(pageHeader('找不到這首歌', null, '#/records'), emptyState('這首歌可能已被刪除。')); return; }
  const p = await M.getProgress(m.id);
  const t = M.teaches(m);
  const play = (sec) => `#/media/${encodeURIComponent(m.id)}${sec ? `?t=${sec}` : ''}`;

  const listBox = h('div', { class: 'stack', hidden: true });
  const drawLists = async () => {
    const lists = await M.getLists();
    const nameIn = h('input', { class: 'input', placeholder: '新歌單名稱，例如：通勤聽', 'aria-label': '新歌單名稱', maxlength: '20' });
    const mk = h('button', { class: 'btn btn-soft btn-sm', type: 'button' }, '建立並加入');
    mk.addEventListener('click', async () => { const l = await M.createList(nameIn.value); await M.toggleInList(l.id, m.id); toast(`已加入「${l.name}」`); drawLists(); });
    listBox.replaceChildren(h('div', { class: 'row gap wrap' }, ...(lists.length ? lists.map((l) => {
      const b = h('button', { class: 'chip-btn' + (l.songs.includes(m.id) ? ' on' : ''), type: 'button', 'aria-pressed': String(l.songs.includes(m.id)) }, l.name);
      b.addEventListener('click', async () => { const on = await M.toggleInList(l.id, m.id); toast(on ? `已加入「${l.name}」` : `已從「${l.name}」移出`); drawLists(); });
      return b;
    }) : [h('span', { class: 'muted small' }, '還沒有歌單，先建一個吧。')])), h('div', { class: 'row gap' }, h('div', { class: 'grow' }, nameIn), mk));
  };
  const addBtn = h('button', { class: 'btn btn-ghost', type: 'button' }, '＋ 加入我的歌單');
  addBtn.addEventListener('click', async () => { listBox.hidden = !listBox.hidden; if (!listBox.hidden) await drawLists(); });

  app.append(...[pageHeader(m.title.ko, [m.title.alt, m.artist].filter(Boolean).join('・'), '#/records'),
    h('div', { class: 'song-hero' },
      m.youtubeId ? h('img', { src: thumbUrl(m.youtubeId), alt: '' }) : h('div', { class: 'song-cover-empty big' }, '♪'),
      h('div', { class: 'stack' },
        m.intro ? h('p', null, m.intro) : null,
        h('div', { class: 'row gap wrap' }, ...[m.difficulty ? `難度：${m.difficulty}` : null, M.SONG_GROUPS[m.group] || m.category, SUBS[m.subs], m.segments.length ? `${m.segments.length} 段學習重點` : '還沒有學習卡', p.completed ? '已完成' : null].filter(Boolean).map((x) => h('span', { class: 'chip' }, x))),
        h('div', { class: 'row gap' }, h('a', { class: 'btn btn-primary', href: play(0) }, '▶ 開始聽（從 0:00 播到最後）'), addBtn),
        listBox)),
    m.segments.length ? h('section', { class: 'card' },
      h('h2', null, `這首歌能學什麼（單字 ${t.words.length}・文法 ${t.grammar.length}）`),
      h('p', { class: 'muted small' }, '點任何一段，就從那個時間點開始聽。'),
      ...m.segments.map((s, i) => h('a', { class: 'learn-row', href: play(s.start) },
        h('span', { class: 'seg-n' }, String(i + 1)),
        h('span', { class: 'grow' }, h('b', null, s.focus || s.label || `第 ${i + 1} 段`), h('br'),
          h('span', { lang: 'ko' }, (s.words || []).map((w) => w.lemma).join('、')), (s.grammar || []).length ? h('span', { class: 'muted' }, `　文法：${s.grammar.map((g) => g.form).join('、')}`) : null),
        h('span', { class: 'seg-t' }, `▶ ${M.fmtClock(s.start)}`)))) :
      h('div', { class: 'card' }, h('p', null, '這首還沒有學習卡，但已經可以聽整首。'), h('a', { class: 'btn btn-soft btn-sm', href: `#/media-edit/${encodeURIComponent(m.id)}` }, '用時間軸編輯器加入單字和文法')),
    m.source && m.source.lyrics === 'none' ? h('p', { class: 'note' }, '網站不放歌詞；歌詞請看 MV 的字幕。這裡的例句、單字與文法解說都是自編的學習內容。') : null].filter(Boolean));
}
