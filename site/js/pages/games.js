// 「遊戲」分頁：冒險中心（V0.3 開發）。目前提供可用的練習入口，未完成功能明確標示開發中。
import { h, pageHeader, devBadge } from '../core/ui.js';

export async function render({ app }) {
  app.append(pageHeader('遊戲', '게임'),
    h('a', { class: 'menu-card soon', href: '#/coming/adventure', style: 'margin-bottom:14px' },
      h('strong', null, '冒險中心・韓文闖關'), h('span', { class: 'muted small', lang: 'ko' }, '모험 센터'),
      h('span', null, devBadge('開發中・V0.3 優先開發')),
      h('span', { class: 'small' }, '第一章「韓國旅行」：機場、地鐵、飯店、便利商店、咖啡廳…共十關。')),
    h('h2', { class: 'section-title' }, '現在可以玩的練習'),
    h('div', { class: 'menu-grid' },
      h('a', { class: 'menu-card', href: '#/review?mode=random' }, h('strong', null, '隨機單字卡'), h('span', { class: 'small' }, '隨機抽 10 個單字或文法')),
      h('a', { class: 'menu-card', href: '#/review?mode=weekly' }, h('strong', null, '每週總測驗'), h('span', { class: 'small' }, '10 題選擇題')),
      h('a', { class: 'menu-card', href: '#/mistakes' }, h('strong', null, '錯題挑戰'), h('span', { class: 'small' }, '把錯題全部答對兩次'))),
    h('h2', { class: 'section-title' }, '即將推出的遊戲類型'),
    h('p', { class: 'note' }, '單字配對、記憶翻牌、韓文拼字、聽音選字、句子重組、文法填空、助詞選擇、敬語與半語轉換、找出錯誤句子、情境對話、閱讀理解、限時挑戰、綜合魔王關。'));
}
