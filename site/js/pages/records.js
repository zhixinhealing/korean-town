// 唱片行（歌曲）與電影院（影片）。
// 唱片行：新進歌曲／所有歌曲／我的歌單、搜尋（歌名、歌手、程度、韓文單字）、繼續聽、練習紀錄；新增與匯入放在次要入口。
import { h, pageHeader, emptyState, toast, download, pickFile, readFileText, ensureCss } from '../core/ui.js';
import * as art from '../core/art.js';
import * as M from '../core/media.js';
import { setLast } from '../core/store.js';
import { thumbUrl, parseYouTubeId } from '../core/youtube.js';
import { today } from '../core/date.js';
import { todayPick } from '../core/content.js';

let tab = 'new', q = '', diff = '', group = '', listSel = ''; // 這次開網站時記住

export async function render({ app, query = {} }) {
  ensureCss('css/media.css');
  const isVideo = location.hash.startsWith('#/cinema');
  const type = isVideo ? 'video' : 'song';
  const T = isVideo ? { zh: '電影院', ko: '영화관', item: '影片', id: 'cinema' } : { zh: '唱片行', ko: '음반 가게', item: '歌曲', id: 'records' };
  await setLast(`#/${T.id}`, `${T.zh}・${isVideo ? '影片' : '聽歌學韓文'}`);
  if (query.tab) tab = query.tab;
  let all = isVideo ? await M.listMedia('video') : await M.listSongs();
  const prog = new Map();
  for (const m of all) prog.set(m.id, await M.getProgress(m.id));
  let lists = isVideo ? [] : await M.getLists();
  // 週六的歌曲教材是「今日推薦」；其他天照樣自由選歌，閱讀教材與聽歌的進度分開保存
  const pick = isVideo ? null : await todayPick().catch(() => null);
  const rec = pick && pick.isToday && pick.lesson.theme === 'song' && pick.lesson.songId ? pick.lesson : null;
  const recSong = rec ? all.find((m) => m.id === rec.songId) : null;

  // ---- 歌卡：能學什麼＋開始聽 ----
  const card = (m, compact = false) => {
    const p = prog.get(m.id) || {};
    const t = M.teaches(m);
    const yid = m.youtubeId || parseYouTubeId(m.youtube);
    const cover = m.cover || thumbUrl(yid);
    const n = m.segments.length, seen = (p.seen || []).length;
    return h('article', { class: 'song-card' + (compact ? ' compact' : '') },
      h('a', { class: 'song-cover', href: `#/song/${encodeURIComponent(m.id)}`, 'aria-label': `${m.title.ko} 的歌曲介紹` },
        cover ? h('img', { src: cover, alt: '', loading: 'lazy' }) : h('span', { class: 'song-cover-empty', 'aria-hidden': 'true' }, isVideo ? '▶' : '♪'),
        recSong && recSong.id === m.id ? h('span', { class: 'song-badge rec-badge' }, '今日推薦') : m.builtin && !isVideo ? h('span', { class: 'song-badge' }, '有教材') : null),
      h('div', { class: 'song-meta' },
        h('a', { class: 'song-title', lang: 'ko', href: `#/song/${encodeURIComponent(m.id)}` }, m.title.ko || '（未命名）'),
        h('span', { class: 'song-artist' }, [m.artist, m.difficulty].filter(Boolean).join('・')),
        n ? h('p', { class: 'song-learn' }, h('b', null, '能學：'), h('span', { lang: 'ko' }, t.short.join('、')), t.words.length + t.grammar.length > t.short.length ? ' …' : '')
          : h('p', { class: 'song-learn muted' }, '還沒有學習卡，可以先聽整首'),
        h('div', { class: 'row gap song-actions' },
          h('a', { class: 'btn btn-primary btn-sm', href: `#/media/${encodeURIComponent(m.id)}` }, '▶ 開始聽'),
          p.completed ? h('span', { class: 'badge badge-ok' }, '已完成') : seen && n ? h('span', { class: 'muted small' }, `教材卡 ${seen}/${n}`) : null)));
  };

  const body = h('div', { class: 'stack' });
  const tabsEl = h('div', { class: 'seg-tabs', role: 'tablist', 'aria-label': '歌曲分類' });

  // 繼續聽 & 練習紀錄
  const played = all.filter((m) => (prog.get(m.id) || {}).lastAt).sort((a, b) => prog.get(b.id).lastAt.localeCompare(prog.get(a.id).lastAt));
  const continueEl = played.length ? h('a', { class: 'card continue-card', href: `#/media/${encodeURIComponent(played[0].id)}${prog.get(played[0].id).lastTime ? `?t=${prog.get(played[0].id).lastTime}` : ''}` },
    played[0].youtubeId ? h('img', { src: thumbUrl(played[0].youtubeId), alt: '', loading: 'lazy' }) : null,
    h('span', { class: 'grow' }, h('b', null, '繼續聽：'), h('span', { lang: 'ko' }, played[0].title.ko), h('br'),
      h('span', { class: 'muted small' }, `${played[0].artist || ''}${prog.get(played[0].id).lastTime ? `・從 ${M.fmtClock(prog.get(played[0].id).lastTime)} 繼續` : ''}`)), h('span', { class: 'btn btn-primary btn-sm' }, '▶')) : null;

  const searchIn = h('input', { class: 'input', type: 'search', placeholder: isVideo ? '搜尋影片名稱、頻道或單字…' : '搜尋歌名、歌手、程度或韓文單字…', 'aria-label': '搜尋', value: q });
  const diffSel = h('select', { class: 'select', 'aria-label': '程度' }, h('option', { value: '' }, '全部程度'), ...M.DIFFICULTY.map((c) => h('option', { value: c, selected: c === diff }, c)));
  const groupSel = h('select', { class: 'select', 'aria-label': '類型' }, h('option', { value: '' }, '全部類型'), ...Object.entries(M.SONG_GROUPS).map(([k, v]) => h('option', { value: k, selected: k === group }, v)), h('option', { value: 'mine', selected: group === 'mine' }, '我新增的'));
  const resultEl = h('div', { class: 'song-grid' });
  const drawResults = () => {
    const shown = all.filter((m) => M.matchSong(m, q) && (!diff || m.difficulty === diff) && (!group || (group === 'mine' ? !m.builtin : m.group === group)));
    resultEl.replaceChildren(...(shown.length ? shown.map((m) => card(m)) : [emptyState(all.length ? `找不到符合的${T.item}。試試別的關鍵字，例如歌手名或一個韓文單字。` : `還沒有${T.item}。打開下面的「管理」新增。`)]));
  };
  searchIn.addEventListener('input', () => { q = searchIn.value.trim(); drawResults(); });
  diffSel.addEventListener('change', () => { diff = diffSel.value; drawResults(); });
  groupSel.addEventListener('change', () => { group = groupSel.value; drawResults(); });

  const views = {
    new: () => {
      const fresh = [...all].sort((a, b) => Number(!!b.builtin) - Number(!!a.builtin) || (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 10);
      return [h('p', { class: 'muted small' }, isVideo ? '最近加入的影片。' : '每首都配好 5 段自編單字與文法重點，按「▶ 開始聽」就從頭播到 MV 結束。'),
        h('div', { class: 'song-grid' }, ...(fresh.length ? fresh.map((m) => card(m)) : [emptyState(`還沒有${T.item}。`)]))];
    },
    all: () => { drawResults(); return [searchIn, h('div', { class: 'row gap' }, h('div', { class: 'grow' }, diffSel), isVideo ? null : h('div', { class: 'grow' }, groupSel)), resultEl]; },
    lists: () => {
      const nameIn = h('input', { class: 'input', placeholder: '新歌單名稱，例如：通勤聽', 'aria-label': '新歌單名稱', maxlength: '20' });
      const mk = h('button', { class: 'btn btn-soft btn-sm', type: 'button' }, '建立歌單');
      mk.addEventListener('click', async () => { const l = await M.createList(nameIn.value); lists = await M.getLists(); listSel = l.id; toast(`已建立「${l.name}」`); drawTab(); });
      const cur = lists.find((l) => l.id === listSel) || lists[0];
      const chips = h('div', { class: 'row gap wrap' }, ...lists.map((l) => h('button', { class: 'chip-btn' + (cur && l.id === cur.id ? ' on' : ''), type: 'button', 'aria-pressed': String(!!cur && l.id === cur.id), onclick: () => { listSel = l.id; drawTab(); } }, `${l.name}（${l.songs.length}）`)));
      const listSongs = cur ? cur.songs.map((id) => all.find((m) => m.id === id)).filter(Boolean) : [];
      const tools = cur ? h('div', { class: 'row gap' },
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: async () => { const n = prompt('歌單新名稱', cur.name); if (n === null) return; cur.name = n.trim().slice(0, 20) || cur.name; await M.saveLists(lists); drawTab(); } }, '改名'),
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: async (e) => { if (!e.currentTarget.dataset.sure) { e.currentTarget.dataset.sure = '1'; e.currentTarget.textContent = '再按一次刪除'; return; } lists = lists.filter((l) => l.id !== cur.id); await M.saveLists(lists); listSel = ''; toast('已刪除歌單'); drawTab(); } }, '刪除歌單')) : null;
      const mine = all.filter((m) => !m.builtin);
      return [
        lists.length ? chips : h('p', { class: 'muted small' }, '還沒有自己的歌單。在歌曲介紹頁按「＋ 加入我的歌單」，或先在這裡建一個。'),
        h('div', { class: 'row gap' }, h('div', { class: 'grow' }, nameIn), mk),
        cur ? [tools, h('div', { class: 'song-grid' }, ...(listSongs.length ? listSongs.map((m) => card(m)) : [emptyState('這個歌單還是空的。到歌曲介紹頁按「＋ 加入我的歌單」。')]))] : null,
        h('h3', null, `我新增的${T.item}（${mine.length}）`),
        mine.length ? h('div', { class: 'song-grid' }, ...mine.map((m) => card(m))) : h('p', { class: 'muted small' }, '自己貼 YouTube 網址新增的歌會在這裡，沒有時間軸也能先聽整首。')];
    },
    history: () => played.length ? [h('div', { class: 'list' }, ...played.slice(0, 20).map((m) => {
      const p = prog.get(m.id);
      return h('a', { class: 'list-item media-item', href: `#/media/${encodeURIComponent(m.id)}${p.lastTime ? `?t=${p.lastTime}` : ''}` },
        m.youtubeId ? h('img', { class: 'media-thumb', src: thumbUrl(m.youtubeId), alt: '', loading: 'lazy' }) : h('span', { class: 'media-thumb media-thumb-empty' }, '♪'),
        h('span', { class: 'li-main' }, h('span', { class: 'li-title', lang: 'ko' }, m.title.ko), h('span', { class: 'li-sub' }, `${p.lastAt.slice(5, 10).replace('-', '/')}・${m.artist || ''}${p.lastTime ? `・聽到 ${M.fmtClock(p.lastTime)}` : ''}${p.completed ? '・已完成' : ''}`)));
    }))] : [emptyState('聽過的歌會依時間排在這裡。')]
  };
  const TABS = isVideo ? [['new', '最新影片'], ['all', '所有影片']] : [['new', '新進歌曲'], ['all', '所有歌曲'], ['lists', '我的歌單'], ['history', '練習紀錄']];
  if (!TABS.some(([k]) => k === tab)) tab = 'new';
  const drawTab = () => {
    tabsEl.replaceChildren(...TABS.map(([k, label]) => {
      const b = h('button', { type: 'button', role: 'tab', class: tab === k ? 'on' : '', 'aria-selected': String(tab === k) }, label);
      b.addEventListener('click', () => { tab = k; drawTab(); });
      return b;
    }));
    body.replaceChildren(...[views[tab]()].flat(2).filter(Boolean));
  };

  // ---- 次要入口：新增、匯入、匯出 ----
  const importBtn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '匯入教材 JSON');
  importBtn.addEventListener('click', async () => {
    const f = await pickFile(); if (!f) return;
    let obj; try { obj = JSON.parse(await readFileText(f)); } catch (e) { toast('JSON 格式錯誤：' + e.message, 5000); return; }
    const list = Array.isArray(obj) ? obj : obj.kind === 'media-export' ? obj.items : [obj];
    let ok = 0; const errs = [];
    for (const m of list) {
      const v = M.validateMedia(m);
      if (!v.ok) { errs.push(`${(m.title && m.title.ko) || '未命名'}：${v.errors[0]}`); continue; }
      await M.saveMedia({ ...m, type: m.type || type }); ok++;
    }
    toast(ok ? `已匯入 ${ok} 筆` + (errs.length ? `，${errs.length} 筆失敗` : '') : '匯入失敗：' + (errs[0] || ''), 6000);
    all = isVideo ? await M.listMedia('video') : await M.listSongs();
    for (const m of all) if (!prog.has(m.id)) prog.set(m.id, await M.getProgress(m.id));
    drawTab();
  });
  const exportBtn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '匯出我的教材');
  exportBtn.addEventListener('click', async () => download(`${T.zh}教材-${today()}.json`, JSON.stringify({ app: 'korean-town', kind: 'media-export', exportedAt: new Date().toISOString(), items: (await M.listMedia(type)) }, null, 1)));
  const manage = h('details', { class: 'card manage-box' }, h('summary', null, `管理：新增${T.item}、匯入教材`),
    h('div', { class: 'row gap', style: 'margin-top:10px' },
      h('a', { class: 'btn btn-primary btn-sm', href: `#/media-edit/new-${type}` }, `＋ 新增${T.item}（貼 YouTube 網址）`), importBtn, exportBtn,
      h('a', { class: 'btn btn-ghost btn-sm', href: '#/prompts' }, 'AI 提示詞')),
    h('p', { class: 'muted small' }, `只貼 YouTube 網址也能先聽整首，之後再用時間軸編輯器加入單字和文法。`));
  if (isVideo && !all.length) manage.open = true;

  app.append(pageHeader(`${T.zh}・${isVideo ? '韓文影音學習' : '聽歌學韓文'}`, T.ko),
    ...[art.sceneEl(T.id), recSong ? h('div', { class: 'card rec-card' },
      h('p', { style: 'margin:0' }, h('b', null, '今日推薦'), '（週六歌曲教材）：', h('span', { lang: 'ko' }, recSong.title.ko), `・${recSong.artist}`),
      h('p', { class: 'muted small', style: 'margin:4px 0 8px' }, '也可以自由挑其他歌；讀教材和聽歌的進度會分開保存。'),
      h('div', { class: 'row gap wrap' }, h('a', { class: 'btn btn-primary btn-sm', href: `#/media/${encodeURIComponent(recSong.id)}` }, '▶ 開始聽'), h('a', { class: 'btn btn-soft btn-sm', href: `#/lesson/${encodeURIComponent(rec.id)}` }, '讀今天的歌曲教材'))) : null,
      continueEl, tabsEl, body, manage].filter(Boolean),
    h('p', { class: 'note', style: 'margin-top:14px' }, `著作權提醒：只使用 YouTube 合法嵌入播放，不下載或重新上傳影片；網站不放歌詞，內建教材的例句與解說都是自編。有些影片的擁有者不允許嵌入播放，這時仍可用文字與朗讀學習。`));
  drawTab();
}
