// 每日教材閱讀頁：短文、翻譯、重點、單字、文法、書面語與口語、會話、測驗、造句、舊單字複習、筆記、PDF。
import { h, svg, pageHeader, toast, ensureCss, safeUrl, ICON, clear } from '../core/ui.js';
import * as art from '../core/art.js';
import { getLesson, THEMES } from '../core/content.js';
import { speak, stopSpeak, ttsAvailable } from '../core/speech.js';
import { runQuiz } from '../core/quiz.js';
import * as db from '../core/db.js';
import * as store from '../core/store.js';
import * as srs from '../core/srs.js';
import * as lib from '../core/library.js';
import { prettyDate, nowIso } from '../core/date.js';

export async function render({ app, params, query }) {
  ensureCss('css/lesson.css');
  const L = await getLesson(params.id);
  if (!L) { app.append(pageHeader('找不到教材', null, '#/bookstore'), h('p', null, '這篇教材不存在，可能已被刪除。')); return; }
  const settings = await store.getSettings();
  const prog = (await db.get('lessonProgress', L.id)) || { lessonId: L.id, done: false, notes: '', writing: {}, quizScore: null };
  const saveProg = async () => { await db.put('lessonProgress', prog); };
  // 閱讀進度：打開就算「閱讀中」，記住看到哪一段
  const firstOpen = !prog.started;
  if (!prog.started) { prog.started = true; prog.startedAt = nowIso(); }
  prog.lastOpenAt = nowIso(); prog.seen = prog.seen || [];
  await saveProg();
  const source = { type: 'lesson', id: L.id, title: `${L.date} ${L.title.zh}`, theme: L.theme };
  await store.setLast(`#/lesson/${encodeURIComponent(L.id)}`, `書店・${prettyDate(L.date)} ${L.title.zh}`);

  const say = (text) => ttsAvailable() ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': '朗讀', onclick: () => speak(text, settings.ttsRate) }, svg(ICON.speaker)) : null;
  let showZh = settings.showTranslation;
  const zhEls = [];
  const zh = (text) => { const el = h('p', { class: 'zh' }, text); el.hidden = !showZh; zhEls.push(el); return el; };
  const sec = (id, title, ko, ...kids) => h('section', { class: 'card lesson-sec', id: `sec-${id}` }, h('h2', null, title, ko ? h('span', { class: 'sec-ko', lang: 'ko' }, ' ' + ko) : null), ...kids);

  // 標題與來源
  const src = L.source || {};
  const srcUrl = safeUrl(src.url || '');
  const head = h('header', { class: 'lesson-head' },
    // 學習夥伴陪讀（「讀書」動作；列印時不顯示）
    h('span', { class: 'lesson-buddy no-print', 'aria-hidden': 'true' }, art.foxEl('happy', 56, 'reading')),
    h('div', { class: 'row gap wrap' }, ...[THEMES[L.theme] || L.theme, L.topic, L.level, L.minutes ? `約 ${L.minutes} 分鐘` : null, prettyDate(L.date)].filter(Boolean).map((x) => h('span', { class: 'chip' }, x)),
      prog.done ? h('span', { class: 'badge badge-ok' }, '已完成') : null),
    h('h1', { class: 'lesson-title', lang: 'ko' }, L.title.ko),
    h('p', { class: 'lesson-title-zh' }, L.title.zh),
    src.type === 'news' ? h('div', { class: 'news-src' },
      h('p', { class: 'row gap wrap', style: 'margin:0' }, h('span', { class: 'chip rewrite' }, '學習改寫'), h('span', { class: 'small' }, '依新聞改寫成適合程度的短文，細節以原文為準。')),
      h('dl', { class: 'src-dl' },
        h('dt', null, '新聞來源'), h('dd', null, srcUrl ? h('a', { href: srcUrl, target: '_blank', rel: 'noopener' }, src.name, ' ↗') : src.name),
        h('dt', null, '事件日期'), h('dd', null, String(src.eventDate || '').replace('～', ' ～ ')),
        h('dt', null, '新聞發布'), h('dd', null, src.articleDate || '—'),
        h('dt', null, '本站發布'), h('dd', null, L.date)))
    : src.type === 'song' && L.song ? h('div', { class: 'song-src' },
      h('p', { style: 'margin:0 0 6px' }, '♪ 搭配唱片行：', h('a', { href: `#/song/${encodeURIComponent(L.song.id)}`, lang: 'ko' }, `${L.song.title}`), `・${L.song.artist || ''}`),
      h('div', { class: 'row gap wrap' }, ...(L.song.points || []).map((p) => h('a', { class: 'btn btn-soft btn-sm', href: `#/media/${encodeURIComponent(L.song.id)}?t=${p.t}` }, `▶ ${Math.floor(p.t / 60)}:${String(Math.floor(p.t % 60)).padStart(2, '0')} ${p.label}`))),
      h('p', { class: 'muted small', style: 'margin:6px 0 0' }, src.note || '例句與解說為自編，不含歌詞。'))
    : h('p', { class: 'source' }, src.type === 'cited'
      ? ['來源：', srcUrl ? h('a', { href: srcUrl, target: '_blank', rel: 'noopener' }, src.name) : src.name, src.date ? `（${src.date}）` : '']
      : [L.theme === 'weekly' ? '每週複習：' : '教學示例：', src.note || '本文為自編教學短文。']));

  const zhToggle = h('button', { class: 'btn btn-soft btn-sm no-print', type: 'button' }, showZh ? '隱藏中文翻譯' : '顯示中文翻譯');
  zhToggle.addEventListener('click', () => {
    showZh = !showZh;
    zhEls.forEach((e) => { e.hidden = !showZh; });
    zhToggle.textContent = showZh ? '隱藏中文翻譯' : '顯示中文翻譯';
  });

  // 1. 短文（每句可單獨朗讀，也可以「逐句朗讀」一句接一句）
  const paras = L.body.ko.map((p, i) => h('div', { class: 'para', 'data-i': String(i) }, h('div', { class: 'para-ko' }, h('span', { class: 'para-n', 'aria-hidden': 'true' }, String(i + 1)), h('p', { lang: 'ko' }, p), say(p)), zh(L.body.zh[i] || '')));
  let reading = false;
  const readBtn = h('button', { class: 'btn btn-primary btn-sm', type: 'button' }, svg(ICON.speaker), ' 逐句朗讀');
  const stopRead = () => { reading = false; stopSpeak(); paras.forEach((x) => x.classList.remove('playing')); readBtn.replaceChildren(svg(ICON.speaker), ' 逐句朗讀'); };
  const readFrom = (i) => {
    if (!reading || i >= paras.length) { stopRead(); return; }
    paras.forEach((x, k) => x.classList.toggle('playing', k === i));
    paras[i].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    speak(L.body.ko[i], settings.ttsRate, () => setTimeout(() => readFrom(i + 1), 350));
  };
  readBtn.addEventListener('click', () => { if (reading) { stopRead(); return; } reading = true; readBtn.textContent = '■ 停止朗讀'; readFrom(0); });
  const body = sec('text', '短文', '본문',
    h('div', { class: 'row gap no-print wrap', style: 'margin-bottom:8px' }, zhToggle, ttsAvailable() ? readBtn : null),
    ...paras);

  // 2. 重點
  const points = (L.keyPoints || []).length ? sec('points', '文章重點', '핵심 내용', h('ol', { class: 'points' }, ...L.keyPoints.map((k) => h('li', null, k)))) : null;

  // 3. 單字
  const savedSet = new Set();
  for (const v of L.vocab || []) if (await db.get('vocab', lib.vocabId(v.lemma))) savedSet.add(v.lemma);
  const saveBtn = (v) => {
    const b = h('button', { class: 'btn btn-soft btn-sm no-print', type: 'button' }, savedSet.has(v.lemma) ? '已收藏 ✓' : '收藏到圖書館');
    b.addEventListener('click', async () => { const rec = await lib.upsertVocab(v, source); await srs.ensure('vocab', rec.id); savedSet.add(v.lemma); b.textContent = '已收藏 ✓'; b.closest('.word')?.querySelector('.saved-mark')?.removeAttribute('hidden'); toast(`「${v.lemma}」已收進圖書館`); });
    return b;
  };
  const vocabCards = (L.vocab || []).map((v) => h('details', { class: 'word' },
    h('summary', null, h('span', { class: 'word-lemma', lang: 'ko' }, v.lemma), h('span', { class: 'word-mean' }, v.meaning), h('span', { class: 'chip' }, v.pos), h('span', { class: 'saved-mark', title: '已收藏', hidden: !savedSet.has(v.lemma) }, '★ 已收藏')),
    saveBtn(v),
    h('dl', { class: 'word-dl' },
      h('dt', null, '實際發音'), h('dd', { lang: 'ko' }, v.pronunciation || '—', ' ', say(v.lemma)),
      v.soundChange ? [h('dt', null, '音變'), h('dd', null, v.soundChange)] : null,
      v.collocations && v.collocations.length ? [h('dt', null, '常用搭配'), h('dd', { lang: 'ko' }, v.collocations.join('、'))] : null,
      v.conjugations && v.conjugations.length ? [h('dt', null, '活用'), h('dd', { lang: 'ko' }, v.conjugations.join('、'))] : null,
      ...(v.examples || []).map((e) => [h('dt', null, `例句（${e.label || '教學示例'}）`), h('dd', null, h('span', { lang: 'ko' }, e.ko), ' ', say(e.ko), h('br'), h('span', { class: 'muted' }, e.zh))]))));
  const vocab = sec('vocab', '今日單字', '오늘의 단어', ...vocabCards,
    h('p', { class: 'muted small' }, '按「完成今日閱讀」後，這些單字會自動加入圖書館的單字庫，並安排第 1、3、7、14、30 天複習。'));

  // 4. 文法
  const g = L.grammar;
  const grammarPracticeBox = h('div', { class: 'practice' });
  const startGrammar = h('button', { class: 'btn btn-primary no-print', type: 'button' }, '開始文法練習');
  startGrammar.addEventListener('click', () => {
    startGrammar.remove();
    runQuiz(grammarPracticeBox, g.practice || [], {
      ttsRate: settings.ttsRate,
      onAnswer: async (q, ok, given) => { if (!ok) await lib.addMistake({ source: 'lesson', sourceId: L.id, sourceLabel: `${L.title.zh}・文法`, category: '文法', q, given }); },
      onFinish: async (res) => {
        const right = res.filter((r) => r.correct).length;
        await lib.upsertGrammar(g, source);
        await srs.ensure('grammar', lib.grammarId(g.form));
        const got = await store.grant('grammarPractice', L.id);
        clear(grammarPracticeBox).append(h('p', { class: 'fb-title' }, `文法練習完成：答對 ${right} / ${res.length}`),
          got ? h('p', { class: 'muted small' }, `獲得 ${got.coins} 金幣、${got.xp} XP`) : h('p', { class: 'muted small' }, '這篇的文法練習獎勵已領過，重新練習不會重複發放。'),
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => location.reload() }, '再練習一次'));
      }
    });
  });
  const grammar = sec('grammar', '今日文法', '오늘의 문법',
    h('p', { class: 'g-form', lang: 'ko' }, g.form), h('p', { class: 'g-mean' }, g.meaning),
    h('dl', { class: 'word-dl' },
      h('dt', null, '接續方式'), h('dd', null, g.attach || '—'),
      g.batchim ? [h('dt', null, '收尾音變化'), h('dd', null, g.batchim)] : null,
      h('dt', null, '使用情境'), h('dd', null, g.usage || '—'),
      (g.mistakes || []).length ? [h('dt', null, '常見錯誤'), h('dd', null, h('ul', null, ...g.mistakes.map((m) => h('li', null, m))))] : null,
      (g.similar || []).length ? [h('dt', null, '相似文法比較'), h('dd', null, ...g.similar.map((s) => h('p', null, h('strong', { lang: 'ko' }, s.form), '：', s.diff)))] : null),
    h('h3', null, '例句（教學示例）'),
    h('ul', { class: 'examples' }, ...(g.examples || []).map((e) => h('li', null, h('span', { lang: 'ko' }, e.ko), ' ', say(e.ko), h('br'), h('span', { class: 'muted' }, e.zh)))),
    (g.practice || []).length ? [startGrammar, grammarPracticeBox] : null);

  // 5. 書面語與口語
  const style = (L.styleCompare || []).length ? sec('style', '書面語與自然口語', '문어체와 구어체',
    ...L.styleCompare.map((s) => h('div', { class: 'compare' },
      h('div', null, h('span', { class: 'chip' }, '書面語'), h('p', { lang: 'ko' }, s.written)),
      h('div', null, h('span', { class: 'chip chip-on' }, '口語'), h('p', { lang: 'ko' }, s.spoken, ' ', say(s.spoken))),
      h('p', { class: 'muted small' }, s.note)))) : null;

  // 6. 延伸會話
  const dialog = (L.dialogue || []).length ? sec('dialogue', '日常延伸會話', '회화',
    ...L.dialogue.map((d) => h('div', { class: 'talk' + (d.speaker === '나' ? ' me' : '') },
      h('span', { class: 'speaker' }, d.speaker), h('div', null, h('p', { lang: 'ko' }, d.ko, ' ', say(d.ko)), zh(d.zh))))) : null;

  // 7. 閱讀理解測驗
  const quizBox = h('div', { class: 'practice' });
  const startQuiz = h('button', { class: 'btn btn-primary no-print', type: 'button' }, prog.quizScore ? `重新作答（上次 ${prog.quizScore}）` : '開始作答');
  const lastQuiz = (prog.quizAnswers || []).length ? h('div', { class: 'last-quiz' }, h('p', { class: 'muted small' }, `上次作答 ${prog.quizScore}（${(prog.quizAt || '').slice(0, 10)}）`),
    h('ul', { class: 'examples' }, ...prog.quizAnswers.map((a) => h('li', null, a.correct ? '✓ ' : '✗ ', a.prompt, a.correct ? '' : h('span', { class: 'muted' }, `　正解：${a.answer}`))))) : null;
  startQuiz.addEventListener('click', () => {
    startQuiz.remove();
    runQuiz(quizBox, L.quiz || [], {
      ttsRate: settings.ttsRate,
      onAnswer: async (q, ok, given) => { if (!ok) await lib.addMistake({ source: 'lesson', sourceId: L.id, sourceLabel: `${L.title.zh}・閱讀`, category: '閱讀理解', q, given }); },
      onFinish: async (res) => {
        const right = res.filter((r) => r.correct).length;
        prog.quizScore = `${right}/${res.length}`;
        prog.quizAt = nowIso();
        prog.quizAnswers = res.map((r) => ({ id: r.q.id, prompt: r.q.prompt, correct: !!r.correct, skipped: !!r.skipped, answer: r.q.options ? r.q.options[r.q.answer] : (r.q.answers || [])[0] }));
        await saveProg();
        await store.touchActivity('lessonQuiz');
        clear(quizBox).append(h('p', { class: 'fb-title' }, `閱讀測驗：答對 ${right} / ${res.length}`),
          right < res.length ? h('p', { class: 'muted small' }, '答錯的題目已加入錯題本，可以到自習室重新練習。') : null);
      }
    });
  });
  const quiz = (L.quiz || []).length ? sec('quiz', L.theme === 'weekly' ? '本週複習題' : '小練習', '연습 문제', lastQuiz, startQuiz, quizBox) : null;

  // 8. 造句練習
  const writing = (L.writing || []).length ? sec('writing', '造句練習', '문장 만들기',
    ...L.writing.map((w, i) => {
      const ta = h('textarea', { class: 'textarea', lang: 'ko', 'aria-label': w.prompt, placeholder: '用韓文寫寫看…' });
      ta.value = (prog.writing || {})[i] || '';
      ta.addEventListener('change', async () => { prog.writing = { ...(prog.writing || {}), [i]: ta.value }; await saveProg(); toast('已儲存造句'); });
      return h('div', { class: 'write-item' }, h('p', { class: 'write-prompt' }, `${i + 1}. ${w.prompt}`), ta,
        h('details', { class: 'hint' }, h('summary', null, '參考答案（教學示例）'), ...(w.models || []).map((m) => h('p', { lang: 'ko' }, m))));
    }),
    h('p', { class: 'muted small' }, '造句不會自動批改。之後版本會加入 AI 文法修正。')) : null;

  // 9. 今日舊單字複習
  const lessonWordIds = new Set((L.vocab || []).map((v) => lib.vocabId(v.lemma)));
  const due = (await srs.dueList()).filter((r) => r.type === 'vocab' && !lessonWordIds.has(r.refId)).slice(0, 5);
  const oldWords = [];
  for (const r of due) { const v = await db.get('vocab', r.refId); if (v) oldWords.push(v); }
  const review = sec('review', '今日舊單字複習', '복습',
    oldWords.length ? h('ul', { class: 'examples' }, ...oldWords.map((v) => h('li', null, h('a', { href: `#/word/${encodeURIComponent(v.id)}`, lang: 'ko' }, v.lemma), '　', h('span', { class: 'muted' }, v.senses.map((s) => s.meaning).join('；')))))
      : h('p', { class: 'muted' }, '目前沒有到期的舊單字。'),
    oldWords.length ? h('a', { class: 'btn btn-soft no-print', href: '#/review?mode=due' }, '前往複習') : null);

  // 10. 個人筆記
  const notes = h('textarea', { class: 'textarea', 'aria-label': '個人筆記', placeholder: '寫下想記住的內容…' });
  notes.value = prog.notes || '';
  notes.addEventListener('change', async () => { prog.notes = notes.value; await saveProg(); toast('已儲存筆記'); });
  const noteSec = sec('notes', '個人筆記', '메모', notes);
  const review_ = L.theme === 'weekly' ? null : review;

  // 完成與 PDF
  const doneBtn = h('button', { class: 'btn btn-primary btn-block', type: 'button' }, prog.done ? '已完成今日閱讀 ✓' : '完成今日閱讀');
  doneBtn.addEventListener('click', async () => {
    for (const v of L.vocab || []) {
      const rec = await lib.upsertVocab(v, source);
      await srs.ensure('vocab', rec.id);
    }
    await lib.upsertGrammar(g, source);
    await srs.ensure('grammar', lib.grammarId(g.form));
    prog.done = true; prog.doneAt = prog.doneAt || nowIso();
    await saveProg();
    const a = await store.grant('readLesson', L.id);
    const b = await store.grant('vocabStudy', L.id);
    const coins = (a ? a.coins : 0) + (b ? b.coins : 0);
    doneBtn.textContent = '已完成今日閱讀 ✓';
    toast(coins ? `完成！獲得 ${coins} 金幣，單字已加入單字庫。` : '已更新單字庫（這篇的獎勵先前已領過）。');
  });
  const actions = h('div', { class: 'lesson-actions no-print' }, doneBtn,
    h('button', { class: 'btn btn-ghost btn-block', type: 'button', onclick: () => { zhEls.forEach((e) => { e.hidden = false; }); document.querySelectorAll('.word').forEach((d) => { d.open = true; }); setTimeout(() => window.print(), 50); } }, '匯出 PDF（A4 講義）'));

  const lastSec = !firstOpen && !prog.done && !query.section && prog.lastSection && prog.lastSection !== 'text' ? prog.lastSection : null;
  const SEC_NAME = { points: '重點', vocab: '單字', grammar: '文法', style: '口語', dialogue: '會話', quiz: '練習', writing: '造句', review: '複習', notes: '筆記' };
  const resumeBar = lastSec ? h('div', { class: 'resume-bar no-print' }, h('span', null, `上次讀到「${SEC_NAME[lastSec] || lastSec}」`),
    h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => document.getElementById(`sec-${lastSec}`)?.scrollIntoView({ behavior: 'smooth' }) }, '繼續閱讀')) : null;
  const toc = h('nav', { class: 'toc no-print', 'aria-label': '本課目錄' },
    ...[['text', '短文'], ['vocab', '單字'], ['grammar', '文法'], ['quiz', '練習'], ['writing', '造句'], ['notes', '筆記']].filter(([id]) => (id !== 'quiz' || quiz) && (id !== 'writing' || writing))
      .map(([id, label]) => h('a', { href: `#/lesson/${encodeURIComponent(L.id)}?section=${id}`, class: 'chip', onclick: (e) => { e.preventDefault(); document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: 'smooth' }); } }, label)));

  app.append(h('div', { class: 'no-print' }, pageHeader('每日教材', '오늘의 교재', '#/bookstore')), h('article', { class: 'lesson' },
    ...[head, resumeBar, toc, body, points, vocab, grammar, style, dialog, quiz, writing, review_, noteSec, actions].filter(Boolean)));

  // 記住讀到哪一段（離開再回來可以繼續）
  let saveT = null;
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((ents) => {
      for (const en of ents) if (en.isIntersecting) {
        const id = en.target.id.replace('sec-', '');
        prog.lastSection = id; if (!prog.seen.includes(id)) prog.seen.push(id);
        clearTimeout(saveT); saveT = setTimeout(saveProg, 400);
      }
    }, { rootMargin: '0px 0px -60% 0px' });
    document.querySelectorAll('.lesson-sec').forEach((el) => io.observe(el));
  }
  const goSec = query.section || null;
  if (goSec) setTimeout(() => document.getElementById(`sec-${goSec}`)?.scrollIntoView(), 100);
  return () => { stopRead(); clearTimeout(saveT); saveProg(); };
}
