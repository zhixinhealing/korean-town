// 「學習」分頁：所有學習功能的入口（不想逛地圖時用）
import { h, pageHeader } from '../core/ui.js';
import { dueCount } from '../core/srs.js';
import { openMistakes } from '../core/library.js';
import * as db from '../core/db.js';

export async function render({ app }) {
  const due = await dueCount();
  const mis = (await openMistakes()).length;
  const v = await db.count('vocab');
  const g = await db.count('grammar');
  const open = (href, title, ko, sub) => h('a', { class: 'menu-card', href }, h('strong', null, title), h('span', { class: 'muted small', lang: 'ko' }, ko), h('span', { class: 'small' }, sub));
  app.append(pageHeader('學習', '공부'),
    h('div', { class: 'menu-grid' },
      open('#/bookstore', '每日教材', '서점', '閱讀、單字、文法、測驗'),
      open('#/library', '單字庫', '도서관', `${v} 個單字`),
      open('#/library?tab=grammar', '文法庫', '도서관', `${g} 個文法`),
      open('#/review?mode=due', '今日複習', '복습', `${due} 項待複習`),
      open('#/mistakes', '錯題本', '오답 노트', `${mis} 題待練習`),
      open('#/placement', '程度測試', '레벨 테스트', '了解目前程度'),
      open('#/records', '聽歌學韓文', '음반 가게', '自訂歌曲、MV、時間軸'),
      open('#/cinema', '影音學習', '영화관', '韓劇、綜藝、Vlog'),
      open('#/talk', '情境會話', '카페', '12 種日常情境'),
      open('#/diary', '韓文日記', '옥상', '自由書寫與修正'),
      open('#/stats', '學習紀錄', '학습 기록', '日曆與每週報告'),
      open('#/prompts', 'AI 提示詞', '프롬프트', '用自己的 AI 訂閱產生教材')));
}
