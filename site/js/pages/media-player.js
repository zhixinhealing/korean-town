// 影音互動學習（唱片行與電影院共用）：整首播放 MV、教材隨時間顯示、整首單字、前後句、單句重複、A–B 重播、降速、練習與測驗。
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

const PRACTICE_SONG = { pick: '聽音選字', fill: '歌詞填空', match: '單字配對', grammar: '文法挑戰', shadow: '跟讀', mix: '綜合測驗' };
const PRACTICE_VIDEO = { pick: '聽力測驗', fill: '台詞填空', match: '單字配對', grammar: '文法挑戰', shadow: '跟讀', mix: '綜合測驗' };
let PRACTICE = PRACTICE_SONG;
const END_MODES = { stop: '播完：停止', one: '播完：單曲循環', next: '播完：下一首' };
const RATES = [0.5, 0.75, 1, 1.25];
let autoplayNext = false;
const lsGet = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 無痕模式等情況忽略 */ } };
const fmt = M.fmtClock;
const G_DISTRACT = ['表示原因或理由', '表示時間的先後', '表示推測', '表示目的', '表示經驗', '表示轉折、但是', '表示假設、如果', '表示正在進行'];
const SUBS_TIP = {
  official: '歌詞請看影片裡的韓文字幕；沒出現的話，按影片右下角的 CC。',
  auto: '這支 MV 只有 YouTube 自動字幕，可能不準，請專心聽並搭配學習卡。',
  inVideo: '這支是官方歌詞影片，歌詞直接顯示在影片裡。'
};

export async function render({ app, params, query = {} }) {
  ensureCss('css/media.css');
  const m = await M.getMedia(params.id);
  if (!m) { app.append(pageHeader('找不到教材', null, '#/records'), h('p', null, '這筆資料可能已被刪除。')); return; }
  const isVideo = m.type === 'video';
  const selfMade = m.source && m.source.lyrics === 'none'; // 內建歌：例句為自編，不是歌詞
  PRACTICE = isVideo ? PRACTICE_VIDEO : selfMade ? { ...PRACTICE_SONG, fill: '例句填空' } : PRACTICE_SONG;
  const order = isVideo ? [] : await M.listSongs();
  const others = order.filter((x) => x.id !== m.id);
  const pos = order.findIndex((x) => x.id === m.id);
  const nextSong = others.length ? (pos >= 0 ? order[(pos + 1) % order.length] : others[0]) : null;
  const back = isVideo ? '#/cinema' : '#/records';
  const kindZh = isVideo ? '影片' : '歌曲';
  const settings = await store.getSettings();
  const prog = await M.getProgress(m.id);
  const segs = m.segments;
  const lines = (m.lines || []).map(([s, e]) => ({ start: s, end: e }));
  const units = lines.length ? lines : segs; // 「句」：有字幕時間就用句子，否則用教材片段
  await store.setLast(`#/media/${encodeURIComponent(m.id)}`, `${isVideo ? '電影院' : '唱片行'}・${m.title.ko}`);
  prog.lastAt = nowIso(); await M.saveProgress(prog);
  const startT = query.t !== undefined && !isNaN(Number(query.t)) ? Number(query.t) : 0;

  let cur = -2, uIdx = -1, loopOne = false, ab = null, endMode = lsGet('kt-end-mode', 'stop'), showZh = settings.showTranslation, showAll = false;
  let player = null, t = startT, dur = m.duration || 0;

  const header = pageHeader(m.title.ko, [m.title.alt, m.artist].filter(Boolean).join('・') || (isVideo ? '영상' : '노래'), back);
  const source = (seg) => ({ type: isVideo ? 'video' : 'song', id: m.id, title: `${kindZh}：${m.title.ko}`, t: seg ? seg.start : undefined });

  // ---- 版面元件 ----
  const videoBox = h('div', { class: 'video-box' }, h('div', { id: 'mv-player' }));
  const videoMsg = h('p', { class: 'muted small' });
  const counter = h('span', { class: 'px now-count' });
  const timeEl = h('span', { class: 'muted small now-time' }, '0:00');
  const track = h('div', { class: 'fox-track time-track', role: 'slider', tabindex: '0', 'aria-label': '播放進度', 'aria-valuemin': '0' },
    h('div', { class: 'fox-fill' }), h('div', { class: 'seg-marks' }), h('div', { class: 'ab-mark', hidden: true }), h('div', { class: 'fox-runner' }, art.foxEl('happy', 36, 'listening')));
  const stage = h('div', { class: 'stage' });
  const drillBox = h('div', { class: 'drill', hidden: true });
  let drill = null; // 練這句：{ seg, i, resumeT }
  const allList = h('div', { class: 'all-words', hidden: true });

  const say = (txt) => ttsAvailable() ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': '朗讀', onclick: () => speak(txt, settings.ttsRate) }, svg(ICON.speaker)) : null;

  // ---- 收藏與完成 ----
  const markSeen = async (i) => {
    if (!prog.seen.includes(segs[i].id)) prog.seen.push(segs[i].id);
    prog.lastSegment = i;
    await M.saveProgress(prog);
    if (!prog.completed && segs.length && segs.every((s) => prog.seen.includes(s.id))) await complete('聽完所有學習重點');
  };
  const complete = async (why) => {
    prog.completed = true; prog.completedAt = prog.completedAt || nowIso();
    await M.saveProgress(prog);
    for (const s of segs) for (const w of s.words || []) { const rec = await lib.upsertVocab({ lemma: w.lemma, meaning: w.meaning, pos: w.pos, pronunciation: w.pronunciation, examples: w.example ? [{ ...w.example, label: kindZh }] : [] }, source(s)); await srs.ensure('vocab', rec.id); }
    for (const s of segs) for (const g of s.grammar || []) { await lib.upsertGrammar({ form: g.form, meaning: g.meaning, usage: g.note }, source(s)); await srs.ensure('grammar', lib.grammarId(g.form)); }
    const got = await store.grant(isVideo ? 'videoStudy' : 'songStudy', m.id);
    toast(`${why}！${got ? `獲得 ${got.coins} 金幣，` : ''}單字與文法已收進圖書館。`, 4000);
    drawPractice();
  };
  const saveWord = async (w, seg, btn, famSel) => {
    const rec = await lib.upsertVocab({ lemma: w.lemma, meaning: w.meaning, pos: w.pos, pronunciation: w.pronunciation, examples: w.example ? [{ ...w.example, label: kindZh }] : [] }, source(seg));
    if (famSel) rec.familiarity = Number(famSel.value);
    await db.put('vocab', rec); await srs.ensure('vocab', rec.id);
    btn.textContent = '已收藏 ✓'; toast(`「${w.lemma}」已收進圖書館（${m.title.ko} ${fmt(seg.start)}）`);
  };
  const saveGrammar = async (g, seg, btn) => {
    await lib.upsertGrammar({ form: g.form, meaning: g.meaning, usage: g.note }, source(seg)); await srs.ensure('grammar', lib.grammarId(g.form));
    btn.textContent = '已收藏 ✓'; toast(`「${g.form}」已收進文法庫`);
  };

  const wordCard = (w, seg) => {
    const detail = h('div', { class: 'word-detail' }); detail.hidden = true;
    const btn = h('button', { class: 'word-card', type: 'button', 'aria-expanded': 'false' }, h('span', { class: 'wc-ko', lang: 'ko' }, w.lemma), h('span', { class: 'wc-zh' }, w.meaning));
    btn.addEventListener('click', async () => {
      detail.hidden = !detail.hidden; btn.setAttribute('aria-expanded', String(!detail.hidden));
      if (detail.hidden || detail.childElementCount) return;
      const saved = await db.get('vocab', lib.vocabId(w.lemma));
      const famSel = h('select', { class: 'select', 'aria-label': '熟悉程度' }, ...store.FAMILIARITY.map((f, k) => h('option', { value: String(k), selected: saved ? (saved.familiarity ?? 0) === k : k === 1 }, f)));
      const saveBtn = h('button', { class: 'btn btn-soft btn-sm', type: 'button' }, saved ? '已在圖書館（按這裡更新熟悉程度）' : '收藏到圖書館');
      saveBtn.addEventListener('click', () => saveWord(w, seg, saveBtn, famSel));
      detail.append(h('dl', { class: 'word-dl' },
        h('dt', null, '原形'), h('dd', { lang: 'ko' }, w.lemma, ' ', say(w.lemma)),
        h('dt', null, '中文'), h('dd', null, w.meaning),
        w.pos ? [h('dt', null, '詞性'), h('dd', null, w.pos)] : null,
        w.pronunciation ? [h('dt', null, '發音'), h('dd', { lang: 'ko' }, w.pronunciation)] : null,
        w.example ? [h('dt', null, '例句'), h('dd', null, h('span', { lang: 'ko' }, w.example.ko), h('br'), h('span', { class: 'muted' }, w.example.zh))] : null),
        h('label', { class: 'field' }, h('span', null, '熟悉程度'), famSel), saveBtn);
    });
    return h('div', { class: 'word-wrap' }, btn, detail);
  };

  // ---- 舞台：目前時間的學習重點 ----
  const drawStage = (i) => {
    if (!segs.length) {
      stage.replaceChildren(h('div', { class: 'stage-empty' }, h('p', null, '這首還沒有學習卡，先聽整首吧！'),
        h('p', { class: 'muted small' }, '想加入單字和文法，按下面的「編輯時間軸」。'),
        h('a', { class: 'btn btn-soft btn-sm', href: `#/media-edit/${encodeURIComponent(m.id)}` }, '編輯時間軸')));
      return;
    }
    if (i < 0) {
      const nxt = segs.find((s) => s.start > t);
      stage.replaceChildren(h('div', { class: 'stage-empty' },
        art.foxEl('happy', 56, 'listening'),
        h('p', null, t < segs[0].start ? '前奏中，學習卡等一下就出現。' : nxt ? '這裡沒有學習卡，繼續聽吧～' : '最後一段學習卡已經結束，音樂會繼續播到最後。'),
        ...(nxt ? [h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => seekPlay(nxt.start) }, `跳到下一段重點（${fmt(nxt.start)}）`)] : [])));
      return;
    }
    const s = segs[i];
    stage.replaceChildren(...[
      h('p', { class: 'seg-info' }, h('span', { class: 'chip chip-on' }, `教材卡 ${i + 1} / ${segs.length}${s.label ? '・' + s.label : ''}`), ' ', h('span', { class: 'muted small' }, `${fmt(s.start)}–${fmt(s.end)}`)),
      s.focus ? h('h3', { class: 'seg-focus' }, s.focus) : null,
      h('p', { class: 'line-ko', lang: 'ko' }, ...[selfMade ? h('span', { class: 'chip self-made' }, '自編例句（非歌詞）') : null, selfMade ? h('br') : null, s.ko, ' ', say(s.ko)].filter(Boolean)),
      s.zh ? h('p', { class: 'line-zh', hidden: !showZh }, s.zh) : null,
      h('div', { class: 'word-grid' }, ...((s.words || []).length ? s.words.map((w) => wordCard(w, s)) : [h('p', { class: 'muted small' }, '這一段沒有標記單字。')])),
      ...(s.grammar || []).map((g) => {
        const b = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '收藏');
        b.addEventListener('click', () => saveGrammar(g, s, b));
        return h('div', { class: 'grammar-card row gap' }, h('div', { class: 'grow' }, h('strong', { lang: 'ko' }, g.form), '　', g.meaning, g.note ? h('p', { class: 'muted small', style: 'margin:4px 0 0' }, g.note) : null), b);
      }),
      s.speech ? h('div', { class: 'card' }, h('h3', null, '口語用法與敬語・半語'), s.speech.note ? h('p', null, s.speech.note) : null,
        s.speech.polite ? h('p', null, h('span', { class: 'chip' }, '敬語'), ' ', h('span', { lang: 'ko' }, s.speech.polite)) : null,
        s.speech.casual ? h('p', null, h('span', { class: 'chip chip-on' }, '半語'), ' ', h('span', { lang: 'ko' }, s.speech.casual)) : null) : null].filter(Boolean));
  };

  // 整首單字：每段的單字與文法，點一下跳到那裡聽
  const drawAll = () => {
    allList.replaceChildren(...(segs.length ? segs.map((s, i) => h('div', { class: 'all-row' + (i === M.segAt(segs, t) ? ' on' : '') },
      h('button', { class: 'all-head', type: 'button', onclick: () => seekPlay(s.start) }, h('span', { class: 'seg-n' }, String(i + 1)), h('span', { class: 'grow' }, s.focus || s.label || ''), h('span', { class: 'seg-t' }, `▶ ${fmt(s.start)}`)),
      h('div', { class: 'all-words-row' }, ...(s.words || []).map((w) => h('button', { class: 'chip chip-word', type: 'button', lang: 'ko', onclick: () => seekPlay(s.start) }, w.lemma, h('small', null, ' ' + w.meaning))),
        ...(s.grammar || []).map((g) => h('button', { class: 'chip chip-gram', type: 'button', lang: 'ko', onclick: () => seekPlay(s.start) }, g.form))))) : [h('p', { class: 'muted small' }, '這首還沒有學習卡。')]));
  };

  // ---- 播放控制 ----
  const seekPlay = (sec, play = true) => {
    t = sec;
    if (player && player.ready) { player.seek(sec); if (play) { askPlay(); player.play(); } }
    else if (play && ttsAvailable()) { const i = M.segAt(segs, sec); if (i >= 0) speak(segs[i].ko, settings.ttsRate); }
    sync(sec, true);
  };
  const goUnit = (k) => { if (!units.length) return; k = Math.max(0, Math.min(units.length - 1, k)); uIdx = k; seekPlay(units[k].start); };
  const prevBtn = h('button', { class: 'btn btn-ghost', type: 'button', 'aria-label': '上一句', onclick: () => goUnit((uIdx < 0 ? 0 : (t - units[uIdx].start > 1.5 && !loopOne ? uIdx + 1 : uIdx)) - 1) }, '◀ 上一句');
  const nextBtn = h('button', { class: 'btn btn-ghost', type: 'button', 'aria-label': '下一句', onclick: () => goUnit(uIdx + 1) }, '下一句 ▶');
  const playBtn = h('button', { class: 'btn btn-primary play-btn', type: 'button', 'aria-label': '播放' }, '▶ 播放');
  const setPlayIcon = (on) => { playBtn.textContent = on ? '❚❚ 暫停' : '▶ 播放'; playBtn.setAttribute('aria-label', on ? '暫停' : '播放'); };
  playBtn.addEventListener('click', () => {
    if (player && player.ready) { if (player.playing()) player.pause(); else { askPlay(); player.play(); } }
    else { const i = M.segAt(segs, t); if (i >= 0 && ttsAvailable()) speak(segs[i].ko, settings.ttsRate); else toast('影片還沒載入好，請稍等'); }
  });
  const oneBtn = h('button', { class: 'btn btn-ghost key-btn', type: 'button', 'aria-pressed': 'false' }, '🔂 單句重複');
  oneBtn.addEventListener('click', () => {
    loopOne = !loopOne; if (loopOne) { ab = null; if (uIdx < 0) uIdx = Math.max(0, M.lineAt(units, t)); }
    toast(loopOne ? `重複播放片段 ${uIdx + 1}，再按一次取消` : '已取消單句重複'); drawKeys();
  });
  const abBtn = h('button', { class: 'btn btn-ghost key-btn', type: 'button', 'aria-pressed': 'false' }, 'A–B 重播');
  abBtn.addEventListener('click', () => {
    const k = Math.max(0, uIdx);
    if (!ab) { ab = { a: k, b: -1 }; loopOne = false; toast(`起點設在播放片段 ${k + 1}，播到想停的地方再按一次`); }
    else if (ab.b < 0) { ab = { a: Math.min(ab.a, k), b: Math.max(ab.a, k) }; toast(`重播播放片段 ${ab.a + 1}–${ab.b + 1}，再按一次取消`); seekPlay(units[ab.a].start); }
    else { ab = null; toast('已取消 A–B 重播'); }
    drawKeys();
  });
  const allBtn = h('button', { class: 'btn btn-ghost key-btn', type: 'button', 'aria-pressed': 'false' }, '☰ 整首單字');
  allBtn.addEventListener('click', () => { if (drill) resume(); showAll = !showAll; allList.hidden = !showAll; stage.hidden = showAll; if (showAll) drawAll(); drawKeys(); });
  const zhBtn = h('button', { class: 'btn btn-ghost key-btn', type: 'button' }, showZh ? '隱藏翻譯' : '顯示翻譯');
  zhBtn.addEventListener('click', () => { showZh = !showZh; zhBtn.textContent = showZh ? '隱藏翻譯' : '顯示翻譯'; stage.querySelectorAll('.line-zh').forEach((e) => { e.hidden = !showZh; }); });
  const rateSel = h('select', { class: 'select', 'aria-label': '播放速度', style: 'width:auto' }, ...RATES.map((r) => h('option', { value: String(r), selected: r === 1 }, `速度 ${r}×`)));
  rateSel.addEventListener('change', () => { if (player && player.ready) player.setRate(Number(rateSel.value)); else toast('影片載入後才能調整速度'); });
  const endSel = h('select', { class: 'select', 'aria-label': '播完後', style: 'width:auto' }, ...Object.entries(END_MODES).filter(([k]) => k !== 'next' || nextSong).map(([k, v]) => h('option', { value: k, selected: k === endMode }, v)));
  endSel.addEventListener('change', () => { endMode = endSel.value; lsSet('kt-end-mode', endMode); });
  const drawKeys = () => {
    oneBtn.setAttribute('aria-pressed', String(loopOne)); oneBtn.classList.toggle('btn-soft', loopOne);
    abBtn.setAttribute('aria-pressed', String(!!ab)); abBtn.classList.toggle('btn-soft', !!ab); abBtn.textContent = ab ? (ab.b < 0 ? 'A–B：等 B 點' : `A–B：片段 ${ab.a + 1}–${ab.b + 1}`) : 'A–B 重播';
    allBtn.setAttribute('aria-pressed', String(showAll)); allBtn.classList.toggle('btn-soft', showAll);
    prevBtn.disabled = nextBtn.disabled = !units.length; oneBtn.disabled = abBtn.disabled = !units.length;
    const mk = track.querySelector('.ab-mark');
    if (ab && ab.b >= 0 && dur) { mk.hidden = false; mk.style.left = (units[ab.a].start / dur * 100) + '%'; mk.style.width = ((units[ab.b].end - units[ab.a].start) / dur * 100) + '%'; } else mk.hidden = true;
  };

  // 依播放時間更新畫面
  const sync = (sec, force = false) => {
    t = sec;
    const k = M.lineAt(units, sec);
    if (k !== uIdx && !loopOne) uIdx = k;
    counter.textContent = units.length ? `播放片段 ${Math.max(1, uIdx + 1)} / ${units.length}` : '整首播放';
    timeEl.textContent = dur ? `${fmt(sec)} / ${fmt(dur)}` : fmt(sec);
    const pct = dur ? Math.min(100, sec / dur * 100) : 0;
    track.firstChild.style.width = pct + '%';
    track.lastChild.style.left = `calc(${pct}% - 18px)`;
    track.setAttribute('aria-valuenow', String(Math.floor(sec))); track.setAttribute('aria-valuetext', fmt(sec));
    const i = M.segAt(segs, sec);
    const key = i >= 0 ? i : -100 - segs.filter((s) => s.start <= sec).length; // 沒有教材的地方也分前奏／間奏／尾奏
    if (key !== cur || force) {
      cur = key; drawStage(i); if (showAll) drawAll();
      if (i >= 0) markSeen(i);
    }
    prog.lastTime = Math.floor(sec);
  };
  const drawMarks = () => {
    const box = track.querySelector('.seg-marks');
    box.replaceChildren(...(dur ? segs.filter((s) => s.start < dur).map((s) => h('span', { class: 'seg-mark', style: `left:${s.start / dur * 100}%;width:${(Math.min(s.end, dur) - s.start) / dur * 100}%` })) : []));
  };
  track.addEventListener('click', (e) => { if (!dur) return; const r = track.getBoundingClientRect(); seekPlay(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * dur); });
  track.addEventListener('keydown', (e) => { const d = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (d) { e.preventDefault(); seekPlay(Math.max(0, t + d)); } });

  const onTime = (sec) => {
    if (!player || !player.playing()) return;
    if (loopOne && uIdx >= 0 && units[uIdx] && sec >= units[uIdx].end - 0.05) { player.seek(units[uIdx].start); return; }
    if (ab && ab.b >= 0 && (sec >= units[ab.b].end - 0.05 || sec < units[ab.a].start - 1)) { player.seek(units[ab.a].start); return; }
    sync(sec);
  };
  let saveTimer = setInterval(() => { M.saveProgress(prog); }, 5000);

  // ---- 播放檢查：按了播放但秒數不動時，說明可能原因並提供替代方式 ----
  const ytLink = () => `https://www.youtube.com/watch?v=${m.youtubeId}&t=${Math.floor(t)}s`;
  const stuckBox = h('div', { class: 'note stuck-box', hidden: true, role: 'status' });
  let wantPlay = false, still = 0, lastCt = -1, waitStart = 0;
  const showStuck = (why) => {
    stuckBox.hidden = false;
    stuckBox.replaceChildren(h('b', null, why), h('br'),
      '可以試試：直接點影片畫面上的播放鍵、重新整理頁面，或確認網路與 YouTube 能不能開。有些瀏覽器（例如自動化測試或擋廣告的瀏覽器）不讓 YouTube 在其他網站播放。',
      h('div', { class: 'row gap', style: 'margin-top:8px' },
        h('a', { class: 'btn btn-soft btn-sm', href: ytLink(), target: '_blank', rel: 'noopener' }, `在 YouTube 開啟（${fmt(t)}）`),
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => location.reload() }, '重新整理')),
      h('p', { class: 'muted small', style: 'margin:6px 0 0' }, `播放器狀態：${player ? player.state() : '未載入'}・秒數 ${player ? player.time().toFixed(1) : '-'}`));
  };
  const watch = setInterval(() => {
    if (!player || !player.ready || drill) return;
    const st = player.state(), ct = player.time();
    if (st === 1 || st === 3) {
      if (Math.abs(ct - lastCt) < 0.05) still++; else { still = 0; if (!stuckBox.hidden && ct > 0) stuckBox.hidden = true; }
      lastCt = ct; wantPlay = false;
      if (st === 1 && ct !== t && !loopOne && !ab) sync(ct); // 有些瀏覽器的時間更新較慢，這裡補一次
      if (still === 8) showStuck(`影片好像卡在 ${fmt(ct)}，秒數沒有往前走。`);
    } else {
      still = 0;
      if (wantPlay && Date.now() - waitStart > 6000) { wantPlay = false; showStuck('按了播放，但影片沒有開始。'); }
    }
  }, 1000);
  const askPlay = () => { wantPlay = true; waitStart = Date.now(); };

  // ---- 練這句：用目前片段的單字做短練習，練完或跳過都回到同一個播放位置 ----
  const drillQuestions = (s) => {
    const pool = segs.flatMap((x) => x.words || []);
    const others = (w, key) => shuffle(pool.filter((x) => x.lemma !== w.lemma).map((x) => x[key]).filter((v, k, a) => v && a.indexOf(v) === k && v !== w[key])).slice(0, 3);
    const ws = shuffle(s.words || []).slice(0, 3);
    const qs = ws.map((w, k) => k % 2 === 0
      ? { id: `drill-m-${s.id}-${w.lemma}`, type: 'choice', prompt: `「${w.lemma}」是什麼意思？`, promptLang: 'ko', tts: w.lemma, options: [w.meaning, ...others(w, 'meaning')], answer: 0, explain: w.example ? `${w.example.ko}（${w.example.zh}）` : '' }
      : { id: `drill-k-${s.id}-${w.lemma}`, type: 'choice', prompt: `「${w.meaning}」的韓文是？`, options: [w.lemma, ...others(w, 'lemma')], answer: 0, optionLang: 'ko', explain: w.example ? `${w.example.ko}（${w.example.zh}）` : '' });
    const g = (s.grammar || [])[0];
    if (g && qs.length < 3) {
      const wrong = shuffle([...segs.flatMap((x) => x.grammar || []).filter((x) => x.form !== g.form).map((x) => x.meaning), ...G_DISTRACT]).filter((x, k, a) => x && x !== g.meaning && a.indexOf(x) === k).slice(0, 3);
      qs.push({ id: `drill-g-${s.id}`, type: 'choice', prompt: `「${g.form}」是什麼意思？`, options: [g.meaning, ...wrong], answer: 0, explain: g.note || '' });
    }
    return qs.filter((q) => q.options.length >= 2).map((q) => { const order = shuffle(q.options.map((_, k) => k)); return { ...q, options: order.map((k) => q.options[k]), answer: order.indexOf(0) }; });
  };
  const resume = () => {
    const back = drill ? drill.resumeT : t;
    drill = null; drillBox.hidden = true; drillBox.replaceChildren(); stage.hidden = showAll; allList.hidden = !showAll;
    drillBtn.classList.remove('btn-soft');
    seekPlay(back);
    try { (m.youtubeId ? videoBox : stage).scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch { /* 舊瀏覽器 */ }
  };
  const openDrill = () => {
    if (drill) { resume(); return; }
    let i = M.segAt(segs, t);
    if (i < 0) { for (let k = segs.length - 1; k >= 0; k--) if (segs[k].start <= t) { i = k; break; } }
    if (i < 0) { toast(segs.length ? '還沒唱到有學習卡的地方，先聽一下再練。' : '這首還沒有學習卡。'); return; }
    const s = segs[i];
    const qs = drillQuestions(s);
    if (!qs.length) { toast('這一段沒有標記單字，換一段再練。'); return; }
    if (player && player.ready && player.playing()) player.pause();
    drill = { seg: s, i, resumeT: t };
    stage.hidden = true; allList.hidden = true; drillBox.hidden = false; drillBtn.classList.add('btn-soft');
    const quizEl = h('div');
    const skip = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: resume }, `跳過，繼續聽（${fmt(drill.resumeT)}）`);
    drillBox.replaceChildren(
      h('div', { class: 'row gap drill-head' }, h('span', { class: 'chip chip-on' }, `練這句・教材卡 ${i + 1}`), h('span', { class: 'muted small grow' }, `${s.focus || ''}　${fmt(s.start)}–${fmt(s.end)}`), skip),
      quizEl);
    runQuiz(quizEl, qs, {
      ttsRate: settings.ttsRate, label: () => '練這句',
      onAnswer: async (q, ok, given) => { if (!ok) await lib.addMistake({ source: isVideo ? 'video' : 'song', sourceId: m.id, sourceLabel: `${m.title.ko}・${fmt(s.start)}・練這句`, category: '練這句', q, given }); },
      onFinish: async (res) => {
        const right = res.filter((r) => r.correct).length, total = res.filter((r) => !r.skipped).length;
        await store.touchActivity(isVideo ? 'video' : 'song');
        const saveAll = h('button', { class: 'btn btn-soft', type: 'button' }, '收藏這段的單字');
        saveAll.addEventListener('click', async () => {
          for (const w of s.words || []) { const rec = await lib.upsertVocab({ lemma: w.lemma, meaning: w.meaning, pos: w.pos, examples: w.example ? [{ ...w.example, label: kindZh }] : [] }, source(s)); await srs.ensure('vocab', rec.id); }
          saveAll.textContent = '已收藏 ✓'; saveAll.disabled = true; toast(`已收進圖書館，可從單字頁回到 ${m.title.ko} ${fmt(s.start)}`);
        });
        clear(quizEl).append(h('div', { class: 'drill-done' },
          h('p', { class: 'result-big' }, total ? `${right} / ${total}` : '已略過'),
          h('p', { class: 'muted small' }, right < total ? '答錯的題目已加入錯題本。' : total ? '全部答對！' : ''),
          h('div', { class: 'row gap' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: resume }, `▶ 繼續聽（${fmt(drill.resumeT)}）`), saveAll)));
        skip.hidden = true;
      }
    });
    try { drillBox.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch { /* 舊瀏覽器 */ }
  };
  const drillBtn = h('button', { class: 'btn btn-ghost key-btn drill-btn', type: 'button' }, '✏️ 練這句');
  drillBtn.addEventListener('click', openDrill);

  const goSong = (id) => { if (player && player.playing()) autoplayNext = true; location.hash = `#/media/${encodeURIComponent(id)}`; };
  const switcher = others.length ? h('div', { class: 'card' }, h('h2', null, '換一首'),
    h('div', { class: 'song-strip' }, ...others.map((o) => h('button', { class: 'strip-item', type: 'button', onclick: () => goSong(o.id) },
      o.youtubeId ? h('img', { src: thumbUrl(o.youtubeId), alt: '', loading: 'lazy' }) : h('span', { class: 'strip-empty' }, '♪'), h('span', { class: 'strip-t', lang: 'ko' }, o.title.ko), h('span', { class: 'muted small' }, o.artist))))) : null;

  const goTo = (i) => seekPlay(segs[i].start);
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

  const subsTip = !isVideo && m.subs && SUBS_TIP[m.subs] ? h('p', { class: 'muted small cc-tip' }, SUBS_TIP[m.subs]) : null;
  app.append(...[header,
    h('div', { class: 'player-layout' },
      h('div', { class: 'player-main' },
        m.youtubeId ? [videoBox, videoMsg, stuckBox] : h('p', { class: 'note' }, '這份教材沒有 YouTube 網址，可以用文字與朗讀學習。'),
        subsTip,
        h('div', { class: 'card now-card' },
          h('div', { class: 'row gap' }, counter, h('span', { class: 'grow' }), timeEl),
          track,
          h('div', { class: 'row gap ctrl-row transport' }, prevBtn, playBtn, nextBtn),
          h('div', { class: 'row gap ctrl-row keys' }, oneBtn, abBtn, allBtn, segs.length ? drillBtn : null),
          h('div', { class: 'row gap ctrl-row small' }, rateSel, nextSong ? endSel : null, segs.some((s) => s.zh) ? zhBtn : null))),
      h('div', { class: 'player-side' }, h('div', { class: 'card stage-card' }, stage, allList, drillBox))),
    switcher,
    segs.length ? h('div', { class: 'card', style: 'margin-top:14px' }, h('h2', null, '練習與測驗'), statusEl, practiceBtns,
      h('div', { class: 'row gap', style: 'margin-top:10px' },
        h('a', { class: 'btn btn-soft', href: `#/media-card/${encodeURIComponent(m.id)}` }, '學習成果卡'),
        h('a', { class: 'btn btn-ghost', href: `#/media-edit/${encodeURIComponent(m.id)}` }, '編輯時間軸'))) : null,
    practiceBox].filter(Boolean));
  if (segs.length) drawPractice();
  drawKeys(); drawMarks(); sync(startT, true);

  if (m.youtubeId) {
    videoMsg.textContent = '影片載入中…';
    try {
      player = await createPlayer(document.getElementById('mv-player'), m.youtubeId, {
        onTime, captions: !isVideo, start: startT,
        onState: (st) => {
          setPlayIcon(st === 1 || st === 3);
          if (st === 1 && player && player.duration() && Math.abs(player.duration() - dur) > 1) { dur = player.duration(); drawMarks(); drawKeys(); }
          if (st !== 0) return;
          prog.finishedAt = nowIso(); M.saveProgress(prog);
          if (endMode === 'one') { loopOne = false; ab = null; drawKeys(); seekPlay(0); }
          else if (endMode === 'next' && nextSong) { autoplayNext = true; toast(`下一首：${nextSong.title.ko}`); location.hash = `#/media/${encodeURIComponent(nextSong.id)}`; }
        },
        onError: (msg) => { videoMsg.textContent = msg + (segs.length ? ' 仍可用文字與朗讀學習。' : ''); },
        onReady: () => { videoMsg.textContent = ''; }
      });
      if (player.ready) {
        videoMsg.textContent = '';
        if (player.duration()) { dur = player.duration(); drawMarks(); drawKeys(); sync(t, true); }
        if (startT) player.seek(startT);
        if (autoplayNext || startT) { autoplayNext = false; player.play(); }
      }
    } catch (e) { videoMsg.textContent = e.message + (segs.length ? ' 仍可用文字與朗讀學習。' : ''); }
  }
  return () => { clearInterval(saveTimer); clearInterval(watch); M.saveProgress(prog); if (player) player.destroy(); };
}
