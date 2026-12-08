// 「我的」：學習統計、各項程度（可手動調整）、學習設定、資料與管理入口
import { h, svg, pageHeader, toast } from '../core/ui.js';
import * as db from '../core/db.js';
import * as store from '../core/store.js';
import * as srs from '../core/srs.js';
import * as art from '../core/art.js';
import * as CP from '../core/companion.js';
import { APP_VERSION } from '../version.js';
import { sync } from '../core/sync.js';

export async function render({ app }) {
  const [w, profile, settings, weekDays, totalDays] = await Promise.all([store.wallet(), store.getProfile(), store.getSettings(), store.weekDays(), store.totalDays()]);
  const vocab = await db.all('vocab');
  const srsMap = new Map((await db.all('srs')).map((r) => [r.id, r]));
  const mastered = vocab.filter((v) => srs.isMastered(v, srsMap.get('vocab:' + v.id))).length;
  const lessonsDone = (await db.all('lessonProgress')).filter((p) => p.done).length;
  const grammarN = await db.count('grammar');
  const tests = await db.all('tests');
  const totalQ = tests.reduce((a, t) => a + (t.total || 0), 0);
  const rightQ = tests.reduce((a, t) => a + (t.right || 0), 0);

  const stat = (n, label) => h('div', { class: 'stat' }, h('b', null, String(n)), h('span', null, label));

  // 各項程度：可手動調整
  const lv = profile.levels;
  const levelBox = h('div', { class: 'card' }, h('h2', null, '各項程度'));
  if (!lv) levelBox.append(h('p', { class: 'muted' }, '還沒有程度紀錄。'), h('a', { class: 'btn btn-primary', href: '#/placement' }, '做程度測試'));
  else {
    const rows = [{ id: 'overall', name: '整體' }, ...store.SKILLS].map((s) => {
      const sel = h('select', { class: 'select', 'aria-label': `${s.name}程度` }, ...store.LEVELS.map((L, i) => h('option', { value: String(i), selected: lv[s.id] === i }, L)));
      sel.addEventListener('change', async () => {
        const levels = { ...(await store.getProfile()).levels, [s.id]: Number(sel.value) };
        await store.saveProfile({ levels, levelSource: 'manual' });
        toast(`已將「${s.name}」調整為${store.LEVELS[Number(sel.value)]}`);
      });
      return h('label', { class: 'field row gap', style: 'flex-wrap:nowrap' }, h('span', { style: 'width:88px;margin:0' }, s.name), h('div', { class: 'grow' }, sel));
    });
    levelBox.append(h('p', { class: 'muted small' }, profile.levelSource === 'manual' ? '目前為手動調整的程度。' : `依 ${profile.lastTestAt || ''} 程度測試結果，可以手動調整。`), ...rows,
      h('a', { class: 'btn btn-ghost btn-sm', href: '#/placement' }, '重新測試'));
  }

  // 學習設定
  const timeSel = h('select', { class: 'select', 'aria-label': '小鎮時間' }, ...[['auto', '依裝置時間自動切換'], ['morning', '早晨'], ['afternoon', '午後'], ['evening', '傍晚'], ['night', '夜晚']].map(([k, v]) => h('option', { value: k, selected: settings.timeMode === k }, v)));
  timeSel.addEventListener('change', async () => { await store.saveSettings({ timeMode: timeSel.value }); toast('已更新'); });
  const zhChk = h('input', { type: 'checkbox', checked: settings.showTranslation });
  zhChk.addEventListener('change', async () => { await store.saveSettings({ showTranslation: zhChk.checked }); toast('已更新'); });
  const rate = h('select', { class: 'select', 'aria-label': '朗讀速度' }, ...[[0.65, '慢'], [0.9, '標準'], [1.05, '稍快']].map(([k, v]) => h('option', { value: String(k), selected: Math.abs(settings.ttsRate - k) < 0.01 }, v)));
  const themeSel = h('select', { class: 'select', 'aria-label': '美術主題' }, ...art.themeList().map((t) => h('option', { value: t.id, selected: t.id === art.themeId() }, t.name)));
  themeSel.addEventListener('change', async () => { await store.saveSettings({ artTheme: themeSel.value }); toast('正在套用美術主題…'); setTimeout(() => location.reload(), 400); });
  // 學習夥伴：只改變外觀；還沒有美術圖片的角色暫時不能選（不放假選項）
  const buddySel = h('select', { class: 'select', 'aria-label': '學習夥伴' }, ...CP.COMPANION_IDS.map((id) => {
    const ok = art.companionAvailable(id);
    return h('option', { value: id, selected: CP.currentId() === id, disabled: !ok }, CP.info(id).zh + (ok ? '' : '（美術製作中，暫時不能選）'));
  }));
  buddySel.addEventListener('change', async () => {
    await store.saveSettings({ companion: buddySel.value });
    CP.setCurrent(buddySel.value);
    toast(`學習夥伴換成${CP.info().zh}了，學習紀錄都不會改變`);
    setTimeout(() => location.reload(), 400);
  });
  rate.addEventListener('change', async () => { await store.saveSettings({ ttsRate: Number(rate.value) }); toast('已更新'); });

  app.append(pageHeader('我的', '나의 기록'),
    h('div', { class: 'card row gap' }, art.foxEl(weekDays >= 3 ? 'cheer' : 'happy', 56),
      h('div', { class: 'grow' }, h('strong', { class: 'px', style: 'font-size:20px;color:var(--forest)' }, `Lv.${w.level}`),
        h('p', { class: 'muted small', style: 'margin:0' }, `經驗值 ${w.xp}（距離下一級還差 ${w.need - w.into}）・金幣 ${w.coins}`))),
    h('div', { class: 'card' }, h('h2', null, '學習紀錄'),
      h('div', { class: 'stats' }, stat(totalDays, '累積學習天數'), stat(`${weekDays}/7`, '本週學習天數'), stat(lessonsDone, '完成文章'),
        stat(vocab.length, '已學單字'), stat(mastered, '已掌握單字'), stat(grammarN, '已學文法')),
      h('p', { class: 'muted small', style: 'margin-bottom:0' }, totalQ ? `測驗累計答對率 ${Math.round((rightQ / totalQ) * 100)}%（${rightQ}/${totalQ}）` : '尚無測驗資料。'),
      h('p', { class: 'muted small', style: 'margin:4px 0 0' }, '「已掌握」＝熟悉程度標記為「聽得懂」以上，或已連續答對到第 30 天的複習。')),
    levelBox,
    h('div', { class: 'card' }, h('h2', null, '學習設定'),
      h('label', { class: 'field' }, h('span', null, '小鎮時間'), timeSel),
      h('label', { class: 'field' }, h('span', null, '韓語朗讀速度（瀏覽器內建語音）'), rate),
      h('label', { class: 'field' }, h('span', null, '學習夥伴（切換不影響進度、經驗值、金幣與任何紀錄）'), buddySel),
      h('label', { class: 'field' }, h('span', null, '美術主題（只改變外觀，不影響學習紀錄）'), themeSel),
      h('label', { class: 'row gap', style: 'min-height:44px' }, zhChk, '每日教材預設顯示中文翻譯')),
    h('div', { class: 'list', style: 'margin-top:14px' },
      h('a', { class: 'list-item', href: '#/stats' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, '學習紀錄與報告'), h('span', { class: 'li-sub' }, '日曆、統計、每週與每月報告'))),
      h('a', { class: 'list-item', href: '#/home' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, '我的小屋'), h('span', { class: 'li-sub' }, '布置家具、照顧學習夥伴'))),
      h('a', { class: 'list-item', href: '#/diary' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, '韓文日記'), h('span', { class: 'li-sub' }, '屋頂的自由書寫空間'))),
      h('a', { class: 'list-item', href: '#/data' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, '資料備份與還原'), h('span', { class: 'li-sub' }, '匯出、匯入、還原點、清除資料'))),
      h('a', { class: 'list-item', href: '#/manage' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, '網站管理'), h('span', { class: 'li-sub' }, '匯入每日教材、管理單字與文法'))),
      h('a', { class: 'list-item', href: '#/changelog' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, '更新紀錄與未來開發清單'), h('span', { class: 'li-sub' }, `目前版本 v${APP_VERSION}`)))),
    h('p', { class: 'note', style: 'margin-top:14px' }, sync.status().note));
}
