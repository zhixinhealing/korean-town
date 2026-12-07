// 程度測試：十類題目，依實際作答結果給出整體與各能力程度、弱點分析。
import { h, pageHeader, clear } from '../core/ui.js';
import { getIndex, fetchJSON } from '../core/content.js';
import { runQuiz } from '../core/quiz.js';
import * as db from '../core/db.js';
import * as store from '../core/store.js';
import * as lib from '../core/library.js';
import { today, nowIso, prettyDate } from '../core/date.js';

const ADVICE = {
  vocab: '每天讀一篇每日教材，並把單字加入複習排程。',
  pron: '多用朗讀功能跟讀，注意連音、鼻音化、緊音化等音變。',
  particle: '整理「은/는、이/가、을/를、에/에서」的差別，搭配例句記憶。',
  conj: '複習不規則變化（ㄷ、ㅂ、르、으）以及過去式。',
  basic: '加強「-아/어서」「-(으)니까」「-고 싶다」等基礎連接語尾。',
  inter: '多讀含有中級文法的句子，比較相似文法的差別。',
  reading: '先抓每段的主旨，再對照中文翻譯確認理解。',
  order: '注意韓文「主語—受詞—動詞」的語序。',
  talk: '練習常用的寒暄與回應，並分辨敬語與半語。',
  listen: '先慢速聽、再一般速度聽，聽不懂的句子對照文字。'
};

// 從難度 1 開始，連續答對率 ≥ 60% 的層級數 → 程度（0 基礎恢復 … 5 高級）
export function estimateLevel(results) {
  let passed = 0;
  for (let d = 1; d <= 5; d++) {
    const tier = results.filter((r) => r.q.difficulty === d && !r.skipped);
    if (!tier.length) { if (passed === d - 1) passed = d; continue; }
    const acc = tier.filter((r) => r.correct).length / tier.length;
    if (acc >= 0.6 && passed === d - 1) passed = d; else break;
  }
  return Math.min(passed, 5);
}

export async function render({ app }) {
  const idx = await getIndex();
  const test = await fetchJSON(idx.placement);
  const settings = await store.getSettings();
  const profile = await store.getProfile();
  const history = (await db.all('tests')).filter((t) => t.type === 'placement').sort((a, b) => b.at.localeCompare(a.at));
  const box = h('div');
  app.append(pageHeader('程度測試', '레벨 테스트', '#/study'), box);

  const intro = () => {
    clear(box).append(h('div', { class: 'card stack' },
      h('p', null, `共 ${test.questions.length} 題，約 15 分鐘，包含：${Object.values(test.categories).join('、')}。`),
      h('p', { class: 'note' }, '本測驗由題目難度與答對率估算程度，只作為個人學習參考，不等同正式 TOPIK 檢定結果。聽力題使用瀏覽器內建語音，如果無法播放可以略過，略過的題目不列入計算。'),
      profile.levels ? h('p', null, '目前程度：', h('strong', null, store.LEVELS[profile.levels.overall]), profile.levelSource === 'manual' ? '（手動調整）' : '', profile.lastTestAt ? `・上次測驗 ${prettyDate(profile.lastTestAt)}` : '') : null,
      h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: start }, history.length ? '重新測試' : '開始測試'),
      h('a', { class: 'btn btn-ghost btn-block', href: '#/me' }, '手動調整各項程度')),
      history.length ? h('div', { class: 'card' }, h('h2', null, '測驗紀錄'),
        h('ul', null, ...history.slice(0, 10).map((t) => h('li', null, `${prettyDate(t.date)}：${store.LEVELS[t.levels.overall]}（答對 ${t.right} / ${t.total}）`)))) : null);
  };

  const start = () => {
    clear(box);
    runQuiz(box, test.questions, {
      ttsRate: settings.ttsRate,
      label: (q) => test.categories[q.category],
      onAnswer: async (q, ok, given) => {
        if (!ok) await lib.addMistake({ source: 'placement', sourceId: test.id, sourceLabel: '程度測試', category: test.categories[q.category], q, given });
      },
      onFinish: (res) => showResult(res)
    });
  };

  const showResult = async (res) => {
    const answered = res.filter((r) => !r.skipped);
    const right = answered.filter((r) => r.correct).length;
    const levels = { overall: estimateLevel(res) };
    for (const s of store.SKILLS) {
      const sub = res.filter((r) => r.q.skill === s.id);
      levels[s.id] = sub.filter((r) => !r.skipped).length ? estimateLevel(sub) : null;
    }
    const cats = Object.entries(test.categories).map(([k, name]) => {
      const sub = answered.filter((r) => r.q.category === k);
      return { k, name, n: sub.length, acc: sub.length ? sub.filter((r) => r.correct).length / sub.length : null };
    });
    const weak = cats.filter((c) => c.acc !== null && c.acc < 0.6);
    const rec = { id: 'placement-' + Date.now(), type: 'placement', testId: test.id, date: today(), at: nowIso(), right, total: answered.length, skipped: res.length - answered.length, levels, categories: cats };
    await db.put('tests', rec);
    const filled = { ...levels };
    for (const s of store.SKILLS) if (filled[s.id] === null) filled[s.id] = (profile.levels && profile.levels[s.id] != null) ? profile.levels[s.id] : levels.overall;
    await store.saveProfile({ levels: filled, levelSource: 'test', lastTestAt: today(), onboarded: true });
    const got = await store.grant('placement', today());

    clear(box).append(
      h('div', { class: 'card', style: 'text-align:center' },
        h('h2', null, '測驗結果'),
        h('p', { class: 'result-big' }, store.LEVELS[levels.overall]),
        h('p', null, `答對 ${right} / ${answered.length}${rec.skipped ? `（略過 ${rec.skipped} 題）` : ''}`),
        got && got.xp ? h('p', { class: 'muted small' }, `獲得 ${got.xp} XP`) : null),
      h('div', { class: 'card' }, h('h2', null, '各項能力'),
        h('div', { class: 'stats' }, ...store.SKILLS.map((s) => h('div', { class: 'stat' }, h('b', { style: 'font-size:15px;font-family:inherit;font-weight:700' }, levels[s.id] === null ? '未測' : store.LEVELS[levels[s.id]]), h('span', null, s.name))))),
      h('div', { class: 'card' }, h('h2', null, '各類答對率'),
        h('ul', { class: 'cat-list' }, ...cats.map((c) => h('li', null, `${c.name}：`, c.acc === null ? '未作答' : `${Math.round(c.acc * 100)}%（${c.n} 題）`)))),
      h('div', { class: 'card' }, h('h2', null, '弱點分析與建議'),
        weak.length ? h('ul', null, ...weak.map((c) => h('li', null, h('strong', null, c.name), '：', ADVICE[c.k]))) : h('p', null, '各類答對率都在 60% 以上，可以挑戰更高難度的教材！'),
        h('p', { class: 'muted small' }, '答錯的題目已加入錯題本。結果只作為學習參考，可以在「我的」手動調整各項程度。')),
      h('div', { class: 'row gap', style: 'margin-top:14px' }, h('a', { class: 'btn btn-primary', href: '#/bookstore' }, '去讀每日教材'), h('a', { class: 'btn btn-ghost', href: '#/mistakes' }, '看錯題')));
  };

  intro();
}
