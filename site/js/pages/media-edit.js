// 影音時間軸編輯器（唱片行與電影院共用）：基本資料、片段時間、短句、翻譯、單字、文法、題目，可預覽與排序。
import { h, pageHeader, toast, confirmDialog, download, pickFile, clear, ensureCss } from '../core/ui.js';
import * as M from '../core/media.js';
import { createPlayer, parseYouTubeId } from '../core/youtube.js';

const splitLines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);
const cells = (line) => line.split('|').map((x) => x.trim());

// 文字格式 ↔ 資料
const wordsToText = (ws) => (ws || []).map((w) => [w.lemma, w.meaning, w.pos || '', w.pronunciation || '', (w.example && w.example.ko) || '', (w.example && w.example.zh) || ''].join(' | ').replace(/( \| )+$/, '')).join('\n');
const textToWords = (t) => splitLines(t).map((l) => { const [lemma, meaning, pos, pronunciation, eko, ezh] = cells(l); return { lemma, meaning: meaning || '', pos: pos || '', pronunciation: pronunciation || '', example: eko ? { ko: eko, zh: ezh || '' } : null }; }).filter((w) => w.lemma);
const grammarToText = (gs) => (gs || []).map((g) => [g.form, g.meaning, g.note || ''].join(' | ').replace(/( \| )+$/, '')).join('\n');
const textToGrammar = (t) => splitLines(t).map((l) => { const [form, meaning, note] = cells(l); return { form, meaning: meaning || '', note: note || '' }; }).filter((g) => g.form);
const quizToText = (qs) => (qs || []).filter((q) => q.type === 'choice').map((q) => [q.prompt, q.options[q.answer], ...q.options.filter((_, i) => i !== q.answer)].join(' | ')).join('\n');
const textToQuiz = (t, segId) => splitLines(t).map((l, i) => { const [prompt, right, ...wrong] = cells(l); return right && wrong.length ? { id: `${segId}-q${i}`, type: 'choice', prompt, options: [right, ...wrong], answer: 0 } : null; }).filter(Boolean);

async function imageToDataUrl(file, max = 480) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  } finally { URL.revokeObjectURL(url); }
}

export async function render({ app, params }) {
  ensureCss('css/media.css'); ensureCss('css/lesson.css');
  const isNew = params.id.startsWith('new-');
  let m = isNew ? M.blankMedia(params.id === 'new-video' ? 'video' : 'song') : await M.getMedia(params.id);
  if (!m) { app.append(pageHeader('找不到教材', null, '#/records'), h('p', null, '這筆資料可能已被刪除。')); return; }
  const isVideo = m.type === 'video';
  const back = isVideo ? '#/cinema' : '#/records';
  let player = null;
  let dirty = false;

  const inp = (v, attrs = {}) => { const e = h('input', { class: 'input', type: 'text', ...attrs }); e.value = v ?? ''; e.addEventListener('input', () => { dirty = true; }); return e; };
  const ta = (v, attrs = {}) => { const e = h('textarea', { class: 'textarea', ...attrs }); e.value = v ?? ''; e.addEventListener('input', () => { dirty = true; }); return e; };
  const sel = (v, opts, label) => h('select', { class: 'select', 'aria-label': label }, h('option', { value: '' }, '未分類'), ...opts.map((o) => h('option', { value: o, selected: o === v }, o)));
  const field = (label, el, hint) => h('label', { class: 'field' }, h('span', null, label, hint ? h('em', { class: 'muted', style: 'font-style:normal' }, `（${hint}）`) : null), el);

  // ---- 基本資料 ----
  const f = {
    ko: inp(m.title.ko, { lang: 'ko' }), alt: inp(m.title.alt), artist: inp(m.artist), youtube: inp(m.youtube, { inputmode: 'url', placeholder: 'https://www.youtube.com/watch?v=…' }),
    category: sel(m.category, isVideo ? M.VIDEO_CATEGORIES : M.SONG_CATEGORIES, '分類'), difficulty: sel(m.difficulty, M.DIFFICULTY, '學習難度'), notes: ta(m.notes)
  };
  const coverImg = h('img', { class: 'media-thumb', alt: '封面', src: m.cover || '', hidden: !m.cover });
  const coverBtn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '上傳封面圖片');
  coverBtn.addEventListener('click', async () => { const file = await pickFile('image/*'); if (!file) return; m.cover = await imageToDataUrl(file); coverImg.src = m.cover; coverImg.hidden = false; dirty = true; });
  const coverDel = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { m.cover = null; coverImg.hidden = true; dirty = true; } }, '移除封面');

  // ---- 預覽播放器 ----
  const playerBox = h('div', { class: 'video-box' }, h('div', { id: 'edit-player' }));
  const playerMsg = h('p', { class: 'muted small' });
  const loadPlayer = async () => {
    const id = parseYouTubeId(f.youtube.value);
    if (player) { player.destroy(); player = null; }
    clear(playerBox).append(h('div', { id: 'edit-player' }));
    if (!id) { playerMsg.textContent = '貼上 YouTube 網址後按「載入影片」，就能邊看邊設定片段時間。'; return; }
    playerMsg.textContent = '載入中…';
    try {
      player = await createPlayer(document.getElementById('edit-player'), id, { onError: (msg) => { playerMsg.textContent = msg; } });
      if (player.ready) playerMsg.textContent = '可以播放影片，並在片段裡按「用目前時間」設定開始與結束。';
    } catch (e) { playerMsg.textContent = e.message; }
  };
  const nowTime = () => (player && player.ready ? Math.round(player.time() * 10) / 10 : null);

  // ---- 片段 ----
  const segBox = h('div', { class: 'seg-list' });
  const segForms = [];
  const readSeg = (s, fm) => ({
    ...s, start: M.parseTime(fm.start.value) ?? 0, end: M.parseTime(fm.end.value) ?? 0, ko: fm.ko.value.trim(), zh: fm.zh.value.trim(), chorus: fm.chorus.checked,
    words: textToWords(fm.words.value), grammar: textToGrammar(fm.grammar.value), quiz: textToQuiz(fm.quiz.value, s.id),
    speech: isVideo && (fm.note.value || fm.polite.value || fm.casual.value) ? { note: fm.note.value.trim(), polite: fm.polite.value.trim(), casual: fm.casual.value.trim() } : null
  });
  const collect = () => segForms.map(({ s, fm }) => readSeg(s, fm));
  const drawSegs = () => {
    segForms.length = 0;
    clear(segBox);
    m.segments.forEach((s, i) => {
      const fm = {
        start: inp(M.fmtTime(s.start), { 'aria-label': '開始時間', inputmode: 'decimal' }), end: inp(M.fmtTime(s.end), { 'aria-label': '結束時間', inputmode: 'decimal' }),
        ko: ta(s.ko, { lang: 'ko', style: 'min-height:60px' }), zh: ta(s.zh, { style: 'min-height:60px' }), chorus: h('input', { type: 'checkbox', checked: !!s.chorus }),
        words: ta(wordsToText(s.words), { style: 'min-height:70px' }), grammar: ta(grammarToText(s.grammar), { style: 'min-height:60px' }), quiz: ta(quizToText(s.quiz), { style: 'min-height:60px' }),
        note: inp(s.speech && s.speech.note), polite: inp(s.speech && s.speech.polite, { lang: 'ko' }), casual: inp(s.speech && s.speech.casual, { lang: 'ko' })
      };
      segForms.push({ s, fm });
      const setNow = (which) => { const t = nowTime(); if (t === null) { toast('請先載入並播放影片'); return; } fm[which].value = M.fmtTime(t); dirty = true; };
      const move = (d) => { m.segments = collect(); const j = i + d; if (j < 0 || j >= m.segments.length) return; [m.segments[i], m.segments[j]] = [m.segments[j], m.segments[i]]; dirty = true; drawSegs(); };
      segBox.append(h('details', { class: 'card seg-edit', open: i === m.segments.length - 1 && !s.ko },
        h('summary', null, h('span', { class: 'px' }, `${i + 1}.`), ' ', h('span', { class: 'muted small' }, `${M.fmtTime(s.start)}–${M.fmtTime(s.end)}`), ' ', h('span', { lang: 'ko' }, s.ko || '（新片段）'), s.chorus ? h('span', { class: 'chip' }, '副歌') : null),
        h('div', { class: 'row gap' },
          h('div', { class: 'grow' }, field('開始', fm.start, '分:秒')), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => setNow('start') }, '用目前時間'),
          h('div', { class: 'grow' }, field('結束', fm.end, '分:秒')), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => setNow('end') }, '用目前時間')),
        field('韓文短句', fm.ko), field('中文意思', fm.zh),
        isVideo ? null : h('label', { class: 'row gap', style: 'min-height:40px' }, fm.chorus, '這是副歌（副歌重點模式會使用）'),
        field('對應單字', fm.words, '一行一個：原形 | 中文 | 詞性 | 發音 | 例句韓文 | 例句中文，後面可省略'),
        field('對應文法', fm.grammar, '一行一個：文法 | 中文意思 | 說明'),
        isVideo ? h('div', null, field('口語用法說明', fm.note), field('敬語說法', fm.polite), field('半語說法', fm.casual)) : null,
        field('測驗題目', fm.quiz, '一行一題：題目 | 正確答案 | 錯誤選項 | 錯誤選項'),
        h('div', { class: 'row gap' },
          h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: () => { const st = M.parseTime(fm.start.value) ?? 0; if (player && player.ready) { player.seek(st); player.play(); } else toast('沒有載入影片，無法預覽'); } }, '預覽這一段'),
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => move(-1) }, '上移'),
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => move(1) }, '下移'),
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: async () => {
            if (!(await confirmDialog({ title: '刪除這個片段？', confirmText: '刪除', danger: true }))) return;
            m.segments = collect(); m.segments.splice(i, 1); dirty = true; drawSegs();
          } }, '刪除'))));
    });
  };
  drawSegs();

  const addSeg = h('button', { class: 'btn btn-soft btn-block', type: 'button' }, '＋ 新增片段');
  addSeg.addEventListener('click', () => {
    m.segments = collect();
    const last = m.segments[m.segments.length - 1];
    const st = nowTime() ?? (last ? last.end : 0);
    m.segments.push(M.blankSegment(st)); dirty = true; drawSegs();
  });

  const build = () => ({ ...m, title: { ko: f.ko.value.trim(), alt: f.alt.value.trim() }, artist: f.artist.value.trim(), youtube: f.youtube.value.trim(),
    category: f.category.value, difficulty: f.difficulty.value, notes: f.notes.value, segments: collect() });

  const save = h('button', { class: 'btn btn-primary btn-block', type: 'button' }, '儲存');
  save.addEventListener('click', async () => {
    const data = build();
    if (!data.title.ko) { toast('請填寫韓文名稱'); f.ko.focus(); return; }
    const bad = data.segments.findIndex((s) => s.end <= s.start || !s.ko);
    if (bad >= 0) { toast(`第 ${bad + 1} 個片段：請填韓文短句，且結束時間要晚於開始時間`, 5000); return; }
    await M.saveMedia(data); m = await M.getMedia(data.id); dirty = false;
    toast('已儲存');
    location.hash = `#/media/${encodeURIComponent(data.id)}`;
  });
  const exp = h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { const d = build(); download(`${d.title.ko || 'media'}.json`, JSON.stringify(d, null, 1)); } }, '匯出這份 JSON');
  const del = isNew ? null : h('button', { class: 'btn btn-ghost', type: 'button' }, '刪除整份教材');
  if (del) del.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: `刪除「${m.title.ko}」？`, message: '時間軸與學習進度會一起刪除；已收進單字庫的單字會保留。', confirmText: '刪除', danger: true }))) return;
    await M.deleteMedia(m.id); toast('已刪除'); location.hash = back;
  });

  app.append(pageHeader(isNew ? `新增${isVideo ? '影片' : '歌曲'}` : '編輯時間軸', isVideo ? '영상 편집' : '노래 편집', back),
    h('div', { class: 'card' }, h('h2', null, '基本資料'),
      field(isVideo ? '韓文標題' : '韓文歌名', f.ko, '必填'), field(isVideo ? '中文或英文標題' : '中文或英文歌名', f.alt), field(isVideo ? '頻道或節目' : '歌手', f.artist),
      field('YouTube 網址', f.youtube),
      h('div', { class: 'row gap' }, h('div', { class: 'grow' }, field('分類', f.category)), h('div', { class: 'grow' }, field('學習難度', f.difficulty))),
      h('div', { class: 'row gap', style: 'margin-bottom:12px' }, coverImg, coverBtn, coverDel),
      field('備註', f.notes)),
    h('div', { class: 'card' }, h('h2', null, '影片預覽'), playerBox, playerMsg,
      h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: loadPlayer }, '載入影片')),
    h('h2', { class: 'section-title' }, `時間軸片段（${m.segments.length}）`),
    h('p', { class: 'muted small', style: 'margin:0 4px 8px' }, `${isVideo ? '台詞' : '歌詞'}請只輸入學習需要的短句。片段會依開始時間自動排序。`),
    segBox, addSeg,
    h('div', { class: 'lesson-actions' }, save, h('div', { class: 'row gap' }, exp, del)));
  loadPlayer();
  return () => { if (player) player.destroy(); if (dirty) console.info('離開編輯器時有未儲存的變更'); };
}
