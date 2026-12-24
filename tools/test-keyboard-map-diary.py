#!/usr/bin/env python3
"""韓文小鎮｜日記手機版、地圖第一階段、韓文打字練習：無視窗 Chrome 檢查四種寬度（只用假資料）。

用法：python3 -I tools/test-keyboard-map-diary.py [輸出資料夾] [--shots]
- 只綁 127.0.0.1，直接讀 site/；每個寬度用全新的暫存 Chrome 設定檔（全新的 IndexedDB），
  並封鎖所有外部網路，不會碰到任何人的真實學習紀錄。
- 先放入假資料（金幣、經驗值、學習紀錄、待複習、日記、錯題），最後確認舊資料都還在、金幣只多了新獎勵。
- --rollback=<舊版 site 資料夾>：在新版產生紀錄後，同一個瀏覽器換回舊版，確認金幣、經驗值、紀錄都能讀。
- 結果寫到 <輸出資料夾>/test-results.json；--shots 另外截圖到 <輸出資料夾>/screenshots/。
"""
import http.server, json, pathlib, shutil, subprocess, sys, tempfile, threading, urllib.parse
from concurrent.futures import ThreadPoolExecutor

CHROME = next((c for c in ("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", r"C:\Program Files\Google\Chrome\Application\chrome.exe",
                           r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe") if pathlib.Path(c).exists()), "google-chrome")
if hasattr(sys.stdout, "reconfigure"): sys.stdout.reconfigure(encoding="utf-8")  # Windows 主控台預設不是 UTF-8
WIDTHS = [1440, 1024, 768, 375]
SITE = pathlib.Path(__file__).resolve().parent.parent / "site"
OLD = [a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--rollback=")]
args = [a for a in sys.argv[1:] if not a.startswith("--")]
OUT = pathlib.Path(args[0]).resolve() if args else pathlib.Path(tempfile.mkdtemp(prefix="kt-test-"))
CAP = "<script>window.__errs=[];addEventListener('error',e=>__errs.push(String(e.message)));addEventListener('unhandledrejection',e=>__errs.push('reject:'+String(e.reason)))</script>"

CHECK = r"""
async (W) => {
 const f = document.getElementById('f'), win = f.contentWindow, R = [];
 const ok = (n, c, i) => R.push({ n, c: !!c, i: c ? '' : String(i ?? '') });
 const w = (ms) => new Promise((r) => setTimeout(r, ms));
 const $ = (s) => win.document.querySelector(s), $$ = (s) => [...win.document.querySelectorAll(s)];
 const rect = (e) => e.getBoundingClientRect();
 const overlap = (a, b) => { const x = rect(a), y = rect(b); return !(x.right <= y.left + 0.5 || y.right <= x.left + 0.5 || x.bottom <= y.top + 0.5 || y.bottom <= x.top + 0.5); };
 const noOverflow = () => win.document.documentElement.scrollWidth <= win.innerWidth + 1;
 const go = async (hash, ms = 700) => { win.location.hash = hash; await w(ms); };
 const until = async (fn, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (fn()) return true; } catch {} await w(60); } return false; };
 const imp = (p) => win.eval(`import('${p}')`);
 const db = await imp('./js/core/db.js'), store = await imp('./js/core/store.js'), HG = await imp('./js/core/hangul.js'), C = await imp('./js/core/content.js'), D = await imp('./js/core/date.js');
 const T = D.today();

 // ---------- 0. 假資料（舊有學習紀錄、金幣、經驗值） ----------
 await store.saveProfile({ onboarded: true });
 await db.put('ledger', { id: 'readLesson:fake-1', type: 'readLesson', coins: 20, xp: 30, label: '假資料', date: '2026-12-01', at: '2026-12-01T00:00:00Z' });
 await db.put('ledger', { id: 'talkClear:fake', type: 'talkClear', coins: 20, xp: 30, label: '假資料', date: '2026-12-02', at: '2026-12-02T00:00:00Z' });
 await db.put('activity', { date: '2026-12-01', actions: { readLesson: 1 }, minutes: 12 });
 const LIB = await imp('./js/core/library.js');
 const fv = await LIB.upsertVocab({ lemma: '테스트', meaning: '測試（假資料）' }, { type: 'manual', title: '假資料' });
 await db.put('srs', { id: `vocab:${fv.id}`, type: 'vocab', refId: fv.id, stage: 0, due: '2026-12-01', reps: 1, lapses: 0, correct: 0, wrong: 1, lastResult: null, lastReviewed: null });
 await db.put('diary', { id: 'd-fake', date: '2026-12-01', mood: '平靜', ko: '가짜 일기입니다.', zhIntent: '', learned: '', wantWords: '', wantGrammar: '', reflection: '', revisions: [], createdAt: '2026-12-01T00:00:00Z' });
 const fm = await LIB.addMistake({ source: 'lesson', sourceId: 'fake', sourceLabel: '假資料', category: 'vocab', q: { id: 'q1', type: 'choice', prompt: '假錯題', options: ['가', '나'], answer: 0 }, given: 1 });
 const before = await store.wallet();
 ok('假資料：金幣 40、經驗值 60', before.coins === 40 && before.xp === 60, JSON.stringify(before));

 // ---------- 1. 組字引擎 ----------
 const cases = ['한국어', '닭', '괜찮아요', '읽어요', '앉아', '값이', '뭐', '의사', '꽃', '빵', '떡볶이', '안녕하세요 감사합니다'];
 for (const s of cases) ok(`組字：${s}`, HG.compose(HG.toKeys(s)).text === s, HG.compose(HG.toKeys(s)).text);
 ok('終聲遇母音移到下一字：각＋ㅏ→가가', HG.compose(['ㄱ', 'ㅏ', 'ㄱ', 'ㅏ']).text === '가가');
 ok('雙終聲拆開：닭＋ㅇ→닭ㅇ、닭＋ㅏ→달가', HG.compose([...HG.toKeys('닭'), 'ㅇ']).text === '닭ㅇ' && HG.compose([...HG.toKeys('닭'), 'ㅏ']).text === '달가');
 ok('複合母音：ㅗ＋ㅏ→ㅘ', HG.compose(['ㅇ', 'ㅗ', 'ㅏ']).text === '와');
 ok('ㄸ 不能當終聲：가＋ㄸ→가ㄸ', HG.compose(['ㄱ', 'ㅏ', 'ㄸ']).text === '가ㄸ');
 ok('退格逐字母：한→하→ㅎ', HG.compose(['ㅎ', 'ㅏ']).text === '하' && HG.compose(['ㅎ']).text === 'ㅎ');
 ok('組字中位置', HG.compose(['ㅎ', 'ㅏ']).composing === 0 && HG.compose(['ㅎ', 'ㅏ', ' ']).composing === -1);
 ok('實體鍵盤對應：Shift+Q→ㅃ、K→ㅏ', HG.jamoFromCode('KeyQ', true) === 'ㅃ' && HG.jamoFromCode('KeyK') === 'ㅏ' && HG.jamoFromCode('Digit1') === null);
 ok('鍵盤 33 個字母都在雙式位置', Object.keys(HG.KEY_OF).length === 33);

 // ---------- 2. 小鎮首頁：地圖上移、清單收合、名牌與標記 ----------
 await go('#/', 1500);
 await until(() => $('.map') && $('.guide'));
 const map = $('.map'), guide = $('.guide'), today = $('.today-card'), timebar = $('.timebar');
 const mobile = W < 900;
 ok('首頁沒有程式錯誤', win.__errs.length === 0, win.__errs.join(' | '));
 ok('首頁沒有水平溢出', noOverflow(), win.document.documentElement.scrollWidth);
 if (mobile) {
  ok('手機：今日一篇在地圖上方', rect(today).bottom <= rect(map).top + 1);
  ok('手機：地圖在建築物清單上方', rect(map).bottom <= rect(guide).top + 1);
  ok('手機：地圖頂端在首頁第一段（今日一篇＋時間列之後）', rect(map).top - rect(today).top < 400, Math.round(rect(map).top - rect(today).top));
 } else {
  ok('電腦：地圖在左欄、今日一篇與清單在右欄', rect(map).right <= rect(today).left + 1 && rect(map).right <= rect(guide).left + 1);
 }
 ok('建築物清單預設收合', $('#guide-body').hidden === true && $('.guide .task-toggle').getAttribute('aria-expanded') === 'false');
 const labels = $$('.bd-label .nm');
 ok('十棟建築都有名牌', labels.length === 10, labels.length);
 ok('名牌只放名字（沒有第二行簡介）', labels.every((n) => !n.querySelector('.nm-desc')));
 ok('每個名牌都有招牌圖', labels.every((n) => n.querySelector('.nm-sign')));
 const signImgs = $$('.bd-label img.nm-sign');
 await until(() => signImgs.every((i) => i.complete), 5000);
 ok('招牌圖都載入成功（9 張圖＋電影院像素圖）', signImgs.length === 9 && signImgs.every((i) => i.naturalWidth > 0) && $$('.bd-label svg.nm-sign').length === 1, signImgs.filter((i) => !i.naturalWidth).map((i) => i.src).join(','));
 ok('招牌圖彼此不同', new Set(signImgs.map((i) => i.getAttribute('src'))).size === signImgs.length);
 ok('名牌不超出地圖世界', labels.every((n) => { const r = rect(n), m = rect($('.world')); return r.left >= m.left - 1 && r.right <= m.right + 1; }));
 const pick = await C.todayPick();
 const marksOf = (id) => $(`.bd-marks[data-marks="${id}"]`), bsNm = marksOf('bookstore'), stNm = marksOf('study');
 ok('書店有今日任務「！」（今日閱讀未完成）', !pick.lesson || bsNm.querySelector('.mk-task'));
 ok('自習室有待複習「！」（假資料 1 項到期）', stNm.querySelector('.mk-task'));
 ok('新教材「★」只在今天的教材未讀時出現', !!bsNm.querySelector('.mk-new') === !!(pick.lesson && pick.isToday));
 ok('其他建築沒有標記', $$('.bd-marks').length === 10 && $$('.bd-marks').filter((n) => n !== bsNm && n !== stNm).every((n) => !n.children.length));
 ok('建築讀屏文字說明有任務', (map.querySelector('a.bd[href="#/study"]').getAttribute('aria-label') || '').includes('有今日任務'));
 // 展開清單後記住
 $('.guide .task-toggle').click(); await w(200);
 ok('點一下可以展開清單', $('#guide-body').hidden === false && $$('.guide-card').length === 10);
 await go('#/study', 400); await go('#/', 1200);
 ok('展開狀態會記住', $('#guide-body') && $('#guide-body').hidden === false);
 $('.guide .task-toggle').click(); await w(200);
 ok('可以再收合', $('#guide-body').hidden === true && (await store.getSettings()).guideCollapsed === true);
 // 時段切換仍正常
 const segs = $$('.seg-btn'); segs[4].click(); await w(300);
 ok('時段切換仍正常（夜晚）', map.className.includes('t-night') || $('.map').className.includes('t-night'));
 segs[0].click(); await w(200);

 // ---------- 3. 日記：日期與心情不重疊 ----------
 await go('#/diary/new', 900);
 const date = $('input[type=date]'), mood = $('main select');
 ok('日記：有日期與心情欄', date && mood);
 ok('日記：日期欄與心情欄不重疊', !overlap(date, mood), JSON.stringify([rect(date), rect(mood)].map((r) => [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)])));
 ok('日記：兩欄都在畫面寬度內', rect(date).right <= win.innerWidth && rect(mood).right <= win.innerWidth && rect(date).left >= 0);
 ok('日記：日期欄沒有超出自己的欄位', rect(date).right <= rect(date.closest('.field')).right + 0.5);
 if (W <= 480) ok('日記手機版：上下排列', rect(mood).top >= rect(date).bottom - 0.5);
 else ok('日記寬螢幕：左右並排', Math.abs(rect(mood).top - rect(date).top) < 2);
 ok('日記頁沒有水平溢出', noOverflow());
 $('textarea[lang=ko]').value = '테스트 일기입니다.';
 const saveBtn = $$('main button').find((b) => b.textContent.trim() === '儲存'); saveBtn.click(); await w(800);
 ok('日記仍可儲存並領獎勵（假資料日期以外的今天）', (await db.all('diary')).length === 2 && (await store.hasReward(`diaryEntry:${T}`)));

 // ---------- 4. 自習室入口 ----------
 await go('#/study', 700);
 const tCard = $('a.menu-card[href="#/typing"]');
 ok('自習室有「韓文打字練習」入口', tCard && tCard.textContent.includes('韓文打字練習'));
 ok('自習室原有入口都還在', ['#/review?mode=due', '#/mistakes', '#/placement', '#/review?mode=weekly'].every((hh) => $(`a.menu-card[href="${hh}"]`)));

 // ---------- 5. 打字練習 ----------
 tCard.click(); await w(900);
 await until(() => $('.hkb'));
 let kb = $('.hkb'), main = $('main');
 ok('打字頁沒有程式錯誤', win.__errs.length === 0, win.__errs.join(' | '));
 ok('打字頁沒有水平溢出', noOverflow(), win.document.documentElement.scrollWidth);
 ok('鍵盤不超出畫面與內容寬度', rect(kb).left >= 0 && rect(kb).right <= win.innerWidth && rect(kb).width <= rect(main).width + 0.5, Math.round(rect(kb).width) + '/' + win.innerWidth);
 if (W < 600) {
  for (const [vh, mi] of [[812, 2], [660, 2], [660, 0]]) {
   f.style.height = vh + 'px'; await go('#/study', 400); await go('#/typing?mode=' + ['jamo', 'syllable', 'word'][mi], 900);
   const hudB = rect($('#hud')).bottom, tabT = rect($('#tabbar')).top;
   ok(`手機高 ${vh}：進頁面不用捲動，題目到確認鍵都看得到（${['字母', '組字', '單字'][mi]}）`, rect($('.tp-head')).top >= hudB - 0.5 && rect($('.hkb')).bottom <= tabT + 0.5, `${Math.round(rect($('.tp-head')).top)}≥${Math.round(hudB)}, ${Math.round(rect($('.hkb')).bottom)}≤${Math.round(tabT)}`);
  }
  f.style.height = '812px'; await go('#/study', 400); await go('#/typing', 900);
  kb = $('.hkb'); main = $('main');
 }
 const keys = $$('.hk');
 ok('鍵盤有 26 個字母鍵＋4 個功能鍵', $$('.hk[data-jamo]').length === 26 && keys.length === 30, keys.length);
 ok('每個按鍵高度至少 44px', keys.every((k) => rect(k).height >= 44), Math.min(...keys.map((k) => rect(k).height)));
 ok('每個按鍵都在鍵盤裡面', keys.every((k) => rect(k).left >= rect(kb).left - 0.5 && rect(k).right <= rect(kb).right + 0.5));
 ok('同一排按鍵高度對齊（含提示鍵）', $$('.hk-row').every((r) => new Set([...r.children].map((k) => Math.round(rect(k).top))).size === 1));
 ok('按鍵彼此不重疊', keys.every((a, i) => keys.slice(i + 1).every((b) => !overlap(a, b))));
 ok('鍵盤在頁面裡（不是浮在上面蓋住內容）', getComputedStyle(kb).position === 'static');
 for (const sel of ['.tp-typed', '.tp-target', '.tp-actions']) ok(`鍵盤不遮住 ${sel}`, !overlap(kb, $(sel)));
 kb.scrollIntoView({ block: 'end' }); win.scrollBy(0, 400); await w(150);
 const tab = $('.tabbar');
 ok('捲到底時底部選單不蓋住鍵盤', !tab || rect(kb).bottom <= rect(tab).top + 0.5, `${Math.round(rect(kb).bottom)} / ${tab && Math.round(rect(tab).top)}`);
 ok('電腦與平板顯示英文字母對照、手機隱藏', $$('.hk-en').every((e) => (getComputedStyle(e).display !== 'none') === (W >= 600)));
 // 字母位置：用觸控點正確的鍵
 const progress = () => $('.tp-progress').textContent.trim();
 const clickJamo = async (j) => { const info = HG.KEY_OF[j]; if (info.shift) $('.hk-shift').click(); $(`.hk[data-jamo="${info.key.base}"]`).click(); await w(30); };
 const target = () => $('.tp-target').textContent;
 const p0 = progress();
 const hintKey = $('.hk.hk-next');
 const j0 = target();
 ok('字母模式：鍵位提示亮在正確的鍵', hintKey && (hintKey.dataset.jamo === HG.KEY_OF[j0].key.base));
 await clickJamo(j0); await w(800);
 ok('字母模式：點正確的鍵就進下一題', progress().startsWith('2'), p0 + ' → ' + progress());
 // 打錯會提示退格
 const j1 = target(), wrong = HG.KEY_OF[j1].key.base === 'ㅁ' ? 'ㄴ' : 'ㅁ';
 $(`.hk[data-jamo="${wrong}"]`).click(); await w(80);
 ok('打錯字母：標紅並提示退格', $('.tp-ch.bad') && $('.tp-msg').textContent.includes('退格'));
 $('.hk-back').click(); await w(60);
 ok('退格刪掉打錯的字母', !$('.tp-ch'));
 // 單字模式：觸控輸入完整單字
 $$('.tp-modes .seg-btn')[2].click(); await w(300);
 ok('切換到單字模式、從第 1 題開始', progress().startsWith('1 /') && $('.tp-meaning').textContent.length > 0);
 for (let n = 0; n < 3; n++) { const s = target(); for (const k of HG.toKeys(s)) { if (k === ' ') $('.hk-space').click(); else await clickJamo(k); } await w(50); if (n === 0) ok(`觸控輸入「${s}」組字正確`, $('.tp-typed').textContent.replace(/\u00A0/g, ' ') === s, $('.tp-typed').textContent); await w(800); }
 ok('單字模式：答對自動進下一題', progress().startsWith('4 /'), progress());
 // 答對後立刻換模式，不可跳題
 for (const k of HG.toKeys(target())) await clickJamo(k);
 $$('.tp-modes .seg-btn')[1].click(); await w(900);
 ok('答對後立刻換模式：仍從第 1 題開始', progress().startsWith('1 /'), progress());
 $$('.tp-modes .seg-btn')[2].click(); await w(200);
 // 實體鍵盤
 const code = (j) => HG.KEY_OF[j].key.code, shiftOf = (j) => HG.KEY_OF[j].shift;
 const press = (opt) => win.dispatchEvent(new win.KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...opt }));
 press({ code: 'KeyG', key: 'g' }); press({ code: 'KeyK', key: 'k' }); press({ code: 'KeyS', key: 's' }); await w(60);
 const typed = () => $('.tp-typed').textContent.replace(/\u00A0/g, ' ');
 ok('實體鍵盤 G K S → 한（不需輸入法）', typed().startsWith('한'), typed());
 ok('組字中的字有底線', $('.tp-ch.composing'));
 press({ key: 'Backspace', code: 'Backspace' }); await w(40);
 ok('實體退格：한 → 하（一次一個字母）', typed().startsWith('하') && !typed().includes('한'), typed());
 press({ key: 'Backspace', code: 'Backspace' }); press({ key: 'Backspace', code: 'Backspace' }); await w(40);
 press({ code: 'KeyQ', key: 'Q', shiftKey: true }); await w(40);
 ok('實體 Shift+Q → ㅃ', typed().startsWith('ㅃ'), typed());
 press({ key: 'Backspace', code: 'Backspace' }); await w(40);
 // 長按輸入雙子音
 const q = $('.hk[data-jamo="ㅂ"]');
 q.dispatchEvent(new win.PointerEvent('pointerdown', { bubbles: true, button: 0 })); await w(550);
 q.dispatchEvent(new win.PointerEvent('pointerup', { bubbles: true })); q.click(); await w(60);
 ok('長按 ㅂ → ㅃ（只輸入一次）', typed().replace('用下面的鍵盤或實體鍵盤輸入', '') === 'ㅃ', typed());
 $$('.tp-actions .btn').find((b) => b.textContent === '清除').click(); await w(40);
 // Shift 只作用一次
 $('.hk-shift').click(); await w(20);
 ok('Shift 後鍵面顯示雙子音', $('.hk[data-jamo="ㅂ"] .hk-main').textContent === 'ㅃ');
 $('.hk[data-jamo="ㅂ"]').click(); $('.hk[data-jamo="ㅂ"]').click(); await w(40);
 ok('Shift 只作用一次：ㅃ 之後是 ㅂ', typed() === 'ㅃㅂ', typed());
 $$('.tp-actions .btn').find((b) => b.textContent === '清除').click(); await w(40);
 // 確認鍵：先提示再給答案
 $('.hk-enter').click(); await w(60);
 ok('第一次按確認：提示（亮起下一個鍵）', $('.hk.hk-next') && $('.tp-msg').textContent.includes('下一個'));
 $('.hk-enter').click(); await w(60);
 ok('第二次按確認：顯示按鍵順序', $('.tp-msg').textContent.includes('按鍵順序'));
 // 完成這一輪 → 領一次獎勵
 for (let guard = 0; guard < 12 && !$('.tp-summary:not([hidden])'); guard++) {
  const s = target(); if (!s) break;
  for (const k of HG.toKeys(s)) { if (k === ' ') $('.hk-space').click(); else await clickJamo(k); }
  await w(800);
 }
 ok('完成 10 題後出現成果', $('.tp-summary') && !$('.tp-summary').hidden && $('.tp-summary').textContent.includes('/10'));
 ok('完成一輪領到打字練習獎勵', await store.hasReward(`typingPractice:${T}`));
 $$('.tp-summary .btn').find((b) => b.textContent === '再練一輪').click(); await w(300);
 ok('再練一輪從第 1 題開始', progress().startsWith('1 /') && $('.tp-summary').hidden);
 const actN = async () => (((await db.get('activity', T)) || {}).actions || {}).typingPractice || 0;
 const a0 = await actN();
 for (let n = 0; n < 10; n++) { $$('.tp-actions .btn').find((b) => b.textContent === '跳過').click(); await w(30); }
 await w(200);
 ok('全部跳過：不增加學習紀錄', !$('.tp-summary').hidden && (await actN()) === a0);
 // 離開頁面後實體鍵盤不再攔截
 await go('#/study', 500);
 const ev = new win.KeyboardEvent('keydown', { code: 'KeyG', key: 'g', bubbles: true, cancelable: true }); win.dispatchEvent(ev);
 ok('離開打字頁後不再攔截按鍵', !ev.defaultPrevented);

 // ---------- 6. 舊資料、金幣、經驗值保留 ----------
 const after = await store.wallet();
 const expect = 40 + store.REWARDS.diaryEntry.coins + store.REWARDS.typingPractice.coins;
 ok('金幣＝假資料 40＋日記＋打字練習（沒有重複領）', after.coins === expect, `${after.coins} / ${expect}`);
 ok('經驗值同步增加', after.xp === 60 + store.REWARDS.diaryEntry.xp + store.REWARDS.typingPractice.xp, after.xp);
 ok('舊學習紀錄、單字、複習、錯題、日記都還在', (await db.get('activity', '2026-12-01')) && (await db.get('vocab', fv.id)) && (await db.get('srs', `vocab:${fv.id}`)) && (await db.get('mistakes', fm.id)) && (await db.get('diary', 'd-fake')) && (await db.get('ledger', 'talkClear:fake')));
 ok('今日學習紀錄有打字練習', ((await db.get('activity', T)) || { actions: {} }).actions.typingPractice >= 1);

 // ---------- 7. 其他頁面回歸 ----------
 for (const hh of ['#/stats', '#/learn', '#/library', '#/bookstore', '#/home', '#/shop', '#/diary', '#/me', '#/data']) {
  await go(hh, 700);
  const txt = $('main').innerText;
  ok(`${hh} 正常（無錯誤、無溢出、無 undefined／NaN）`, win.__errs.length === 0 && noOverflow() && !/undefined|NaN/.test(txt), win.__errs.join('|') + ' ' + win.document.documentElement.scrollWidth);
 }
 await go('#/stats', 900); ok('學習紀錄頁顯示「打字練習」', $('main').innerText.includes('打字練習'), $('main').innerText.slice(0, 200));
 ok('全程沒有程式錯誤', win.__errs.length === 0, win.__errs.join(' | '));
 return R;
}
"""

ROLLBACK = r"""<!doctype html><meta charset=utf-8><iframe id=f style="border:0;width:375px;height:812px" src="/index.html#/"></iframe><script>
const w=ms=>new Promise(r=>setTimeout(r,ms)),R=[],ok=(n,c,i)=>R.push({n,c:!!c,i:c?'':String(i??'')});let n=0,b;
f.onload=async()=>{try{await w(1200);const W=f.contentWindow,i=p=>W.eval(`import('${p}')`),s=await i('./js/core/store.js'),db=await i('./js/core/db.js');
if(!n++){await s.saveProfile({onboarded:true});await s.grant('readLesson','fake');ok('新版可領打字獎勵',await s.grant('typingPractice','fake'));await s.saveSettings({guideCollapsed:true});ok('新版是 V2 地圖',W.document.querySelector('.map-v2'));W.document.querySelector('.port-btn').click();await s.setLast('#/typing','自習室・韓文打字練習');
await db.put('diary',{id:'d-f',date:'2026-12-01',mood:'',ko:'가짜',revisions:[],createdAt:'2026-12-01'});b=await s.wallet();await fetch('/__old');W.location.reload();return}
const a=await s.wallet();ok('已換成舊版程式（沒有 V2 地圖檔）',(await fetch('/content/town-world.json')).status===404&&!W.document.querySelector('.map-v2')&&W.document.querySelector('.map'));ok('金幣與經驗值不變',a.coins===b.coins&&a.xp===b.xp&&a.coins===30,JSON.stringify([a,b]));ok('日記還在',await db.get('diary','d-f'));
for(const h of ['#/','#/stats','#/study','#/diary','#/data']){W.location.hash=h;await w(700);const t=W.document.querySelector('main').innerText;ok('舊版 '+h+' 正常',!W.__errs.length&&t.length>20&&!/undefined|NaN|暫時打不開/.test(t),W.__errs.join())}
W.location.hash='#/typing';await w(700);ok('舊版打字練習正常',W.document.querySelector('.hkb')&&!W.__errs.length)}catch(e){ok('回退測試中斷',0,e.stack)}
fetch('/__r?id=rollback',{method:'POST',body:JSON.stringify(R)})};</script>"""
HARNESS = """<!doctype html><meta charset=utf-8><body style="margin:0"><iframe id=f style="border:0;width:%(w)spx;height:%(h)spx" src="/index.html#/"></iframe><script>
const C=%(c)s;f.onload=async()=>{let r;try{r=await eval('('+C+')')(%(w)s)}catch(e){r=[{n:'測試程式中斷',c:false,i:String(e&&e.stack||e)}]}
fetch('/__r?id=%(id)s',{method:'POST',body:JSON.stringify(r)})};</script>"""
SHOT = """<!doctype html><meta charset=utf-8><body style="margin:0;overflow:hidden"><iframe id=f style="border:0;width:%(w)spx;height:%(h)spx" src="/index.html#/"></iframe><img src="/__wait?id=%(id)s" style="display:none"><script>
f.onload=async()=>{const w=f.contentWindow,i=(p)=>w.eval(`import('${p}')`);const st=await i('./js/core/store.js'),db=await i('./js/core/db.js');
await st.saveProfile({onboarded:true});await db.put('srs',{id:'vocab:x',type:'vocab',refId:'x',stage:0,due:'2026-12-01',reps:0,lapses:0,correct:0,wrong:0});
w.location.hash='%(hash)s';await new Promise(r=>setTimeout(r,1800));w.document.querySelectorAll('img[loading=lazy]').forEach(x=>x.loading='eager');%(js)s;await new Promise(r=>setTimeout(r,1200));fetch('/__r?id=%(id)s',{method:'POST',body:'[]'})}</script>"""
ROOT = [SITE]
jobs, done = {}, {}


class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=str(ROOT[0]), **k)
    def log_message(self, *a): pass
    def end_headers(self): self.send_header("Cache-Control", "no-store"); super().end_headers()

    def send(self, b, ct="text/html; charset=utf-8"):
        self.send_response(200); self.send_header("Content-Type", ct); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)

    def do_GET(self):
        p = urllib.parse.urlparse(self.path)
        if p.path == "/__h":
            self.send(jobs[urllib.parse.parse_qs(p.query)["id"][0]]["page"].encode())
        elif p.path == "/__old":
            ROOT[0] = pathlib.Path(OLD[0]).resolve(); self.send(b"ok")
        elif p.path == "/__wait":
            jobs[urllib.parse.parse_qs(p.query)["id"][0]]["ev"].wait(60); self.send(b"", "image/png")
        elif p.path in ("/", "/index.html"):
            self.send((ROOT[0] / "index.html").read_text(encoding="utf-8").replace("<head>", "<head>" + CAP, 1).encode())
        else:
            super().do_GET()

    def do_POST(self):
        i = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)["id"][0]
        done[i] = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.send_response(204); self.end_headers(); jobs[i]["ev"].set()


http.server.ThreadingHTTPServer.request_queue_size = 256  # 預設只排 5 個連線，Windows 同時開多個 Chrome 會被拒絕
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
srv.handle_error = lambda *a: None  # 瀏覽器關閉時的斷線訊息不用印
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_port}"


def chrome(i, extra, size):
    prof = tempfile.mkdtemp(prefix="kt-test-")
    cmd = [CHROME, "--headless=new", f"--user-data-dir={prof}", "--no-first-run", "--disable-gpu", "--disable-extensions",
           "--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1", f"--window-size={size}", *extra, f"{BASE}/__h?id={i}"]
    return subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL), prof


def run(w):
    i = f"run-{w}"
    hgt = 812 if w <= 400 else 1024 if w <= 800 else 900
    jobs[i] = {"ev": threading.Event(), "page": HARNESS % {"w": w, "h": hgt, "c": json.dumps(CHECK), "id": i}}
    p, prof = chrome(i, [], f"{w + 40},{hgt + 60}")
    got = jobs[i]["ev"].wait(240)
    p.terminate(); p.wait(); shutil.rmtree(prof, ignore_errors=True)
    r = done.get(i) if got else [{"n": "逾時", "c": False, "i": ""}]
    return {"width": w, "pass": sum(x["c"] for x in r), "total": len(r), "fail": [x for x in r if not x["c"]], "all": r}


SHOTS = [("home", "#/", ""), ("home-map", "#/", "w.document.querySelector('.map').scrollIntoView();"),
         ("diary", "#/diary/new", ""), ("typing", "#/typing", ""),
         ("typing-word", "#/typing?mode=word", "for(const c of ['KeyG','KeyK','KeyS'])w.dispatchEvent(new w.KeyboardEvent('keydown',{code:c,bubbles:true,cancelable:true}));"),
         ("study", "#/study", "")]


def shot(job):
    name, hash_, js = job[0]; w = job[1]
    hgt = 812 if w <= 400 else 1024 if w <= 800 else 900
    i = f"shot-{name}-{w}"
    jobs[i] = {"ev": threading.Event(), "page": SHOT % {"w": w, "h": hgt, "hash": hash_, "js": js, "id": i}}
    out = OUT / "screenshots" / f"{name}-{w}.png"
    out.parent.mkdir(parents=True, exist_ok=True)
    p, prof = chrome(i, [f"--screenshot={out}", "--hide-scrollbars"], f"{w},{hgt}")
    p.wait(120); shutil.rmtree(prof, ignore_errors=True)
    return out.name


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    if OLD:
        jobs["rollback"] = {"ev": threading.Event(), "page": ROLLBACK}
        p, prof = chrome("rollback", [], "420,900")
        got = jobs["rollback"]["ev"].wait(60); p.terminate(); p.wait(); shutil.rmtree(prof, ignore_errors=True)
        r = done["rollback"] if got else [{"n": "逾時", "c": False, "i": ""}]
        print("回退", sum(x["c"] for x in r), "／", len(r), [x for x in r if not x["c"]])
        (OUT / "rollback-results.json").write_text(json.dumps(r, ensure_ascii=False, indent=1), encoding="utf-8")
        srv.shutdown(); sys.exit(0 if all(x["c"] for x in r) else 1)
    with ThreadPoolExecutor(4) as ex:
        res = list(ex.map(run, WIDTHS))
    for r in res:
        print(f"{r['width']:>5}  {r['pass']}／{r['total']}")
        for f in r["fail"]:
            print("    ✗", f["n"], f["i"][:300])
    (OUT / "test-results.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    if "--shots" in sys.argv:
        with ThreadPoolExecutor(4) as ex:
            print(*ex.map(shot, [(s, w) for s in SHOTS for w in WIDTHS]), sep="\n")
    print("結果：", OUT)
    srv.shutdown()
    sys.exit(0 if all(not r["fail"] for r in res) else 1)
