// 網站管理：每日教材匯入與編輯（JSON）、單字與文法管理入口；其他管理功能標示開發中
import { h, pageHeader, toast, confirmDialog, download, pickFile, readFileText, clear, devBadge } from '../core/ui.js';
import * as db from '../core/db.js';
import { validateLesson } from '../core/validate.js';
import { fetchJSON } from '../core/content.js';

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

  const stripMeta = (L) => { const { updatedAt, origin, importedAt, ...rest } = L; return rest; };

  const saveLessons = async (text) => {
    clear(result);
    let obj;
    try { obj = JSON.parse(text); } catch (e) { result.append(h('p', { class: 'feedback bad' }, 'JSON 格式錯誤：' + e.message)); return; }
    const list = Array.isArray(obj) ? obj : (obj.kind === 'lessons-export' ? obj.items : [obj]);
    let ok = 0;
    for (const L of list) {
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
    if (ok) { toast(`完成 ${ok} 篇教材`); drawList(); }
  };

  app.append(pageHeader('網站管理', '관리', '#/me'),
    h('div', { class: 'card stack' }, h('h2', null, '每日教材管理'),
      h('p', { class: 'small' }, '可以匯入 GPT、Gemini 等工具依照教材格式產生的 JSON。匯入前會自動檢查格式；引用真實文章時必須附上來源網址。'),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => { const f = await pickFile(); if (f) await saveLessons(await readFileText(f)); } }, '選擇 JSON 檔匯入'),
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => download('教材範本.json', JSON.stringify(await fetchJSON('templates/lesson.template.json'), null, 2)) }, '下載教材範本')),
      editor,
      h('div', { class: 'row gap' },
        h('button', { class: 'btn btn-soft', type: 'button', onclick: () => saveLessons(editor.value) }, '檢查並儲存貼上的 JSON'),
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { editor.value = ''; clear(result); } }, '清空')),
      result,
      h('h3', null, '已匯入的教材'), listEl,
      h('p', { class: 'note' }, '匯入的教材存在這台裝置。想讓每台裝置都看得到，請照 SOP.md 把教材 JSON 放進 GitHub 的 content/lessons/ 資料夾。')),
    h('div', { class: 'list', style: 'margin-top:14px' },
      h('a', { class: 'list-item', href: '#/library' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, '單字及文法管理'), h('span', { class: 'li-sub' }, '在圖書館新增、編輯、刪除'))),
      h('a', { class: 'list-item', href: '#/me' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, '學習設定'))),
      h('a', { class: 'list-item', href: '#/data' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, '資料備份'))),
      h('a', { class: 'list-item', href: '#/changelog' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, '網站更新紀錄'))),
      ...[['歌曲管理', 'V0.2'], ['影音管理', 'V0.2 之後'], ['題庫管理', 'V0.3'], ['冒險關卡管理', 'V0.3'], ['家具及商店管理', 'V0.5']].map(([t, v]) =>
        h('div', { class: 'list-item', style: 'background:var(--warm-gray);box-shadow:none' }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, t)), devBadge(`開發中・${v}`)))));
  drawList();
}
