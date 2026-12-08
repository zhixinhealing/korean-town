// 影音互動學習（唱片行與電影院共用）：MV 播放、片段同步、互動單字卡、文法卡、學習模式與測驗。
import { h, svg, pageHeader, toast, clear, ensureCss, ICON } from '../core/ui.js';
import * as M from '../core/media.js';
import { createPlayer, thumbUrl } from '../core/youtube.js';
import { speak, ttsAvailable } from '../core/speech.js';
import { runQuiz } from '../core/quiz.js';
import { runMatch, shuffle } from '../core/games.js';
import * as art from '../core/art.js';
import * as store from '../core/store.js';
import * as lib from '../core/library.js';
import * as srs from '../core/srs.js';
import * as db from '../core/db.js';
import { nowIso } from '../core/date.js';

const MODES = { listen: '自由聆聽', line: '逐句學習', chorus: '副歌重點', custom: '自選片段' };
const PRACTICE_SONG = { pick: '聽音選字', fill: '歌詞填空', match: '單字配對', grammar: '文法挑戰', shadow: '跟讀', mix: '綜合測驗' };
const PRACTICE_VIDEO = { pick: '聽力測驗', fill: '台詞填空', match: '單字配對', grammar: '文法挑戰', shadow: '跟讀', mix: '綜合測驗' };
let PRACTICE = PRACTICE_SONG;
const END_MODES = { stop: '播完：停止', one: '播完：單曲循環', next: '播完：下一首' };
let autoplayNext = false;
const lsGet = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 無痕模式等情況忽略 */ } };
const fmtShort = (t) => (t >= 9000 ? '結束' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);
const G_DISTRACT = ['表示原因或理由', '表示時間的先後', '表示推測', '表示目的', '表示經驗', '表示轉折、但是', '表示假設、如果', '表示正在進行'];

export async function render({ app, params }) {
  ensureCss('css/media.css');
  const m = await M.getMedia(params.id);
  if (!m) { app.append(pageHeader('找不到教材', null, '#/records'), h('p', null, '這筆資料可能已被刪除。')); return; }
  const isVideo = m.type === 'video';
  const selfMade = m.source && m.source.lyrics === 'none'; // 內建歌：例句為自編，不是歌詞
  PRACTICE = isVideo ? PRACTICE_VIDEO : selfMade ? { ...PRACTICE_SONG, fill: '例句填空' } : PRACTICE_SONG;
  const order = isVideo ? [] : await M.listBuiltin();
  const others = order.filter((x) => x.id !== m.id);
  const nextSong = others.length ? (order.findIndex((x) => x.id === m.id) >= 0 ? order[(order.findIndex((x) => x.id === m.id) + 1) % order.length] : others[0]) : null;
  const back = isVideo ? '#/cinema' : '#/records';
  const kindZh = isVideo ? '影片' : '歌曲';
  const settings = await store.getSettings();
  const prog = await M.getProgress(m.id);
  const segs = m.segments;
  await store.setLast(`#/media/${encodeURIComponent(m.id)}`, `${isVideo ? '電影院' : '唱片行'}・${m.title.ko}`);
  const source = { type: isVideo ? 'video' : 'song', id: m.id, title: `${kindZh}：${m.title.ko}` };

  let idx = Math.min(prog.lastSegment || 0, Math.max(segs.length - 1, 0));
  let mode = isVideo ? 'line' : 'listen', loop = false, endMode = lsGet('kt-end-mode', 'stop'), autoNext = false, showZh = settings.showTranslation;
  let range = [0, Math.max(segs.length - 1, 0)];
  let player = null;
  let pausedAtEnd = false;

  const header = pageHeader(m.title.ko, [m.title.alt, m.artist].filter(Boolean).join('・') || (isVideo ? '영상' : '노래'), back);
  if (!segs.length) {
    app.append(header, h('div', { class: 'card' }, h('p', null, '這份教材還沒有時間軸片段。'), h('a', { class: 'btn btn-primary', href: `#/media-edit/${encodeURIComponent(m.id)}` }, '開啟時間軸編輯器')));
    return;
  }

  // ---- 播放器 ----
  const videoBox = h('div', { class: 'video-box' }, h('div', { id: 'mv-player' }));
  const videoMsg = h('p', { class: 'muted small' });
  // ---- 片段顯示 ----
  const counter = h('span', { class: 'px' });
  const foxTrack = h('div', { class: 'fox-track', 'aria-hidden': 'true' }, h('div', { class: 'fox-fill' }), h('div', { class: 'fox-runner' }, art.foxEl('happy', 36, 'listening')));
  const segInfo = h('p', { class: 'seg-info' });
  const segFocus = h('h3', { class: 'seg-focus' });
  const segList = h('div', { class: 'seg-list', role: 'list', 'aria-label': '段落' });
  const lineKo = h('p', { class: 'line-ko', lang: 'ko' });
  const lineZh = h('p', { class: 'line-zh' });
  const wordsEl = h('div', { class: 'word-grid' });
  const grammarEl = h('div', { class: 'stack' });
  const speechEl = h('div');

  const activeList = () => {
    if (mode === 'chorus') { const c = segs.map((s, i) => (s.chorus ? i : -1)).filter((i) => i >= 0); return c.length ? c : segs.map((_, i) => i); }
    if (mode === 'custom') return segs.map((_, i) => i).filter((i) => i >= range[0] && i <= range[1]);
    return segs.map((_, i) => i);
  };

  const markSeen = async (i) => {
    if (!prog.seen.includes(segs[i].id)) prog.seen.push(segs[i].id);
    prog.lastSegment = i;
    await M.saveProgress(prog);
    if (!prog.completed && segs.every((s) => prog.seen.includes(s.id))) await complete('看完所有片段');
  };

  const complete = async (why) => {
    prog.completed = true; prog.completedAt = prog.completedAt || nowIso();
    await M.saveProgress(prog);
    for (const w of M.collectWords(m)) { const rec = await lib.upsertVocab({ lemma: w.lemma, meaning: w.meaning, pos: w.pos, pronunciation: w.pronunciation, examples: w.example ? [{ ...w.example, label: kindZh }] : [] }, source); await srs.ensure('vocab', rec.id); }
    for (const g of M.collectGrammar(m)) { await lib.upsertGrammar({ form: g.form, meaning: g.meaning, usage: g.note }, source); await srs.ensure('grammar', lib.grammarId(g.form)); }
    const got = await store.grant(isVideo ? 'videoStudy' : 'songStudy', m.id);
    toast(`${why}！${got ? `獲得 ${got.coins} 金幣，` : ''}單字與文法已收進圖書館。`, 4000);
    drawPractice();
  };

  const say = (t) => ttsAvailable() ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': '朗讀', onclick: () => speak(t, settings.ttsRate) }, svg(ICON.speaker)) : null;

  const drawWords = (s) => {
    wordsEl.replaceChildren(...(s.words || []).map((w) => {
      const detail = h('div', { class: 'word-detail' });
      detail.hidden = true;
      const btn = h('button', { class: 'word-card', type: 'button', 'aria-expanded': 'false' }, h('span', { class: 'wc-ko', lang: 'ko' }, w.lemma), h('span', { class: 'wc-zh' }, w.meaning));
      btn.addEventListener('click', async () => {
        detail.hidden = !detail.hidden; btn.setAttribute('aria-expanded', String(!detail.hidden));
        if (detail.hidden || detail.childElementCount) return;
        const saved = await db.get('vocab', lib.vocabId(w.lemma));
        const famSel = h('select', { class: 'select', 'aria-label': '熟悉程度' }, ...store.FAMILIARITY.map((f, k) => h('option', { value: String(k), selected: saved ? (saved.familiarity ?? 0) === k : k === 1 }, f)));
        const saveBtn = h('button', { class: 'btn btn-soft btn-sm', type: 'button' }, saved ? '已在單字庫（更新熟悉程度）' : '收藏至我的單字庫');
        saveBtn.addEventListener('click', async () => {
          const rec = await lib.upsertVocab({ lemma: w.lemma, meaning: w.meaning, pos: w.pos, pronunciation: w.pronunciation, examples: w.example ? [{ ...w.example, label: kindZh }] : [] }, source);
          rec.familiarity = Number(famSel.value); await db.put('vocab', rec); await srs.ensure('vocab', rec.id);
          saveBtn.textContent = '已收藏 ✓'; toast(`「${w.lemma}」已加入單字庫`);
        });
        detail.append(h('dl', { class: 'word-dl' },
          h('dt', null, '原形'), h('dd', { lang: 'ko' }, w.lemma, ' ', say(w.lemma)),
          h('dt', null, '中文'), h('dd', null, w.meaning),
          w.pos ? [h('dt', null, '詞性'), h('dd', null, w.pos)] : null,
          w.pronunciation ? [h('dt', null, '發音'), h('dd', { lang: 'ko' }, w.pronunciation)] : null,
          w.collocations && w.collocations.length ? [h('dt', null, '常見搭配'), h('dd', { lang: 'ko' }, w.collocations.join('、'))] : null,
          w.conjugations && w.conjugations.length ? [h('dt', null, '活用'), h('dd', { lang: 'ko' }, w.conjugations.join('、'))] : null,
          w.example ? [h('dt', null, '例句'), h('dd', null, h('span', { lang: 'ko' }, w.example.ko), h('br'), h('span', { class: 'muted' }, w.example.zh))] : null),
          h('label', { class: 'field' }, h('span', null, '熟悉程度'), famSel), saveBtn);
      });
      return h('div', { class: 'word-wrap' }, btn, detail);
    }));
    if (!(s.words || []).length) wordsEl.replaceChildren(h('p', { class: 'muted small' }, '這一段沒有標記單字。'));
  };

  const show = (i) => {
    idx = i;
    const s = segs[i];
    const list = activeList();
    counter.textContent = `${i + 1} / ${segs.length}`;
    const pct = segs.length > 1 ? (i / (segs.length - 1)) * 100 : 100;
    foxTrack.firstChild.style.width = pct + '%';
    foxTrack.lastChild.style.left = `calc(${pct}% - 18px)`;
    segInfo.replaceChildren(h('span', { class: 'chip chip-on' }, `第 ${i + 1} 段${s.label ? '・' + s.label : ''}`), ' ', h('span', { class: 'muted small' }, `${fmtShort(s.start)}–${fmtShort(s.end)}`));
    segFocus.textContent = s.focus || '';
    segFocus.hidden = !s.focus;
    segList.querySelectorAll('[data-i]').forEach((b) => { const on = Number(b.dataset.i) === i; b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'true' : 'false'); });
    lineKo.replaceChildren(...[selfMade ? h('span', { class: 'chip self-made' }, '自編例句（非歌詞）') : null, selfMade ? h('br') : null, s.ko, ' ', say(s.ko)].filter(Boolean));
    lineZh.textContent = s.zh || '';
    lineZh.hidden = !showZh;
    drawWords(s);
    grammarEl.replaceChildren(...((s.grammar || []).length ? s.grammar.map((g) => h('div', { class: 'grammar-card' }, h('strong', { lang: 'ko' }, g.form), '　', g.meaning, g.note ? h('p', { class: 'muted small', style: 'margin:4px 0 0' }, g.note) : null)) : [h('p', { class: 'muted small' }, '這一段沒有標記文法。')]));
    speechEl.replaceChildren(s.speech ? h('div', { class: 'card' }, h('h3', null, '口語用法與敬語・半語'), s.speech.note ? h('p', null, s.speech.note) : null,
      s.speech.polite ? h('p', null, h('span', { class: 'chip' }, '敬語'), ' ', h('span', { lang: 'ko' }, s.speech.polite), ' ', say(s.speech.polite)) : null,
      s.speech.casual ? h('p', null, h('span', { class: 'chip chip-on' }, '半語'), ' ', h('span', { lang: 'ko' }, s.speech.casual), ' ', say(s.speech.casual)) : null) : '');
    prevBtn.disabled = list.indexOf(i) <= 0;
    nextBtn.disabled = list.indexOf(i) === list.length - 1;
    markSeen(i);
  };

  const goTo = (i, play = true) => {
    show(i);
    pausedAtEnd = false;
    if (player && player.ready) { player.seek(segs[i].start); if (play) player.play(); }
    else if (play && ttsAvailable()) speak(segs[i].ko, settings.ttsRate);
  };

  // ---- 控制列 ----
  const unit = isVideo ? '句' : '段';
  const prevBtn = h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { const l = activeList(); const k = l.indexOf(idx); if (k > 0) goTo(l[k - 1]); } }, `◀ 上一${unit}`);
  const nextBtn = h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { const l = activeList(); const k = l.indexOf(idx); if (k < l.length - 1) goTo(l[k + 1]); } }, `下一${unit} ▶`);
  const replayBtn = h('button', { class: 'btn btn-soft', type: 'button', onclick: () => goTo(idx) }, `從頭播這${unit}`);
  const playBtn = h('button', { class: 'btn btn-primary play-btn', type: 'button', 'aria-label': '播放' }, '▶ 播放');
  const setPlayIcon = (on) => { playBtn.textContent = on ? '❚❚ 暫停' : '▶ 播放'; playBtn.setAttribute('aria-label', on ? '暫停' : '播放'); };
  playBtn.addEventListener('click', () => {
    if (player && player.ready) { if (player.playing()) player.pause(); else { pausedAtEnd = false; player.play(); } }
    else goTo(idx);
  });
  const loopBtn = h('button', { class: 'btn btn-ghost', type: 'button', 'aria-pressed': 'false' }, `🔂 重複這${unit}：關`);
  loopBtn.addEventListener('click', () => { loop = !loop; loopBtn.textContent = `🔂 重複這${unit}：${loop ? '開' : '關'}`; loopBtn.setAttribute('aria-pressed', String(loop)); loopBtn.classList.toggle('btn-soft', loop); if (loop) toast(`會一直重播第 ${idx + 1} ${unit}，再按一次取消`); });
  const endSel = h('select', { class: 'select', 'aria-label': '播完後', style: 'width:auto' }, ...Object.entries(END_MODES).filter(([k]) => k !== 'next' || others.length).map(([k, v]) => h('option', { value: k, selected: k === endMode }, v)));
  endSel.addEventListener('change', () => { endMode = endSel.value; lsSet('kt-end-mode', endMode); });
  segs.forEach((s, i) => segList.append(h('button', { class: 'seg-chip', type: 'button', role: 'listitem', 'data-i': String(i), onclick: () => goTo(i) },
    h('span', { class: 'seg-n' }, String(i + 1)), h('span', { class: 'seg-l' }, s.label || (s.ko || '').slice(0, 10)), h('span', { class: 'seg-t' }, fmtShort(s.start)))));
  const goSong = (id) => { if (player && player.playing()) autoplayNext = true; location.hash = `#/media/${encodeURIComponent(id)}`; };
  const switcher = others.length ? h('div', { class: 'card' }, h('h2', null, '換一首'),
    h('div', { class: 'song-strip' }, ...others.map((o) => h('button', { class: 'strip-item', type: 'button', onclick: () => goSong(o.id) },
      h('img', { src: thumbUrl(o.youtubeId), alt: '', loading: 'lazy' }), h('span', { class: 'strip-t', lang: 'ko' }, o.title.ko), h('span', { class: 'muted small' }, o.artist))))) : null;
  const autoBtn = h('button', { class: 'btn btn-ghost', type: 'button', 'aria-pressed': 'false' }, '播完：暫停');
  autoBtn.addEventListener('click', () => { autoNext = !autoNext; autoBtn.textContent = `播完：${autoNext ? '自動下一句' : '暫停'}`; autoBtn.setAttribute('aria-pressed', String(autoNext)); });
  const zhBtn = h('button', { class: 'btn btn-ghost', type: 'button' }, showZh ? '隱藏翻譯' : '顯示翻譯');
  zhBtn.addEventListener('click', () => { showZh = !showZh; lineZh.hidden = !showZh; zhBtn.textContent = showZh ? '隱藏翻譯' : '顯示翻譯'; });
  const rateSel = h('select', { class: 'select', 'aria-label': '播放速度', style: 'width:auto' }, ...[0.5, 0.75, 1, 1.25].map((r) => h('option', { value: String(r), selected: r === 1 }, `${r}×`)));
  rateSel.addEventListener('change', () => { if (player && player.ready) player.setRate(Number(rateSel.value)); else toast('沒有影片時無法調整播放速度'); });
  const modeSel = h('select', { class: 'select', 'aria-label': '學習模式', style: 'width:auto' }, ...Object.entries(MODES).map(([k, v]) => h('option', { value: k, selected: k === mode }, v)));
  const rangeBox = h('div', { class: 'row gap', hidden: true });
  const opt = (sel) => segs.map((s, i) => h('option', { value: String(i), selected: i === sel }, `${i + 1}. ${s.ko.slice(0, 14)}`));
  const fromSel = h('select', { class: 'select', 'aria-label': '從第幾段' }, ...opt(0));
  const toSel = h('select', { class: 'select', 'aria-label': '到第幾段' }, ...opt(segs.length - 1));
  const setRange = () => { range = [Number(fromSel.value), Math.max(Number(fromSel.value), Number(toSel.value))]; goTo(range[0], false); };
  fromSel.addEventListener('change', setRange); toSel.addEventListener('change', setRange);
  rangeBox.append(h('span', { class: 'small' }, '從'), h('div', { class: 'grow' }, fromSel), h('span', { class: 'small' }, '到'), h('div', { class: 'grow' }, toSel));
  modeSel.addEventListener('change', () => {
    mode = modeSel.value; rangeBox.hidden = mode !== 'custom';
    autoBtn.hidden = mode === 'listen';
    if (mode === 'chorus' && !segs.some((s) => s.chorus)) toast('還沒有標記副歌片段，先顯示全部片段');
    const l = activeList(); if (!l.includes(idx)) goTo(l[0], false); else show(idx);
  });

  // 播放時間同步：自由聆聽跟著影片走；其他模式播到片段結尾時暫停、循環或接下一句
  const onTime = (t) => {
    if (!player || !player.playing()) return;
    if (mode === 'listen') {
      if (loop && t >= segs[idx].end - 0.05) { player.seek(segs[idx].start); return; }
      const i = segs.findIndex((s) => t >= s.start && t < s.end);
      if (i >= 0 && i !== idx && !loop) show(i);
      return;
    }
    const s = segs[idx];
    if (t >= s.end - 0.05 && !pausedAtEnd) {
      if (loop) { player.seek(s.start); return; }
      const l = activeList(); const k = l.indexOf(idx);
      if (autoNext && k < l.length - 1) { goTo(l[k + 1]); return; }
      pausedAtEnd = true; player.pause();
    }
  };

  // ---- 練習與測驗 ----
  const practiceBox = h('div', { class: 'practice' });
  const practiceBtns = h('div', { class: 'quick-grid' });
  const playSegment = (segId) => { const i = segs.findIndex((s) => s.id === segId); if (i >= 0) goTo(i); };
  const words = M.collectWords(m), grammar = M.collectGrammar(m);

  const qPick = () => shuffle(segs.filter((s) => s.ko)).slice(0, 8).map((s) => {
    const wrong = shuffle(segs.filter((x) => x.ko && x.ko !== s.ko).map((x) => x.ko)).slice(0, 3);
    return { id: `pick-${s.id}`, type: 'choice', segId: selfMade ? undefined : s.id, tts: s.ko, prompt: selfMade ? '按喇叭聽例句，選出你聽到的句子。' : '播放片段後，選出你聽到的句子。', options: [s.ko, ...wrong], answer: 0, optionLang: 'ko', explain: s.zh };
  }).filter((q) => q.options.length >= 2);
  const qFill = () => shuffle(segs.filter((s) => s.ko && s.ko.includes(' '))).slice(0, 8).map((s) => {
    const toks = s.ko.split(/\s+/);
    const stems = (s.words || []).map((w) => w.lemma.replace(/다$/, '')).filter((x) => x.length >= 1);
    let k = toks.findIndex((t) => stems.some((st) => st && t.includes(st)));
    if (k < 0) k = toks.reduce((best, t, j) => (t.length > toks[best].length ? j : best), 0);
    const ans = toks[k].replace(/[.,!?~…]/g, '');
    const shown = toks.map((t, j) => (j === k ? '＿＿＿' : t)).join(' ');
    return { id: `fill-${s.id}`, type: 'input', segId: s.id, tts: s.ko, prompt: `${shown}\n（${s.zh || '聽聽看，填入空格'}）`, promptLang: 'ko', answers: [ans, toks[k]], explain: `完整句子：${s.ko}` };
  });
  const qGrammar = () => grammar.map((g) => {
    const wrong = shuffle([...grammar.filter((x) => x.form !== g.form).map((x) => x.meaning), ...G_DISTRACT.filter((d) => d !== g.meaning)]).filter((x, i, a) => x && x !== g.meaning && a.indexOf(x) === i).slice(0, 3);
    return { id: `gram-${g.form}`, type: 'choice', prompt: `「${g.form}」是什麼意思？`, options: [g.meaning, ...wrong], answer: 0, explain: g.note || '' };
  });
  const qCustom = () => segs.flatMap((s) => (s.quiz || []).map((q) => ({ ...q, segId: s.id, tts: s.ko })));

  const finishQuiz = async (key, res) => {
    const right = res.filter((r) => r.correct).length, total = res.filter((r) => !r.skipped).length || res.length;
    prog.modes[key] = { score: `${right}/${total}`, acc: total ? right / total : 0, at: nowIso() };
    if (!prog.bestScore || prog.modes[key].acc > prog.bestScore.acc) prog.bestScore = { mode: PRACTICE[key], score: `${right}/${total}`, acc: prog.modes[key].acc };
    await M.saveProgress(prog);
    await store.touchActivity(isVideo ? 'video' : 'song');
    clear(practiceBox).append(h('div', { class: 'card', style: 'text-align:center' }, h('h2', null, `${PRACTICE[key]}完成`), h('p', { class: 'result-big' }, `${right} / ${total}`),
      right < total ? h('p', { class: 'muted small' }, '答錯的題目已加入錯題本。') : null));
    if (key === 'mix' && !prog.completed && total && right / total >= 0.6) await complete('通過綜合測驗');
    else drawPractice();
  };
  const onAnswer = (label) => async (q, ok, given) => {
    if (!ok) await lib.addMistake({ source: isVideo ? 'video' : 'song', sourceId: m.id, sourceLabel: `${m.title.ko}・${label}`, category: label, q: { ...q, segId: undefined }, given });
  };
  const startQuiz = (key, qs) => {
    if (!qs.length) { toast('這份教材的資料不足以產生這種題目，請在時間軸編輯器補上短句、單字或文法'); return; }
    clear(practiceBox);
    runQuiz(practiceBox, qs, { ttsRate: settings.ttsRate, playSegment: player && player.ready ? playSegment : null, onAnswer: onAnswer(PRACTICE[key]), onFinish: (res) => finishQuiz(key, res), label: () => PRACTICE[key] });
    practiceBox.scrollIntoView();
  };
  const startShadow = () => {
    clear(practiceBox);
    const done = new Set();
    const finish = h('button', { class: 'btn btn-primary btn-block', type: 'button', disabled: true }, '完成跟讀');
    finish.addEventListener('click', async () => { prog.modes.shadow = { score: `${done.size}/${segs.length}`, acc: done.size / segs.length, at: nowIso() }; await M.saveProgress(prog); await store.touchActivity('shadow'); toast('跟讀完成！'); clear(practiceBox); drawPractice(); });
    practiceBox.append(h('div', { class: 'card stack' }, h('h2', null, '跟讀模式'), h('p', { class: 'small' }, '播放一句，跟著唸出來，唸完再勾選。網站不會錄音。'),
      ...segs.map((s, i) => {
        const cb = h('input', { type: 'checkbox', 'aria-label': `第 ${i + 1} 句已跟讀` });
        cb.addEventListener('change', () => { if (cb.checked) done.add(i); else done.delete(i); finish.disabled = done.size < segs.length; });
        return h('div', { class: 'shadow-row' }, h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: () => goTo(i) }, `▶ ${i + 1}`), h('span', { class: 'grow', lang: 'ko' }, s.ko), cb);
      }), finish));
    practiceBox.scrollIntoView();
  };
  const drawPractice = () => {
    practiceBtns.replaceChildren(...Object.entries(PRACTICE).map(([k, label]) => {
      const r = prog.modes[k];
      return h('button', { class: 'quick-btn', type: 'button', onclick: () => {
        if (k === 'pick') startQuiz(k, qPick());
        else if (k === 'fill') startQuiz(k, qFill());
        else if (k === 'grammar') startQuiz(k, qGrammar());
        else if (k === 'shadow') startShadow();
        else if (k === 'match') {
          const pairs = shuffle(words).slice(0, 6).map((w) => ({ ko: w.lemma, zh: w.meaning }));
          if (pairs.length < 2) { toast('至少需要 2 個標記單字才能配對'); return; }
          clear(practiceBox); runMatch(practiceBox, pairs, { title: '單字配對', onWrong: (p) => lib.addMistake({ source: isVideo ? 'video' : 'song', sourceId: m.id, sourceLabel: `${m.title.ko}・單字配對`, category: '單字', q: { id: 'match-' + p.ko, type: 'choice', prompt: `「${p.ko}」的意思是？`, options: [p.zh, ...shuffle(words.filter((w) => w.lemma !== p.ko).map((w) => w.meaning)).slice(0, 3)], answer: 0 } }),
            onFinish: (r) => finishQuiz('match', [...Array(r.total)].map((_, j) => ({ correct: j < r.correct }))) });
          practiceBox.scrollIntoView();
        } else if (k === 'mix') startQuiz(k, shuffle([...qPick().slice(0, 4), ...qFill().slice(0, 3), ...qGrammar().slice(0, 3), ...qCustom()]).slice(0, 12));
      } }, label, r ? h('span', { class: 'sr-only' }, `上次 ${r.score}`) : null, r ? h('small', { class: 'muted', style: 'display:block' }, r.score) : null);
    }));
    statusEl.replaceChildren(...[prog.completed ? h('span', { class: 'badge badge-ok' }, '已完成學習') : h('span', { class: 'muted small' }, `看完全部片段或通過綜合測驗（60%）即完成，可獲得 ${store.REWARDS[isVideo ? 'videoStudy' : 'songStudy'].coins} 金幣。`),
      prog.bestScore ? h('span', { class: 'muted small' }, `最佳成績：${prog.bestScore.mode} ${prog.bestScore.score}`) : null].filter(Boolean));
  };
  const statusEl = h('div', { class: 'row gap' });

  app.append(header,
    h('div', { class: 'player-layout' },
      h('div', { class: 'player-main' },
        m.youtubeId ? [videoBox, videoMsg] : h('p', { class: 'note' }, '這份教材沒有 YouTube 網址，可以用文字與朗讀學習。'),
        selfMade ? h('p', { class: 'muted small cc-tip' }, '歌詞請看影片裡的韓文字幕；沒出現的話，按影片右下角的 CC。下面的重點會跟著播放時間自動切換。') : null,
        h('div', { class: 'card now-card' },
          h('div', { class: 'row gap' }, h('span', { class: 'muted small' }, isVideo ? '片段' : '學習重點'), counter, h('span', { class: 'grow' }), modeSel),
          foxTrack, segList, rangeBox, segInfo, segFocus, lineKo, lineZh,
          h('div', { class: 'row gap ctrl-row transport' }, prevBtn, playBtn, nextBtn),
          h('div', { class: 'row gap ctrl-row' }, loopBtn, replayBtn, autoBtn, zhBtn),
          h('div', { class: 'row gap ctrl-row small' }, h('label', { class: 'row gap small' }, '速度', rateSel), others.length || !isVideo ? endSel : null)),
        switcher),
      h('div', { class: 'player-side' },
        h('div', { class: 'card' }, h('h2', null, '單字卡'), wordsEl),
        h('div', { class: 'card' }, h('h2', null, '文法提示'), grammarEl),
        speechEl)),
    h('div', { class: 'card', style: 'margin-top:14px' }, h('h2', null, '練習與測驗'), statusEl, practiceBtns,
      h('div', { class: 'row gap', style: 'margin-top:10px' },
        h('a', { class: 'btn btn-soft', href: `#/media-card/${encodeURIComponent(m.id)}` }, '學習成果卡'),
        h('a', { class: 'btn btn-ghost', href: `#/media-edit/${encodeURIComponent(m.id)}` }, '編輯時間軸'))),
    practiceBox);
  drawPractice();
  autoBtn.hidden = mode === 'listen';
  show(idx);

  if (m.youtubeId) {
    videoMsg.textContent = '影片載入中…';
    try {
      player = await createPlayer(document.getElementById('mv-player'), m.youtubeId, {
        onTime, captions: !isVideo, start: segs[idx].start,
        onState: (st) => {
          setPlayIcon(st === 1 || st === 3);
          if (st !== 0) return;
          if (endMode === 'one') { loop = false; goTo(0); }
          else if (endMode === 'next' && nextSong) { autoplayNext = true; toast(`下一首：${nextSong.title.ko}`); location.hash = `#/media/${encodeURIComponent(nextSong.id)}`; }
        },
        onError: (msg) => { videoMsg.textContent = msg + ' 仍可用文字與朗讀學習。'; },
        onReady: () => { videoMsg.textContent = ''; player && player.seek(segs[idx].start); }
      });
      if (player.ready) {
        videoMsg.textContent = ''; player.seek(segs[idx].start);
        if (autoplayNext) { autoplayNext = false; player.play(); } else player.pause();
      }
    } catch (e) { videoMsg.textContent = e.message + ' 仍可用文字與朗讀學習。'; }
  }
  return () => { if (player) player.destroy(); };
}
