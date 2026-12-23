// 學習紀錄：日曆、統計、能力表現、容易出錯的主題、每週與每月報告。只顯示實際紀錄，沒有資料時不虛構。
import { h, pageHeader, clear } from '../core/ui.js';
import * as db from '../core/db.js';
import * as store from '../core/store.js';
import * as srs from '../core/srs.js';
import * as A from '../core/adventure.js';
import { today, addDays, weekStart, prettyDate } from '../core/date.js';

const ACT = { readLesson: '每日閱讀', vocabStudy: '單字學習', grammarPractice: '文法練習', dailyReview: '每日複習', review: '單字卡複習', weeklyTest: '每週測驗', placement: '程度測試', lessonQuiz: '閱讀測驗', song: '歌曲練習', songStudy: '完成歌曲', video: '影音練習', videoStudy: '完成影音', shadow: '跟讀', adventure: '闖關', adventureClear: '闖關過關', adventureReplay: '重玩關卡', talk: '情境會話', talkClear: '完成會話', diaryEntry: '韓文日記', typingPractice: '打字練習', mistakes: '錯題練習', quizRetry: '重新練習', foxCare: '陪學習夥伴' };

function bars(rows, unit = '') {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return h('div', { class: 'bars' }, ...rows.map(([label, v]) => h('div', { class: 'bar-row' },
    h('span', { class: 'bar-label' }, label), h('span', { class: 'bar-track' }, h('span', { class: 'bar-fill', style: `width:${(v / max) * 100}%` })), h('span', { class: 'bar-val px' }, `${v}${unit}`))));
}

export async function render({ app }) {
  await store.setLast('#/stats', '學習紀錄');
  const [activity, ledger, vocab, grammar, tests, lessons, mprog, media, mistakes] = await Promise.all(['activity', 'ledger', 'vocab', 'grammar', 'tests', 'lessonProgress', 'mediaProgress', 'media', 'mistakes'].map((s) => db.all(s)));
  const srsMap = new Map((await db.all('srs')).map((r) => [r.id, r]));
  const actMap = new Map(activity.map((a) => [a.date, a]));
  const t = today();
  const profile = await store.getProfile();

  // ---- 日曆 ----
  let month = t.slice(0, 7);
  const cal = h('div');
  const drawCal = () => {
    const [y, mo] = month.split('-').map(Number);
    const first = new Date(y, mo - 1, 1), days = new Date(y, mo, 0).getDate();
    const pad = (first.getDay() + 6) % 7;
    const cells = [];
    for (let k = 0; k < pad; k++) cells.push(h('span', { class: 'cal-cell empty' }));
    for (let d = 1; d <= days; d++) {
      const ds = `${month}-${String(d).padStart(2, '0')}`;
      const a = actMap.get(ds);
      const n = a ? Object.values(a.actions || {}).reduce((x, y2) => x + y2, 0) + Math.floor((a.minutes || 0) / 10) : 0;
      const lv = n === 0 ? 0 : n < 3 ? 1 : n < 6 ? 2 : 3;
      cells.push(h('span', { class: `cal-cell lv${lv}${ds === t ? ' today' : ''}`, title: a ? `${ds}：${a.minutes || 0} 分鐘` : ds, 'aria-label': a ? `${d} 日有學習` : `${d} 日` }, String(d)));
    }
    const shift = (n) => { const dt = new Date(y, mo - 1 + n, 1); month = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`; drawCal(); };
    clear(cal).append(h('div', { class: 'row gap' }, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => shift(-1), 'aria-label': '上個月' }, '◀'), h('strong', { class: 'grow', style: 'text-align:center' }, `${y} 年 ${mo} 月`), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => shift(1), 'aria-label': '下個月' }, '▶')),
      h('div', { class: 'cal-grid' }, ...['一', '二', '三', '四', '五', '六', '日'].map((w) => h('span', { class: 'cal-head' }, w)), ...cells),
      h('p', { class: 'muted small' }, '顏色越深代表當天學習越多。'));
  };
  drawCal();

  // ---- 總計 ----
  const mastered = vocab.filter((v) => srs.isMastered(v, srsMap.get('vocab:' + v.id))).length;
  const songsDone = mprog.filter((p) => p.completed && (media.find((m) => m.id === p.mediaId) || {}).type === 'song').length;
  const videosDone = mprog.filter((p) => p.completed && (media.find((m) => m.id === p.mediaId) || {}).type === 'video').length;
  const chs = await A.chapters(); const gp = await A.progressMap();
  const levelTotal = chs.reduce((a, c) => a + c.levels.length, 0);
  const levelClear = chs.reduce((a, c) => a + c.levels.filter((l) => (gp.get(l.id) || {}).bestStars).length, 0);
  const qTotal = tests.reduce((a, x) => a + (x.total || 0), 0), qRight = tests.reduce((a, x) => a + (x.right || 0), 0);
  const minutes = activity.reduce((a, x) => a + (x.minutes || 0), 0);
  const stat = (n, label) => h('div', { class: 'stat' }, h('b', null, String(n)), h('span', null, label));

  // ---- 容易出錯的主題 ----
  const errCat = {};
  for (const m of mistakes) errCat[m.category || '其他'] = (errCat[m.category || '其他'] || 0) + m.wrongCount;
  const errRows = Object.entries(errCat).sort((a, b) => b[1] - a[1]).slice(0, 6);

  // ---- 報告 ----
  const report = (from, to, label) => {
    const days = activity.filter((a) => a.date >= from && a.date <= to);
    const acts = {};
    for (const a of days) for (const [k, v] of Object.entries(a.actions || {})) acts[k] = (acts[k] || 0) + v;
    const coins = ledger.filter((l) => l.date >= from && l.date <= to && l.coins > 0).reduce((a, l) => a + l.coins, 0);
    const xp = ledger.filter((l) => l.date >= from && l.date <= to).reduce((a, l) => a + (l.xp || 0), 0);
    const newWords = vocab.filter((v) => v.addedDate >= from && v.addedDate <= to).length;
    const newErr = mistakes.filter((m) => (m.lastWrong || '') >= from && (m.lastWrong || '') <= to).length;
    const rows = Object.entries(acts).filter(([k]) => ACT[k]).map(([k, v]) => [ACT[k], v]).sort((a, b) => b[1] - a[1]);
    return h('div', { class: 'card' }, h('h2', null, label, h('span', { class: 'muted small', style: 'font-weight:400' }, `　${prettyDate(from)}～${prettyDate(to)}`)),
      days.length ? [h('div', { class: 'stats' }, stat(days.length, '學習天數'), stat(days.reduce((a, d) => a + (d.minutes || 0), 0), '學習分鐘'), stat(newWords, '新單字'), stat(coins, '獲得金幣'), stat(xp, '獲得 XP'), stat(newErr, '答錯題目')),
        rows.length ? [h('h3', null, '做了哪些學習'), bars(rows, ' 次')] : null]
        : h('p', { class: 'muted' }, '這段期間還沒有學習紀錄。'));
  };
  const ws = weekStart(t);
  const ms = t.slice(0, 7) + '-01';

  app.append(pageHeader('學習紀錄', '학습 기록', '#/me'),
    h('div', { class: 'card' }, h('h2', null, '學習日曆'), cal),
    h('div', { class: 'card' }, h('h2', null, '累積成果'),
      h('div', { class: 'stats' }, stat(activity.length, '學習天數'), stat(minutes, '學習分鐘'), stat(lessons.filter((p) => p.done).length, '完成文章'),
        stat(songsDone, '完成歌曲'), stat(videosDone, '完成影音'), stat(vocab.length, '已學單字'), stat(mastered, '已掌握單字'), stat(grammar.length, '已學文法'),
        stat(`${levelClear}/${levelTotal}`, '闖關完成'), stat(qTotal ? Math.round((qRight / qTotal) * 100) + '%' : '—', '測驗正確率'), stat((await db.all('diary')).length, '日記篇數'), stat((await store.wallet()).coins, '目前金幣')),
      h('p', { class: 'muted small', style: 'margin-bottom:0' }, '學習分鐘：畫面開著且有操作時，每分鐘記錄一次。測驗正確率：程度測試與每週測驗的累計。')),
    h('div', { class: 'card' }, h('h2', null, '各項能力表現'),
      profile.levels ? bars(store.SKILLS.map((s) => [s.name, (profile.levels[s.id] ?? 0) + 1]).map(([n, v]) => [`${n}（${store.LEVELS[v - 1]}）`, v]))
        : h('p', { class: 'muted' }, '完成程度測試後，這裡會顯示各項能力。'),
      profile.levels ? h('p', { class: 'muted small' }, `來源：${profile.levelSource === 'manual' ? '手動調整' : `程度測試（${profile.lastTestAt}）`}。長條越長代表程度越高（1＝基礎恢復，6＝高級）。`) : null),
    h('div', { class: 'card' }, h('h2', null, '容易出錯的主題'), errRows.length ? bars(errRows, ' 次') : h('p', { class: 'muted' }, '還沒有答錯紀錄。')),
    report(ws, addDays(ws, 6), '本週學習報告'),
    report(addDays(ws, -7), addDays(ws, -1), '上週學習報告'),
    report(ms, t, '本月學習報告'));
}
