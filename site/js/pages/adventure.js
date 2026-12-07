// 冒險中心：冒險地圖（章節與關卡）、星數與最佳成績、自由練習、我的單字練功場、匯入關卡包。
import { h, pageHeader, toast, pickFile, readFileText } from '../core/ui.js';
import * as art from '../core/art.js';
import * as A from '../core/adventure.js';
import * as db from '../core/db.js';
import { starText } from '../core/games.js';
import { setLast } from '../core/store.js';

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

  app.append(pageHeader('冒險中心・韓文闖關', '모험 센터'), art.interiorBanner('adventure'),
    h('p', { class: 'note' }, '所有關卡都已開放，可以自由選擇。建議依順序挑戰；答對 60% 以上就算過關，可以無限次重玩。答錯的題目會自動加入錯題本。'),
    h('a', { class: 'menu-card', href: vocabN >= 4 ? '#/level/my-practice' : '#/bookstore', style: 'margin:14px 0' },
      h('strong', null, '我的單字練功場'), h('span', { class: 'small' }, vocabN >= 4 ? `用你學過的 ${vocabN} 個單字隨機出題` : '單字庫至少要有 4 個單字才能開始，先去讀每日教材或學一首歌吧')),
    ...chs.map((c) => {
      const cleared = c.levels.filter((l) => (prog.get(l.id) || {}).bestStars).length;
      return h('section', { class: 'card chapter' },
        h('div', { class: 'row gap' }, h('h2', { class: 'grow', style: 'margin:0' }, c.title), c.origin === 'user' ? h('span', { class: 'chip' }, '匯入') : null, h('span', { class: 'chip' }, `${cleared} / ${c.levels.length} 關`)),
        h('p', { class: 'muted small', lang: 'ko' }, c.ko || ''),
        h('div', { class: 'level-path' }, ...c.levels.map(levelNode)));
    }),
    h('div', { class: 'row gap', style: 'margin-top:12px' }, importBtn, h('a', { class: 'btn btn-ghost btn-sm', href: '#/prompts?type=adventure' }, '用 AI 產生新關卡')));
}
