// 自習室：程度測試、今日複習、錯題本、容易忘記、隨機複習、主題複習、每週總測驗、韓文打字練習
import * as art from '../core/art.js';
import { h, pageHeader } from '../core/ui.js';
import * as db from '../core/db.js';
import { dueCount } from '../core/srs.js';
import { openMistakes } from '../core/library.js';
import { getProfile, LEVELS } from '../core/store.js';
import { THEMES } from '../core/content.js';
import { weekStart, prettyDate } from '../core/date.js';

export async function render({ app }) {
  const due = await dueCount();
  const mistakes = await openMistakes();
  const forgot = (await db.all('srs')).filter((r) => r.lapses >= 2 || (r.wrong > 0 && r.wrong >= r.correct)).length;
  const profile = await getProfile();
  const weekly = (await db.all('tests')).filter((t) => t.type === 'weekly' && t.weekStart === weekStart());
  const vocabCount = await db.count('vocab');

  const card = (href, title, big, sub, cls = '') => h('a', { class: 'menu-card ' + cls, href }, h('strong', null, title), big !== null ? h('span', { class: 'big' }, String(big)) : null, h('span', { class: 'muted small' }, sub));
  const themeSel = h('select', { class: 'select', 'aria-label': '選擇複習主題' }, ...Object.entries(THEMES).map(([k, v]) => h('option', { value: k }, v)));

  app.append(pageHeader('自習室', '공부방'),
    art.sceneEl('study'),
    h('div', { class: 'menu-grid' },
      card('#/review?mode=due', '今日待複習', due, due ? '依 1、3、7、14、30 天安排' : '今天沒有待複習項目'),
      card('#/mistakes', '錯題本', mistakes.length, '答錯的題目都在這裡'),
      card('#/mistakes?source=song', '歌曲錯題', mistakes.filter((m) => m.source === 'song' || m.source === 'video').length, '唱片行與電影院的測驗'),
      card('#/mistakes?source=adventure', '闖關錯題', mistakes.filter((m) => m.source === 'adventure').length, '冒險中心答錯的題目'),
      card('#/review?mode=forgot', '容易忘記的單字', forgot, '常答錯或忘記兩次以上'),
      card('#/review?mode=random', '隨機複習', null, '從單字庫與文法庫隨機抽 10 題'),
      card('#/review?mode=weekly', '每週總測驗', weekly.length ? '✓' : null, weekly.length ? `本週已完成：${weekly[weekly.length - 1].score}` : `本週從 ${prettyDate(weekStart())} 開始`),
      card('#/typing', '韓文打字練習', null, '標準雙式鍵盤：字母位置、組字、單字', 'menu-typing'),
      card('#/placement', profile.levels ? '程度重新評估' : '程度測試', null, profile.levels ? `目前：${LEVELS[profile.levels.overall]}` : '約 15 分鐘，了解目前程度')),
    h('div', { class: 'card', style: 'margin-top:14px' },
      h('h2', null, '指定主題複習'),
      h('div', { class: 'row gap' }, h('div', { class: 'grow' }, themeSel),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { location.hash = `#/review?mode=topic&theme=${themeSel.value}`; } }, '開始'))),
    vocabCount ? '' : h('p', { class: 'note', style: 'margin-top:14px' }, '單字庫目前是空的。先到書店讀一篇每日教材，按「完成今日閱讀」，單字就會加入複習排程。'),
    h('p', { class: 'note', style: 'margin-top:14px' }, '收到教材或讀完文章，不等於已經掌握。熟悉程度會依照實際作答結果與你自己的標記更新。'));
}
