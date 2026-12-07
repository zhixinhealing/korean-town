// AI 提示詞產生器：產生給 GPT、Claude、Gemini 的教材提示詞，產出的 JSON 再匯回網站（零額外 API 費用）。
import { h, pageHeader, toast, clear } from '../core/ui.js';
import * as AI from '../core/ai.js';
import { THEMES, WEEKDAY_THEME } from '../core/content.js';
import { today } from '../core/date.js';
import { LEVELS } from '../core/store.js';

const WHERE = { lesson: ['#/manage', '我的 › 網站管理 › 每日教材管理'], song: ['#/records', '唱片行 › 匯入 JSON'], video: ['#/cinema', '電影院 › 匯入 JSON'], adventure: ['#/adventure', '冒險中心 › 匯入關卡包'], talk: ['#/talk', '咖啡廳 › 匯入情境包'] };

export async function render({ app, query }) {
  let type = AI.TYPES[query.type] ? query.type : 'lesson';
  const typeSel = h('select', { class: 'select', 'aria-label': '教材類型' }, ...Object.entries(AI.TYPES).map(([k, v]) => h('option', { value: k, selected: k === type }, v.name)));
  const form = h('div');
  const out = h('div');
  const inp = (attrs) => h('input', { class: 'input', type: 'text', ...attrs });
  const field = (label, el, hint) => h('label', { class: 'field' }, h('span', null, label, hint ? h('em', { class: 'muted', style: 'font-style:normal' }, `（${hint}）`) : null), el);
  let f = {};

  const drawForm = () => {
    clear(form); clear(out);
    const d = today();
    const wd = new Date().getDay();
    f = {
      date: inp({ type: 'date', value: d }), theme: h('select', { class: 'select' }, ...Object.entries(THEMES).map(([k, v]) => h('option', { value: k, selected: k === WEEKDAY_THEME[wd] }, v))),
      level: h('select', { class: 'select' }, h('option', { value: '' }, '依我的程度測試結果'), ...LEVELS.map((l) => h('option', { value: l }, l))),
      topic: inp({ placeholder: type === 'lesson' ? '例：冬天的咖啡廳、首爾地鐵' : type === 'song' ? '例：歌名／歌手' : type === 'video' ? '例：影片標題／頻道' : '例：在韓國看醫生' }),
      url: inp({ inputmode: 'url', placeholder: 'https://www.youtube.com/watch?v=…' }), count: inp({ type: 'number', min: '1', max: '10', value: type === 'adventure' ? '5' : '3' }),
      lines: h('textarea', { class: 'textarea', lang: 'ko', placeholder: '一行一句，可以在前面加時間，例：0:12 오늘도 너를 기다려' })
    };
    if (type === 'lesson') form.append(h('div', { class: 'row gap' }, h('div', { class: 'grow' }, field('日期', f.date)), h('div', { class: 'grow' }, field('主題', f.theme))));
    form.append(field('程度', f.level));
    form.append(field(type === 'song' ? '歌曲' : type === 'video' ? '影片' : '主題方向', f.topic));
    if (type === 'song' || type === 'video') form.append(field('YouTube 網址', f.url), field(type === 'song' ? '歌詞短句' : '台詞短句', f.lines, '請只貼你自己輸入、學習需要的短句'));
    if (type === 'adventure' || type === 'talk') form.append(field(type === 'adventure' ? '關卡數' : '情境數', f.count));
  };
  typeSel.addEventListener('change', () => { type = typeSel.value; drawForm(); });
  drawForm();

  const gen = h('button', { class: 'btn btn-primary btn-block', type: 'button' }, '產生提示詞');
  gen.addEventListener('click', async () => {
    const p = await AI.buildPrompt(type, { date: f.date.value, theme: f.theme.value, level: f.level.value, topic: f.topic.value.trim(), url: f.url.value.trim(), count: f.count.value, lines: f.lines.value.trim() });
    const ta = h('textarea', { class: 'textarea', readonly: true, style: 'min-height:260px;font-size:13px' }); ta.value = p;
    const copyBtn = h('button', { class: 'btn btn-soft', type: 'button' }, '複製提示詞');
    copyBtn.addEventListener('click', async () => { try { await navigator.clipboard.writeText(p); toast('已複製，貼到 GPT、Claude 或 Gemini 即可'); } catch { ta.select(); toast('請手動複製（已選取全文）'); } });
    const [href, where] = WHERE[type];
    clear(out).append(h('div', { class: 'card stack' }, h('h2', null, '提示詞'), ta, copyBtn,
      h('ol', { class: 'small' }, h('li', null, '複製提示詞，貼到你的 GPT、Claude 或 Gemini。'), h('li', null, '把 AI 回覆的 JSON 存成 .json 檔（或直接複製文字）。'), h('li', null, '到「', h('a', { href }, where), '」匯入。網站會先檢查格式，有問題會列出原因。'), h('li', null, '匯入後請自己檢查一次韓文與翻譯；AI 可能出錯。'))));
    out.scrollIntoView();
  });

  app.append(pageHeader('AI 提示詞產生器', '프롬프트', '#/manage'),
    h('p', { class: 'note' }, '網站不會呼叫付費 AI API。這裡產生的提示詞可以直接貼到你已訂閱的 GPT、Claude 或 Gemini，產出的教材 JSON 再匯回網站。提示詞會自動帶入你的程度與最近學過的單字。'),
    h('div', { class: 'card' }, field('教材類型', typeSel), form, gen), out);
}
