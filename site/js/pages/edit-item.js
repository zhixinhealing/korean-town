// 新增／編輯單字或文法（手動輸入）
import { h, pageHeader, toast } from '../core/ui.js';
import * as db from '../core/db.js';
import * as lib from '../core/library.js';
import * as srs from '../core/srs.js';

const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);
// 例句一行一句，格式「韓文 | 中文」
const parseEx = (s) => lines(s).map((l) => { const [ko, zh] = l.split('|').map((x) => (x || '').trim()); return { ko, zh: zh || '', label: '自行新增' }; });
const fmtEx = (arr) => (arr || []).map((e) => `${e.ko}${e.zh ? ' | ' + e.zh : ''}`).join('\n');

function field(label, el, hint) {
  return h('label', { class: 'field' }, h('span', null, label, hint ? h('em', { class: 'muted', style: 'font-style:normal' }, `（${hint}）`) : null), el);
}

export async function render({ app, params }) {
  const kind = params.kind === 'grammar' ? 'grammar' : 'vocab';
  const isNew = params.id === 'new';
  const it = isNew ? null : await db.get(kind, params.id);
  const back = isNew ? (kind === 'vocab' ? '#/library' : '#/library?tab=grammar') : `#/${kind === 'vocab' ? 'word' : 'grammar'}/${encodeURIComponent(params.id)}`;
  const inp = (v, attrs = {}) => { const e = h('input', { class: 'input', type: 'text', ...attrs }); e.value = v || ''; return e; };
  const ta = (v, attrs = {}) => { const e = h('textarea', { class: 'textarea', ...attrs }); e.value = v || ''; return e; };
  const f = {};
  let form;

  if (kind === 'vocab') {
    f.lemma = inp(it?.lemma, { lang: 'ko', required: true });
    if (!isNew) f.lemma.disabled = true;
    f.meaning = inp(it ? it.senses[0].meaning : '');
    f.pos = inp(it ? it.senses[0].pos : '');
    f.more = ta(it ? it.senses.slice(1).map((s) => `${s.meaning}${s.pos ? ' | ' + s.pos : ''}`).join('\n') : '');
    f.pron = inp(it?.pronunciation, { lang: 'ko' });
    f.sound = inp(it?.soundChange);
    f.coll = ta((it?.collocations || []).join('\n'), { lang: 'ko' });
    f.conj = ta((it?.conjugations || []).join('\n'), { lang: 'ko' });
    f.ex = ta(fmtEx(it?.examples));
    f.notes = ta(it?.notes);
    form = [field('韓文原形', f.lemma, '必填，例：미리'), field('中文意思', f.meaning, '必填'), field('詞性', f.pos, '例：副詞'),
      field('其他詞義', f.more, '一行一個：意思 | 詞性'), field('實際發音', f.pron, '例：[미리]'), field('音變', f.sound),
      field('常用搭配', f.coll, '一行一個'), field('活用', f.conj, '一行一個'), field('例句', f.ex, '一行一句：韓文 | 中文'), field('個人筆記', f.notes)];
  } else {
    f.form = inp(it?.form, { lang: 'ko' });
    if (!isNew) f.form.disabled = true;
    f.meaning = inp(it?.meaning);
    f.attach = inp(it?.attach); f.batchim = inp(it?.batchim); f.usage = ta(it?.usage);
    f.ex = ta(fmtEx(it?.examples));
    f.similar = ta((it?.similar || []).map((s) => `${s.form} | ${s.diff}`).join('\n'));
    f.mistakes = ta((it?.mistakes || []).join('\n'));
    f.notes = ta(it?.notes);
    form = [field('文法形式', f.form, '必填，例：-게 되다'), field('中文意思', f.meaning, '必填'), field('接續方式', f.attach), field('收尾音變化', f.batchim),
      field('使用情境', f.usage), field('例句', f.ex, '一行一句：韓文 | 中文'), field('相似文法', f.similar, '一行一個：文法 | 差異說明'), field('常見錯誤', f.mistakes, '一行一個'), field('個人筆記', f.notes)];
  }

  const save = h('button', { class: 'btn btn-primary btn-block', type: 'button' }, '儲存');
  save.addEventListener('click', async () => {
    if (kind === 'vocab') {
      if (!f.lemma.value.trim() || !f.meaning.value.trim()) { toast('請填寫韓文原形與中文意思'); return; }
      const senses = [{ meaning: f.meaning.value.trim(), pos: f.pos.value.trim() }, ...lines(f.more.value).map((l) => { const [m, p] = l.split('|').map((x) => (x || '').trim()); return { meaning: m, pos: p || '' }; })];
      let rec = it;
      if (isNew) {
        const existed = await db.get('vocab', lib.vocabId(f.lemma.value));
        rec = await lib.upsertVocab({ lemma: f.lemma.value, meaning: senses[0].meaning, pos: senses[0].pos }, null);
        if (existed) toast('這個單字已存在，已把新詞義合併進去');
      }
      rec = await db.get('vocab', rec.id);
      if (!isNew) rec.senses = senses;
      else for (const s of senses.slice(1)) if (!rec.senses.some((x) => x.meaning === s.meaning)) rec.senses.push(s);
      Object.assign(rec, { pronunciation: f.pron.value.trim(), soundChange: f.sound.value.trim(), collocations: lines(f.coll.value), conjugations: lines(f.conj.value), examples: parseEx(f.ex.value), notes: f.notes.value });
      await db.put('vocab', rec);
      await srs.ensure('vocab', rec.id);
      toast('已儲存');
      location.hash = `#/word/${encodeURIComponent(rec.id)}`;
    } else {
      if (!f.form.value.trim() || !f.meaning.value.trim()) { toast('請填寫文法形式與中文意思'); return; }
      let rec = it || await lib.upsertGrammar({ form: f.form.value, meaning: f.meaning.value.trim() }, null);
      rec = await db.get('grammar', rec.id);
      Object.assign(rec, { meaning: f.meaning.value.trim(), attach: f.attach.value.trim(), batchim: f.batchim.value.trim(), usage: f.usage.value.trim(), examples: parseEx(f.ex.value),
        similar: lines(f.similar.value).map((l) => { const [form, diff] = l.split('|').map((x) => (x || '').trim()); return { form, diff: diff || '' }; }), mistakes: lines(f.mistakes.value), notes: f.notes.value });
      await db.put('grammar', rec);
      await srs.ensure('grammar', rec.id);
      toast('已儲存');
      location.hash = `#/grammar/${encodeURIComponent(rec.id)}`;
    }
  });

  app.append(pageHeader(`${isNew ? '新增' : '編輯'}${kind === 'vocab' ? '單字' : '文法'}`, null, back), h('div', { class: 'card' }, ...form, save));
}
