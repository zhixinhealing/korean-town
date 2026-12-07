// 屋頂・韓文日記：自由書寫、保留原始版本與修正版本並比較差異、AI 修正提示詞（複製到自己的 AI 訂閱使用）。
import { h, pageHeader, toast, confirmDialog, download, clear } from '../core/ui.js';
import * as art from '../core/art.js';
import * as db from '../core/db.js';
import * as store from '../core/store.js';
import { today, nowIso, prettyDate } from '../core/date.js';

const MOODS = ['開心', '平靜', '期待', '疲累', '難過', '緊張', '感謝'];

// 以字詞為單位比較兩段文字，標出刪除與新增
export function diff(a, b) {
  const A = a.split(/(\s+)/), B = b.split(/(\s+)/);
  const n = A.length, m = B.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { out.push(['same', A[i]]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push(['del', A[i]]); i++; }
    else { out.push(['add', B[j]]); j++; }
  }
  while (i < n) out.push(['del', A[i++]]);
  while (j < m) out.push(['add', B[j++]]);
  return out;
}

export function correctionPrompt(e, level) {
  return `請扮演親切的韓文老師，幫我修改下面這篇韓文日記。我是臺灣人，使用臺灣繁體中文，目前韓文程度約為「${level}」。

【我想表達的意思（中文）】
${e.zhIntent || '（未填寫）'}

【我寫的韓文】
${e.ko}

請依照以下格式回覆：
1. 修正後的韓文（保留我的原意，只修正錯誤，盡量不要整段改寫）
2. 逐句說明錯誤原因（文法、助詞、用字、語尾）
3. 更自然的口語說法（半語與해요體各一句）
4. 值得記住的 3 個表達，附中文意思
不確定的地方請直接說明，不要編造。`;
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('已複製提示詞，貼到 GPT、Claude 或 Gemini 即可'); return true; } catch { return false; }
}

export async function render({ app, params }) {
  if (params.id) return editor(app, params.id);
  await store.setLast('#/diary', '屋頂・韓文日記');
  const list = (await db.all('diary')).sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));
  const exp = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => download(`韓文日記-${today()}.json`, JSON.stringify({ app: 'korean-town', kind: 'diary-export', exportedAt: nowIso(), items: list }, null, 1)) }, '匯出日記');
  app.append(pageHeader('屋頂・韓文日記', '옥상'), art.interiorBanner('rooftop'),
    h('div', { class: 'row gap', style: 'margin-bottom:12px' }, h('a', { class: 'btn btn-primary', href: '#/diary/new' }, '＋ 寫今天的日記'), list.length ? exp : null),
    list.length ? h('div', { class: 'list' }, ...list.map((e) => h('a', { class: 'list-item', href: `#/diary/${encodeURIComponent(e.id)}` },
      h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, prettyDate(e.date), e.mood ? `・${e.mood}` : ''), h('span', { class: 'li-sub', lang: 'ko' }, e.ko.slice(0, 40))),
      (e.revisions || []).length ? h('span', { class: 'badge badge-ok' }, `已修正 ${e.revisions.length} 次`) : null)))
      : h('div', { class: 'empty' }, h('p', null, '還沒有日記。用今天學到的單字寫一兩句就很好！')),
    h('p', { class: 'note', style: 'margin-top:14px' }, '修改後會保留原始版本，方便比較進步。AI 文法修正：按「產生 AI 修正提示詞」，複製到你自己的 GPT、Claude 或 Gemini 使用，不需要額外的 API 費用；把修正結果貼回「修正版本」即可。'));
}

async function editor(app, id) {
  const isNew = id === 'new';
  const e = isNew ? { id: 'd-' + Date.now(), date: today(), mood: '', ko: '', zhIntent: '', learned: '', wantWords: '', wantGrammar: '', reflection: '', revisions: [], createdAt: nowIso() } : await db.get('diary', id);
  if (!e) { app.append(pageHeader('找不到日記', null, '#/diary')); return; }
  const profile = await store.getProfile();
  const level = profile.levels ? store.LEVELS[profile.levels.overall] : '初中級';
  const locked = (e.revisions || []).length > 0;
  const f = (tag, v, attrs = {}) => { const el = h(tag, { class: tag === 'textarea' ? 'textarea' : 'input', ...attrs }); el.value = v || ''; return el; };
  const fields = {
    date: f('input', e.date, { type: 'date' }), mood: h('select', { class: 'select' }, h('option', { value: '' }, '選擇心情'), ...MOODS.map((m) => h('option', { value: m, selected: e.mood === m }, m))),
    ko: f('textarea', e.ko, { lang: 'ko', style: 'min-height:140px', readonly: locked }), zhIntent: f('textarea', e.zhIntent), learned: f('input', e.learned, { lang: 'ko' }),
    wantWords: f('input', e.wantWords, { lang: 'ko' }), wantGrammar: f('input', e.wantGrammar, { lang: 'ko' }), reflection: f('textarea', e.reflection)
  };
  const field = (label, el, hint) => h('label', { class: 'field' }, h('span', null, label, hint ? h('em', { class: 'muted', style: 'font-style:normal' }, `（${hint}）`) : null), el);
  const save = async () => {
    if (!fields.ko.value.trim()) { toast('請先寫一點韓文'); return false; }
    Object.assign(e, { date: fields.date.value || today(), mood: fields.mood.value, ko: fields.ko.value.trim(), zhIntent: fields.zhIntent.value.trim(), learned: fields.learned.value.trim(), wantWords: fields.wantWords.value.trim(), wantGrammar: fields.wantGrammar.value.trim(), reflection: fields.reflection.value.trim() });
    await db.put('diary', e);
    const g = await store.grant('diaryEntry', e.date);
    toast(g ? `已儲存日記，獲得 ${g.coins} 金幣` : '已儲存');
    return true;
  };

  const promptBox = h('div');
  const showPrompt = async () => {
    if (!(await save())) return;
    const p = correctionPrompt(e, level);
    const ta = h('textarea', { class: 'textarea', readonly: true, style: 'min-height:200px;font-size:13px' }); ta.value = p;
    clear(promptBox).append(h('div', { class: 'card' }, h('h3', null, 'AI 修正提示詞'), ta,
      h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: async () => { if (!(await copy(p))) { ta.select(); toast('請手動複製（已選取全文）'); } } }, '複製')));
  };

  const revKo = h('textarea', { class: 'textarea', lang: 'ko', style: 'min-height:110px', placeholder: '貼上或輸入修正後的韓文…' });
  const revNote = h('textarea', { class: 'textarea', style: 'min-height:70px', placeholder: '錯誤原因、學到的重點…' });
  const revList = h('div', { class: 'stack' });
  const drawRevs = () => {
    clear(revList);
    for (const [k, r] of (e.revisions || []).entries()) {
      const prev = k === 0 ? e.ko : e.revisions[k - 1].ko;
      revList.append(h('div', { class: 'card' }, h('h3', null, `修正版本 ${k + 1}`, h('span', { class: 'muted small', style: 'font-weight:400' }, `　${new Date(r.at).toLocaleString('zh-TW')}`)),
        h('p', { class: 'diff', lang: 'ko' }, ...diff(prev, r.ko).map(([t, s]) => t === 'same' ? s : h(t === 'del' ? 'del' : 'ins', null, s))),
        r.note ? h('p', { class: 'small' }, r.note) : null));
    }
  };
  drawRevs();
  const addRev = h('button', { class: 'btn btn-soft', type: 'button' }, '儲存修正版本');
  addRev.addEventListener('click', async () => {
    if (!revKo.value.trim()) { toast('請輸入修正後的韓文'); return; }
    if (!(await save())) return;
    e.revisions = [...(e.revisions || []), { ko: revKo.value.trim(), note: revNote.value.trim(), at: nowIso() }];
    await db.put('diary', e);
    fields.ko.readOnly = true; revKo.value = ''; revNote.value = '';
    drawRevs(); toast('已保存修正版本，原始版本會保留');
  });
  const del = isNew ? null : h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => {
    if (!(await confirmDialog({ title: '刪除這篇日記？', message: '原始版本與所有修正版本都會刪除。', confirmText: '刪除', danger: true }))) return;
    await db.del('diary', e.id); location.hash = '#/diary';
  } }, '刪除日記');

  app.append(pageHeader(isNew ? '寫日記' : prettyDate(e.date), '일기', '#/diary'),
    h('div', { class: 'card' },
      h('div', { class: 'row gap' }, h('div', { class: 'grow' }, field('日期', fields.date)), h('div', { class: 'grow' }, field('今日心情', fields.mood))),
      field('今日韓文日記', fields.ko, locked ? '已有修正版本，原始版本已鎖定保存' : null), field('中文原意', fields.zhIntent, '寫下想表達的意思，方便修正'),
      field('今日學到的表達', fields.learned), field('想使用的單字', fields.wantWords), field('想使用的文法', fields.wantGrammar), field('個人感想', fields.reflection),
      h('div', { class: 'row gap' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => { if (await save()) { if (isNew) location.hash = `#/diary/${encodeURIComponent(e.id)}`; } } }, '儲存'),
        h('button', { class: 'btn btn-soft', type: 'button', onclick: showPrompt }, '產生 AI 修正提示詞'), del)),
    promptBox,
    h('div', { class: 'card' }, h('h2', null, '修正後的韓文'), h('p', { class: 'muted small' }, '可以貼上 AI 或老師的修正。每次修正都會另存新版本，並標出和上一版的差異。'),
      field('修正版本', revKo), field('說明', revNote), addRev),
    revList);
}
