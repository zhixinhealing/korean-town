// 資料備份與還原：完整匯出／匯入、單字庫 CSV、文法庫、教材匯出、還原點、清除資料
import { h, pageHeader, toast, confirmDialog, download, pickFile, readFileText, clear } from '../core/ui.js';
import * as backup from '../core/backup.js';
import * as db from '../core/db.js';
import { emit } from '../core/store.js';
import { sync } from '../core/sync.js';
import { today, prettyDate } from '../core/date.js';
import { SCHEMA_VERSION } from '../version.js';

export async function render({ app }) {
  const last = await backup.lastBackupAt();
  const snapBox = h('div', { class: 'list' });

  const drawSnaps = async () => {
    const list = await backup.listSnapshots();
    clear(snapBox).append(...(list.length ? list.map((s) => h('div', { class: 'list-item' },
      h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, s.label), h('span', { class: 'li-sub' }, `${new Date(s.createdAt).toLocaleString('zh-TW')}・v${s.appVersion}・${Math.ceil(s.size / 1024)} KB`)),
      h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: async () => {
        if (!(await confirmDialog({ title: '還原到這個還原點？', message: `目前的學習紀錄會被「${s.label}」的內容取代。還原前會自動再建立一個還原點，所以之後還能復原。`, confirmText: '還原' }))) return;
        await backup.restoreSnapshot(s.id); emit(); toast('已還原'); drawSnaps();
      } }, '還原'),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'aria-label': '刪除還原點', onclick: async () => {
        if (!(await confirmDialog({ title: '刪除這個還原點？', confirmText: '刪除', danger: true }))) return;
        await backup.deleteSnapshot(s.id); drawSnaps();
      } }, '刪除'))) : [h('p', { class: 'muted' }, '還沒有還原點。')]));
  };

  const exportAll = async () => {
    const data = await backup.exportAll();
    download(`차곡차곡-完整備份-${today()}.json`, JSON.stringify(data, null, 1));
    await backup.markBackedUp();
    toast('已下載完整備份檔');
    lastEl.textContent = `上次備份：${prettyDate(today())}`;
  };

  const importAll = async () => {
    const file = await pickFile();
    if (!file) return;
    let obj;
    try { obj = JSON.parse(await readFileText(file)); backup.checkBackup(obj); } catch (e) { toast('無法讀取：' + (e.message || e), 5000); return; }
    const mode = await new Promise((resolve) => {
      const dlg = h('div', { class: 'modal-backdrop', role: 'dialog', 'aria-modal': 'true', 'aria-label': '選擇匯入方式' },
        h('div', { class: 'modal' }, h('h2', { class: 'modal-title' }, '選擇匯入方式'),
          h('p', { class: 'modal-msg' }, `備份時間：${new Date(obj.exportedAt).toLocaleString('zh-TW')}\n匯入前會自動建立還原點。`),
          h('div', { class: 'col gap' },
            h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { dlg.remove(); resolve('merge'); } }, '合併（保留兩邊較新的紀錄）'),
            h('button', { class: 'btn btn-soft', type: 'button', onclick: () => { dlg.remove(); resolve('replace'); } }, '取代（以備份檔完全取代目前資料）'),
            h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { dlg.remove(); resolve(null); } }, '取消'))));
      document.body.append(dlg);
    });
    if (!mode) return;
    try { await backup.importAll(obj, mode); emit(); toast('匯入完成'); drawSnaps(); } catch (e) { toast('匯入失敗：' + (e.message || e), 5000); }
  };

  const clearAll = async () => {
    if (!(await confirmDialog({ title: '清除所有學習紀錄？', message: '單字庫、文法庫、錯題、複習排程、金幣與經驗值都會被清除。清除前會自動建立一個還原點。', confirmText: '下一步', danger: true }))) return;
    if (!(await confirmDialog({ title: '再次確認', message: '真的要清除嗎？', confirmText: '清除所有資料', danger: true, requireText: '清除' }))) return;
    await backup.clearAllData(); emit(); toast('已清除所有學習紀錄'); drawSnaps();
  };

  const lastEl = h('p', { class: 'muted small' }, last ? `上次備份：${prettyDate(last)}` : '還沒有備份過。');
  app.append(pageHeader('資料備份與還原', '백업', '#/me'),
    h('p', { class: 'note' }, sync.status().note),
    h('div', { class: 'card stack' }, h('h2', null, '完整備份'),
      lastEl,
      h('p', { class: 'small' }, '建議每週備份一次，把檔案存到 iCloud Drive、Google 雲端硬碟或寄給自己。換裝置時，在新裝置用「匯入完整備份」。'),
      h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: exportAll }, '匯出完整備份（JSON）'),
      h('button', { class: 'btn btn-soft btn-block', type: 'button', onclick: importAll }, '匯入完整備份')),
    h('div', { class: 'card stack' }, h('h2', null, '分項匯出'),
      h('button', { class: 'btn btn-ghost btn-block', type: 'button', onclick: async () => download(`單字庫-${today()}.csv`, await backup.vocabCsv(), 'text/csv') }, '單字庫（CSV，可用 Excel／Numbers 開啟）'),
      h('button', { class: 'btn btn-ghost btn-block', type: 'button', onclick: async () => download(`文法庫-${today()}.json`, JSON.stringify(await backup.grammarJson(), null, 2)) }, '文法庫（JSON）'),
      h('button', { class: 'btn btn-ghost btn-block', type: 'button', onclick: async () => download(`匯入的教材-${today()}.json`, JSON.stringify(await backup.userLessonsJson(), null, 2)) }, '自行匯入的每日教材（JSON）'),
      h('button', { class: 'btn btn-ghost btn-block', type: 'button', onclick: async () => download(`歌曲與影片教材-${today()}.json`, JSON.stringify({ app: 'korean-town', kind: 'media-export', exportedAt: new Date().toISOString(), items: await db.all('media') }, null, 1)) }, '歌曲與影片教材（JSON）'),
      h('button', { class: 'btn btn-ghost btn-block', type: 'button', onclick: async () => download(`韓文日記-${today()}.json`, JSON.stringify({ app: 'korean-town', kind: 'diary-export', exportedAt: new Date().toISOString(), items: await db.all('diary') }, null, 1)) }, '韓文日記（JSON）')),
    h('div', { class: 'card stack' }, h('h2', null, '還原點'),
      h('p', { class: 'small' }, '網站更新、匯入備份、清除資料之前，會自動建立還原點（最多保留 8 個，存在這台裝置）。'),
      h('button', { class: 'btn btn-soft', type: 'button', onclick: async () => { await backup.createSnapshot('手動建立'); toast('已建立還原點'); drawSnaps(); } }, '立即建立還原點'),
      snapBox),
    h('div', { class: 'card stack' }, h('h2', null, '進階'),
      h('p', { class: 'muted small' }, `資料格式版本：${SCHEMA_VERSION}・儲存方式：${db.storageMode() === 'idb' ? 'IndexedDB' : 'localStorage（瀏覽器限制）'}`),
      h('button', { class: 'btn btn-danger', type: 'button', onclick: clearAll }, '清除所有學習紀錄')));
  drawSnaps();
}
