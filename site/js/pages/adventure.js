// 冒險中心：冒險地圖（章節與關卡）、星數與最佳成績、自由練習、我的單字練功場、匯入關卡包。
import { h, svg, pageHeader, toast, pickFile, readFileText } from '../core/ui.js';
import * as art from '../core/art.js';
import * as A from '../core/adventure.js';
import * as db from '../core/db.js';
import { starText } from '../core/games.js';
import { setLast, getSettings, saveSettings } from '../core/store.js';

export async function render({ app }) {
  await setLast('#/adventure', '冒險中心・冒險地圖');
  const chs = await A.chapters();
  const prog = await A.progressMap();
  const vocabN = await db.count('vocab');

  const importBtn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '匯入關卡包');
  importBtn.addEventListener('click', async () => {
    const f = await pickFile(); if (!f) return;
    let c; try { c = JSON.parse(await readFileText(f)); } catch (e) { toast('JSON 格式錯誤：' + e.message, 5000); return; }
    const v = A.validateChapter(c);
    if (!v.ok) { toast('無法匯入：' + v.errors[0], 6000); return; }
    await db.put('userPacks', { id: 'adv-' + c.id, kind: 'adventure-chapter', data: c });
    toast(`已匯入「${c.title}」`); location.reload();
  });

  const levelNode = (l, i) => {
    const p = prog.get(l.id);
    return h('a', { class: 'level-node' + (l.boss ? ' boss' : '') + (p && p.bestStars ? ' cleared' : ''), href: `#/level/${encodeURIComponent(l.id)}` },
      h('span', { class: 'level-num px' }, l.boss ? 'BOSS' : String(i + 1)),
      h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, l.title), h('span', { class: 'li-sub', lang: 'ko' }, l.ko || '')),
      h('span', { class: 'level-stars', 'aria-label': p ? `最佳 ${p.bestStars} 顆星` : '尚未挑戰' }, p ? starText(p.bestStars || 0) : '—'));
  };

  // 闖關地圖：主題有章節地圖圖片（adventureMaps.<章節 id>）時，關卡點放在圖上；
  // 沒有圖片時，自動排成一條蜿蜒小路。座標單位都是百分比，之後換正式地圖不用改程式。
  const AUTO_STEP = 92;
  const mapView = (c) => {
    const am = art.adventureMap(c.id, c.levels.length);
    const n = c.levels.length;
    const custom = (c.map && c.map.nodes && c.map.nodes.length >= c.levels.length ? c.map.nodes : null) || (am && am.nodes) || null;
    const zig = [22, 50, 78, 50];
    const autoH = n * AUTO_STEP + 24;
    const pts = c.levels.map((l, i) => custom && custom[i] ? { x: custom[i][0], y: custom[i][1] } : { x: zig[i % 4], y: ((i * AUTO_STEP + 52) / autoH) * 100 });
    const box = h('div', { class: 'adv-map' + (am ? ' has-art' : ''), style: am ? `aspect-ratio:${am.w || 3}/${am.h || 4}` : `height:${autoH}px` });
    if (am) box.append(h('img', { class: 'adv-map-bg', src: am.srcUrl, alt: '', decoding: 'async', loading: 'lazy' }));
    const H = am ? 100 : autoH;
    const toY = (p) => (am ? p.y : (p.y / 100) * autoH);
    if (!am) box.append(svg(`<svg class="adv-trail" viewBox="0 0 100 ${H}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.map((p) => `${p.x},${toY(p).toFixed(1)}`).join(' ')}" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><polyline points="${pts.map((p) => `${p.x},${toY(p).toFixed(1)}`).join(' ')}" fill="none" stroke="#FFF8EE" stroke-width="2" stroke-dasharray="2 8" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`));
    const nextIdx = c.levels.findIndex((l) => !(prog.get(l.id) || {}).bestStars);
    c.levels.forEach((l, i) => {
      const p = prog.get(l.id);
      const stars = p ? p.bestStars || 0 : 0;
      const pt = pts[i];
      box.append(h('a', { class: 'adv-node' + (l.boss ? ' boss' : '') + (stars ? ' cleared' : '') + (i === nextIdx ? ' next' : ''), href: `#/level/${encodeURIComponent(l.id)}`,
        style: `left:${pt.x}%;top:${pt.y}%`, 'aria-label': `第 ${i + 1} 關 ${l.title}${l.boss ? '（魔王關）' : ''}，${p ? `最佳 ${stars} 顆星` : '尚未挑戰'}` },
        h('span', { class: 'adv-dot px' }, l.boss ? 'BOSS' : String(i + 1)),
        h('span', { class: 'adv-cap' }, am ? null : h('span', { class: 'adv-title' }, l.title), h('span', { class: 'adv-stars' }, p ? starText(stars) : '')),
        i === nextIdx ? h('span', { class: 'adv-fox', 'aria-hidden': 'true' }, art.foxEl('cheer', 34)) : null));
    });
    if (!am) return box;
    // 正式地圖上的關卡點只顯示編號與星星；下方列出下一關，標題完整
    const nx = nextIdx >= 0 ? c.levels[nextIdx] : null;
    // 手機螢幕較窄：地圖放大成至少 620 寬、可以左右滑動，並自動捲到下一關
    const scroller = h('div', { class: 'adv-map-scroll' }, box);
    if (nextIdx >= 0) requestAnimationFrame(() => { const x = (pts[nextIdx].x / 100) * box.clientWidth - scroller.clientWidth / 2; scroller.scrollLeft = Math.max(0, x); });
    return h('div', null, scroller, nx
      ? h('a', { class: 'adv-next', href: `#/level/${encodeURIComponent(nx.id)}` }, h('span', { class: 'chip' }, `第 ${nextIdx + 1} 關`), h('span', { class: 'grow' }, nx.title, nx.boss ? '（魔王關）' : ''), '開始 ▸')
      : h('p', { class: 'adv-next done' }, '這一章全部過關了！可以重玩拿更多星星。'));
  };
  const settings = await getSettings();
  let view = settings.adventureView === 'list' ? 'list' : 'map';
  const chapterBox = h('div');
  const viewBar = h('div', { class: 'view-toggle', role: 'group', 'aria-label': '顯示方式', style: 'margin:0 0 12px' });
  const drawChapters = () => {
    viewBar.replaceChildren(...[['map', '闖關地圖'], ['list', '關卡清單']].map(([k, label]) => {
      const b = h('button', { type: 'button', class: 'seg-btn' + (view === k ? ' on' : ''), 'aria-pressed': String(view === k) }, label);
      b.addEventListener('click', async () => { view = k; await saveSettings({ adventureView: k }); drawChapters(); });
      return b;
    }));
    chapterBox.replaceChildren(...chs.map((c) => {
      const cleared = c.levels.filter((l) => (prog.get(l.id) || {}).bestStars).length;
      return h('section', { class: 'card chapter' },
        h('div', { class: 'row gap' }, h('h2', { class: 'grow', style: 'margin:0' }, c.title), c.origin === 'user' ? h('span', { class: 'chip' }, '匯入') : null, h('span', { class: 'chip' }, `${cleared} / ${c.levels.length} 關`)),
        h('p', { class: 'muted small', lang: 'ko' }, c.ko || ''),
        view === 'map' ? mapView(c) : h('div', { class: 'level-path' }, ...c.levels.map(levelNode)));
    }));
  };
  drawChapters();

  app.append(pageHeader('冒險中心・韓文闖關', '모험 센터'), art.sceneEl('adventure'),
    h('p', { class: 'note' }, '所有關卡都已開放，可以自由選擇。建議依順序挑戰；答對 60% 以上就算過關，可以無限次重玩。答錯的題目會自動加入錯題本。'),
    h('a', { class: 'menu-card', href: vocabN >= 4 ? '#/level/my-practice' : '#/bookstore', style: 'margin:14px 0' },
      h('strong', null, '我的單字練功場'), h('span', { class: 'small' }, vocabN >= 4 ? `用你學過的 ${vocabN} 個單字隨機出題` : '單字庫至少要有 4 個單字才能開始，先去讀每日教材或學一首歌吧')),
    viewBar, chapterBox,
    h('div', { class: 'row gap', style: 'margin-top:12px' }, importBtn, h('a', { class: 'btn btn-ghost btn-sm', href: '#/prompts?type=adventure' }, '用 AI 產生新關卡')));
}
