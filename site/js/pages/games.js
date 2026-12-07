// 「遊戲」分頁：冒險中心與各種練習入口
import { h, pageHeader } from '../core/ui.js';
import * as A from '../core/adventure.js';
import * as db from '../core/db.js';

export async function render({ app }) {
  const chs = await A.chapters();
  const prog = await A.progressMap();
  const total = chs.reduce((a, c) => a + c.levels.length, 0);
  const cleared = chs.reduce((a, c) => a + c.levels.filter((l) => (prog.get(l.id) || {}).bestStars).length, 0);
  const vocabN = await db.count('vocab');
  app.append(pageHeader('遊戲', '게임'),
    h('a', { class: 'menu-card', href: '#/adventure', style: 'margin-bottom:14px' },
      h('strong', null, '冒險中心・韓文闖關'), h('span', { class: 'muted small', lang: 'ko' }, '모험 센터'),
      h('span', { class: 'big' }, `${cleared} / ${total}`), h('span', { class: 'small' }, '已過關的關卡')),
    h('div', { class: 'menu-grid' },
      h('a', { class: 'menu-card', href: vocabN >= 4 ? '#/level/my-practice' : '#/adventure' }, h('strong', null, '我的單字練功場'), h('span', { class: 'small' }, vocabN >= 4 ? '用學過的單字出題' : '單字庫需要 4 個以上單字')),
      h('a', { class: 'menu-card', href: '#/talk' }, h('strong', null, '咖啡廳・情境會話'), h('span', { class: 'small' }, '日常對話練習')),
      h('a', { class: 'menu-card', href: '#/review?mode=random' }, h('strong', null, '隨機單字卡'), h('span', { class: 'small' }, '隨機抽 10 個單字或文法')),
      h('a', { class: 'menu-card', href: '#/review?mode=weekly' }, h('strong', null, '每週總測驗'), h('span', { class: 'small' }, '10 題選擇題')),
      h('a', { class: 'menu-card', href: '#/mistakes' }, h('strong', null, '錯題挑戰'), h('span', { class: 'small' }, '把錯題全部答對兩次'))));
}
