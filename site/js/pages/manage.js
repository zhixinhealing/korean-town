// 網站管理：每日教材匯入與編輯（JSON）、單字與文法管理入口；其他管理功能標示開發中
import { h, pageHeader, toast, confirmDialog, download, pickFile, readFileText, clear, devBadge } from '../core/ui.js';
import * as db from '../core/db.js';
import { validateLesson } from '../core/validate.js';
import { fetchJSON } from '../core/content.js';
import * as M from '../core/media.js';
import * as A from '../core/adventure.js';
import { validateTalkPack } from './talk.js';
import * as AI from '../core/ai.js';
import { sync } from '../core/sync.js';

export async function render({ app }) {
  const listEl = h('div', { class: 'list' });
  const editor = h('textarea', { class: 'textarea', style: 'min-height:220px;font-family:ui-monospace,Menlo,monospace;font-size:13px', 'aria-label': '教材 JSON', spellcheck: 'false', placeholder: '把 GPT／Gemini 產生的教材 JSON 貼在這裡…' });
  const result = h('div', { 'aria-live': 'polite' });

  const drawList = async () => {
    const items = (await db.all('userLessons')).sort((a, b) => b.date.localeCompare(a.date));
    clear(listEl).append(...(items.length ? items.map((L) => h('div', { class: 'list-item' },
      h('a', { class: 'li-main', href: `#/lesson/${encodeURIComponent(L.id)}`, style: 'text-decoration:none;color:inherit' },
        h('span', { class: 'li-title', lang: 'ko' }, L.title.ko), h('span', { class: 'li-sub' }, `${L.date}・${L.title.zh}`)),
      h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: () => { editor.value = JSON.stringify(stripMeta(L), null, 2); editor.scrollIntoView({ behavior: 'smooth' }); } }, '編輯'),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: async () => {
        if (!(await confirmDialog({ title: `刪除「${L.title.zh}」？`, message: '只會刪除教材本身，已收進單字庫的單字與學習紀錄會保留。', confirmText: '刪除', danger: true }))) return;
        await db.del('userLessons', L.id); toast('已刪除'); drawList();
      } }, '刪除'))) : [h('p', { class: 'muted' }, '還沒有匯入的教材。網站內建的範例教材放在 content/lessons/ 資料夾。')]));
  };

  const packsEl = h('div', { class: 'list' });
  const drawPacks = async () => {
    const packs = await db.all('userPacks');
    clear(packsEl).append(...(packs.length ? packs.map((p) => h('div', { class: 'list-item' },
      h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, p.data.title || p.id), h('span', { class: 'li-sub' }, p.kind === 'adventure-chapter' ? `冒險章節・${p.data.levels.length} 關` : `會話情境・${p.data.scenarios.length} 個`)),
      h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: () => { editor.value = JSON.stringify(p.data, null, 2); editor.scrollIntoView({ behavior: 'smooth' }); } }, '編輯'),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: async () => {
        if (!(await confirmDialog({ title: `刪除「${p.data.title || p.id}」？`, message: '已獲得的星數、獎勵與錯題會保留。', confirmText: '刪除', danger: true }))) return;
        await db.del('userPacks', p.id); toast('已刪除'); drawPacks();
      } }, '刪除'))) : [h('p', { class: 'muted' }, '還沒有匯入的關卡包或情境包。')]));
  };

  const stripMeta = (L) => { const { updatedAt, origin, importedAt, ...rest } = L; return rest; };

  const saveLessons = async (text) => {
    clear(result);
    let obj;
    try { obj = JSON.parse(text); } catch (e) { result.append(h('p', { class: 'feedback bad' }, 'JSON 格式錯誤：' + e.message)); return; }
    const list = Array.isArray(obj) ? obj : (obj.kind === 'lessons-export' || obj.kind === 'media-export' ? obj.items : [obj]);
    let ok = 0;
    for (const L of list) {
      if (L && L.kind === 'media') {
        const v = M.validateMedia(L);
        if (!v.ok) { result.append(h('div', { class: 'feedback bad' }, h('p', { class: 'fb-title' }, `「${(L.title && L.title.ko) || '未命名'}」無法匯入：`), h('ul', null, ...v.errors.map((e) => h('li', null, e))))); continue; }
        await M.saveMedia(L); ok++; result.append(h('div', { class: 'feedback ok' }, h('p', null, `已匯入${L.type === 'video' ? '影片' : '歌曲'}：${L.title.ko}`))); continue;
      }
      if (L && (L.kind === 'adventure-chapter' || L.kind === 'talk-pack')) {
        const v = L.kind === 'adventure-chapter' ? A.validateChapter(L) : validateTalkPack(L);
        if (!v.ok) { result.append(h('div', { class: 'feedback bad' }, h('p', { class: 'fb-title' }, `「${L.title || L.id || '未命名'}」無法匯入：`), h('ul', null, ...v.errors.map((e) => h('li', null, e))))); continue; }
        await db.put('userPacks', { id: (L.kind === 'adventure-chapter' ? 'adv-' : 'talk-') + L.id, kind: L.kind, data: L });
        ok++; result.append(h('div', { class: 'feedback ok' }, h('p', null, `已匯入${L.kind === 'adventure-chapter' ? '冒險章節' : '會話情境包'}：${L.title}`))); continue;
      }
      const v = validateLesson(L);
      if (!v.ok) {
        result.append(h('div', { class: 'feedback bad' }, h('p', { class: 'fb-title' }, `「${(L && L.title && L.title.zh) || (L && L.id) || '未命名'}」無法匯入：`), h('ul', null, ...v.errors.map((e) => h('li', null, e)))));
        continue;
      }
      const exists = await db.get('userLessons', L.id);
      await db.put('userLessons', { ...L, importedAt: new Date().toISOString() });
      ok++;
      result.append(h('div', { class: 'feedback ok' }, h('p', null, `${exists ? '已更新' : '已匯入'}：${L.date} ${L.title.zh}`), ...v.warns.map((w) => h('p', { class: 'small' }, '提醒：' + w))));
    }
    if (ok) { toast(`完成 ${ok} 筆教材`); drawList(); drawPacks(); }
  };

  // ---- 每日教材自動發布狀態（content/publish-status.json，由 GitHub Actions 每天更新）----
  const pubBox = h('div', { class: 'card stack pub-status' }, h('h2', null, '每日教材自動發布'), h('p', { class: 'muted small' }, '讀取中…'));
  (async () => {
    let st = null;
    try { const r = await fetch('content/publish-status.json', { cache: 'no-cache' }); if (r.ok) st = await r.json(); } catch { /* 沒有狀態檔 */ }
    const fmt = (iso) => (iso ? new Date(iso).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false }) : '—');
    const kids = !st ? [h('p', null, '還沒有發布紀錄。部署後由 GitHub Actions 每天臺灣時間 06:00 前後執行。')] : [
      h('dl', { class: 'src-dl' },
        h('dt', null, '最後成功'), h('dd', null, `${fmt(st.lastSuccess)}${st.lastSuccessTarget ? `（發布 ${st.lastSuccessTarget}）` : ''}`),
        h('dt', null, '最後執行'), h('dd', null, `${fmt(st.lastAttempt)}・${st.lastResult === 'ok' ? '成功' : '失敗'}`),
        h('dt', null, '待發布'), h('dd', null, st.queue && st.queue.count ? `${st.queue.count} 篇，排到 ${st.queue.until}` : '佇列是空的（需要補充教材）')),
      st.lastResult !== 'ok' && st.lastError ? h('div', { class: 'note warn' }, h('b', null, '失敗原因'), h('pre', { class: 'small', style: 'white-space:pre-wrap;margin:6px 0 0' }, st.lastError), h('p', { class: 'small', style: 'margin:6px 0 0' }, '已發布的教材不受影響，網站會繼續顯示最新一篇。')) : null,
      (st.warnings || []).length ? h('div', { class: 'note' }, h('b', null, '提醒：之後要發布的教材有問題'), h('pre', { class: 'small', style: 'white-space:pre-wrap;margin:6px 0 0' }, st.warnings.join('\n'))) : null,
      h('details', null, h('summary', null, '最近執行紀錄'), h('ul', { class: 'small' }, ...(st.history || []).slice(0, 10).map((x) => h('li', null, `${fmt(x.at)}｜目標 ${x.target}｜${x.ok ? '成功' : '失敗'}${x.published.length ? `｜發布 ${x.published.join('、')}` : ''}${x.skipped.length ? `｜略過 ${x.skipped.join('、')}` : ''}${x.errors.length ? `｜${x.errors.join('；')}` : ''}`))))];
    pubBox.replaceChildren(pubBox.firstChild, ...kids.filter(Boolean));
  })();

  app.append(pageHeader('網站管理', '관리', '#/me'),
    pubBox,
    h('div', { class: 'card stack', style: 'margin-top:14px' }, h('h2', null, '教材匯入與題庫管理'),
      h('p', { class: 'small' }, '可以匯入或貼上 GPT、Claude、Gemini 依照範本產生的 JSON：每日教材、歌曲／影片時間軸、冒險關卡章節、會話情境包都可以，網站會自動辨識類型並檢查格式。引用真實文章時必須附上來源網址。'),
      h('a', { class: 'btn btn-soft', href: '#/prompts' }, '開啟 AI 提示詞產生器'),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => { const f = await pickFile(); if (f) await saveLessons(await readFileText(f)); } }, '選擇 JSON 檔匯入'),
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => download('教材範本.json', JSON.stringify(await fetchJSON('templates/lesson.template.json'), null, 2)) }, '下載教材範本')),
      editor,
      h('div', { class: 'row gap' },
        h('button', { class: 'btn btn-soft', type: 'button', onclick: () => saveLessons(editor.value) }, '檢查並儲存貼上的 JSON'),
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { editor.value = ''; clear(result); } }, '清空')),
      result,
      h('h3', null, '已匯入的每日教材'), listEl,
      h('h3', null, '已匯入的冒險關卡與會話情境'), packsEl,
      h('p', { class: 'note' }, '匯入的教材存在這台裝置。想讓每台裝置都看得到，請照 SOP.md 把教材 JSON 放進 GitHub 的 content/lessons/ 資料夾。')),
    h('div', { class: 'list', style: 'margin-top:14px' },
      h('a', { class: 'list-item', href: '#/library' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, '單字及文法管理'), h('span', { class: 'li-sub' }, '在圖書館新增、編輯、刪除'))),
      h('a', { class: 'list-item', href: '#/me' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, '學習設定'))),
      h('a', { class: 'list-item', href: '#/data' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, '資料備份'))),
      h('a', { class: 'list-item', href: '#/changelog' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, '網站更新紀錄'))),
      h('a', { class: 'list-item', href: '#/records' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, '歌曲管理'), h('span', { class: 'li-sub' }, '唱片行：新增、時間軸編輯、匯入匯出'))),
      h('a', { class: 'list-item', href: '#/cinema' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, '影音管理'), h('span', { class: 'li-sub' }, '電影院：新增、時間軸編輯、匯入匯出'))),
      h('a', { class: 'list-item', href: '#/adventure' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, '冒險關卡管理'), h('span', { class: 'li-sub' }, '內建章節在 content/adventure/；自訂章節在上方匯入與編輯'))),
      h('a', { class: 'list-item', href: '#/talk' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, '會話情境管理'), h('span', { class: 'li-sub' }, '內建情境在 content/talk/；自訂情境在上方匯入與編輯'))),
      h('a', { class: 'list-item', href: '#/shop' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, '家具及商店'), h('span', { class: 'li-sub' }, '目錄與價格在 content/shop/catalog.json（照 SOP.md 修改）')))),
    h('div', { class: 'card stack', style: 'margin-top:14px' }, h('h2', null, 'AI 自動化與跨裝置同步'),
      ...AI.PROVIDERS.map((p) => h('div', null, h('p', { style: 'margin:0' }, h('strong', null, p.name), ' ', h('span', { class: p.enabled ? 'badge badge-ok' : 'badge badge-dev' }, p.enabled ? '可使用' : '尚未啟用')), h('p', { class: 'muted small', style: 'margin:2px 0 0' }, p.note))),
      h('details', null, h('summary', null, '每日教材自動化流程（目前以手動完成，見 SOP.md）'), h('ol', { class: 'small' }, ...AI.PIPELINE.map((x) => h('li', null, x)))),
      h('p', { style: 'margin:0' }, h('strong', null, '跨裝置同步'), ' ', h('span', { class: 'badge badge-dev' }, '尚未啟用')),
      h('p', { class: 'muted small', style: 'margin:0' }, sync.status().note)));
  drawList();
  drawPacks();
}
