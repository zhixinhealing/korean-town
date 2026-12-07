// 唱片行（歌曲）與電影院（影片）的收藏庫：搜尋、分類、難度、收藏、進度、新增、匯入匯出。
import { h, pageHeader, emptyState, toast, confirmDialog, download, pickFile, readFileText, ensureCss } from '../core/ui.js';
import * as art from '../core/art.js';
import * as M from '../core/media.js';
import { setLast } from '../core/store.js';
import { thumbUrl, parseYouTubeId } from '../core/youtube.js';
import { today } from '../core/date.js';

export async function render({ app }) {
  ensureCss('css/media.css');
  const isVideo = location.hash.startsWith('#/cinema');
  const type = isVideo ? 'video' : 'song';
  const T = isVideo ? { zh: '電影院', ko: '영화관', item: '影片', cats: M.VIDEO_CATEGORIES, id: 'cinema' } : { zh: '唱片行', ko: '음반 가게', item: '歌曲', cats: M.SONG_CATEGORIES, id: 'records' };
  await setLast(`#/${T.id}`, `${T.zh}・${T.item}收藏庫`);
  let items = await M.listMedia(type);
  const prog = new Map();
  for (const m of items) prog.set(m.id, await M.getProgress(m.id));
  let q = '', cat = '', diff = '', favOnly = false;

  const listEl = h('div', { class: 'list' });
  const draw = () => {
    const list = items.filter((m) => (!q || [m.title.ko, m.title.alt, m.artist].join(' ').toLowerCase().includes(q)) && (!cat || m.category === cat) && (!diff || m.difficulty === diff) && (!favOnly || m.favorite));
    listEl.replaceChildren(...(list.length ? list.map((m) => {
      const p = prog.get(m.id) || {};
      const segN = (m.segments || []).length;
      const seen = (p.seen || []).length;
      const yid = parseYouTubeId(m.youtube);
      const cover = m.cover || thumbUrl(yid);
      const fav = h('button', { class: 'icon-btn', type: 'button', 'aria-label': m.favorite ? '取消收藏' : '加入收藏', 'aria-pressed': String(!!m.favorite) }, m.favorite ? '★' : '☆');
      fav.addEventListener('click', async (e) => { e.preventDefault(); m.favorite = !m.favorite; await M.saveMedia(m); items = await M.listMedia(type); draw(); });
      return h('div', { class: 'list-item media-item' },
        h('a', { class: 'media-link', href: `#/media/${encodeURIComponent(m.id)}` },
          cover ? h('img', { class: 'media-thumb', src: cover, alt: '', loading: 'lazy' }) : h('span', { class: 'media-thumb media-thumb-empty', 'aria-hidden': 'true' }, isVideo ? '▶' : '♪'),
          h('span', { class: 'li-main' },
            h('span', { class: 'li-title', lang: 'ko' }, m.title.ko || '（未命名）'),
            h('span', { class: 'li-sub' }, [m.title.alt, m.artist, m.category, m.difficulty].filter(Boolean).join('・')),
            h('span', { class: 'li-sub' }, segN ? `${p.completed ? '已完成・' : ''}學習進度 ${seen} / ${segN} 段` : '還沒有時間軸片段'))),
        fav,
        h('a', { class: 'btn btn-ghost btn-sm', href: `#/media-edit/${encodeURIComponent(m.id)}` }, '編輯'));
    }) : [emptyState(items.length ? '沒有符合條件的' + T.item + '。' : `還沒有${T.item}。按「＋ 新增${T.item}」貼上 YouTube 網址，再用時間軸編輯器加入短句、單字與文法；也可以匯入用 AI 提示詞產生的教材 JSON。`)]));
  };

  const search = h('input', { class: 'input', type: 'search', placeholder: `搜尋${T.item}名稱或${isVideo ? '頻道' : '歌手'}…`, 'aria-label': '搜尋' });
  search.addEventListener('input', () => { q = search.value.trim().toLowerCase(); draw(); });
  const catSel = h('select', { class: 'select', 'aria-label': '分類' }, h('option', { value: '' }, '全部分類'), ...T.cats.map((c) => h('option', { value: c }, c)));
  catSel.addEventListener('change', () => { cat = catSel.value; draw(); });
  const diffSel = h('select', { class: 'select', 'aria-label': '難度' }, h('option', { value: '' }, '全部難度'), ...M.DIFFICULTY.map((c) => h('option', { value: c }, c)));
  diffSel.addEventListener('change', () => { diff = diffSel.value; draw(); });
  const favBox = h('label', { class: 'row gap small' }, h('input', { type: 'checkbox', onchange: (e) => { favOnly = e.target.checked; draw(); } }), '只看收藏');

  const importBtn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '匯入 JSON');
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
    items = await M.listMedia(type); draw();
  });
  const exportBtn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '匯出全部');
  exportBtn.addEventListener('click', async () => download(`${T.zh}教材-${today()}.json`, JSON.stringify({ app: 'korean-town', kind: 'media-export', exportedAt: new Date().toISOString(), items: await M.listMedia(type) }, null, 1)));

  app.append(pageHeader(`${T.zh}・${isVideo ? '韓文影音學習' : '聽歌學韓文'}`, T.ko),
    art.sceneEl(T.id),
    h('div', { class: 'row gap', style: 'margin-bottom:12px' },
      h('a', { class: 'btn btn-primary', href: `#/media-edit/new-${type}` }, `＋ 新增${T.item}`), importBtn, exportBtn,
      h('a', { class: 'btn btn-ghost btn-sm', href: '#/prompts' }, 'AI 提示詞')),
    h('div', { class: 'stack' }, search, h('div', { class: 'row gap' }, h('div', { class: 'grow' }, catSel), h('div', { class: 'grow' }, diffSel), favBox), listEl),
    h('p', { class: 'note', style: 'margin-top:14px' }, `著作權提醒：只使用 YouTube 合法嵌入播放，不下載或重新上傳影片。${isVideo ? '台詞' : '歌詞'}請自行輸入短句或使用合法取得的內容，網站不會自動抓取完整${isVideo ? '台詞' : '歌詞'}。有些影片的擁有者不允許嵌入播放，這時仍可用文字與朗讀學習。`));
  draw();
}
