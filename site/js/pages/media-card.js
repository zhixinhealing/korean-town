// 學習成果卡：依歌曲／影片的學習內容產生圖片（1:1、4:5、9:16）與 PDF。
import { h, pageHeader, toast, download, ensureCss } from '../core/ui.js';
import * as M from '../core/media.js';
import { foxSvg } from '../core/fox.js';
import * as art from '../core/art.js';
import * as CP from '../core/companion.js';
import { today } from '../core/date.js';

const SIZES = { square: [1080, 1080, '1:1 正方形'], portrait: [1080, 1350, '4:5 直式'], story: [1080, 1920, '9:16 限時動態'] };
const C = { cream: '#F6F3EB', sage: '#A8B79D', forest: '#465B43', butter: '#F2E3B0', ink: '#2F3A2D', muted: '#5E5A53', paper: '#FFF8EE', fox: '#D98B57' };
const FONT = '-apple-system, "PingFang TC", "Apple SD Gothic Neo", "Noto Sans TC", "Noto Sans KR", "Microsoft JhengHei", "Malgun Gothic", sans-serif';

function loadImage(src) { return new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; }); }

// 把文字切成不超過 maxW 的行；超過 maxLines 時最後一行加「…」。只計算，不畫。
function lines(ctx, text, maxW, maxLines = 99) {
  const chars = [...String(text || '')];
  const out = [];
  let line = '';
  for (const ch of chars) {
    if (line && ctx.measureText(line + ch).width > maxW) { out.push(line); line = ch === ' ' ? '' : ch; }
    else line += ch;
  }
  if (line) out.push(line);
  if (out.length > maxLines) {
    let last = out[maxLines - 1];
    while (last.length && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
    out.length = maxLines; out[maxLines - 1] = last + '…';
  }
  return out;
}
// 畫多行文字，回傳下一行的 y
function drawLines(ctx, arr, x, y, lh) { for (const l of arr) { ctx.fillText(l, x, y); y += lh; } return y; }

function rrect(ctx, x, y, w, hh, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + hh, r); ctx.arcTo(x + w, y + hh, x, y + hh, r); ctx.arcTo(x, y + hh, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

// 版面尺寸（單位：畫布像素）
const PAD = 56, HEADER = 120, FOOTER = 90, SECTION_HEAD = 64, G_ROW = 80, W_ROW = 84, S_ROW_LINE = 40;

// 先量好每一區需要的高度，再決定放幾條文法、幾個單字、幾句句子，保證不會超出卡片或被頁尾蓋住
export function planCard(ctx, m, sizeKey) {
  const [W, H] = SIZES[sizeKey];
  const artSize = sizeKey === 'square' ? 200 : 240;
  const tx = PAD + artSize + 36, tw = W - tx - PAD;
  // 標題：太長時縮小字級，最多兩行
  let titleSize = 54, titleLines;
  for (; titleSize >= 38; titleSize -= 4) { ctx.font = `700 ${titleSize}px ${FONT}`; titleLines = lines(ctx, m.title.ko || '（未命名）', tw, 2); if (titleLines.length === 1 || titleSize <= 42) break; }
  ctx.font = `400 30px ${FONT}`;
  const subLines = lines(ctx, [m.title.alt, m.artist].filter(Boolean).join('・'), tw, 1);
  const textH = titleLines.length * (titleSize + 10) + subLines.length * 40 + 2 * 40 + 10;
  const heroTop = HEADER + 44;
  const heroH = Math.max(artSize, textH);
  const bodyTop = heroTop + heroH + 56;
  const bodyBottom = H - FOOTER - 30;
  let room = bodyBottom - bodyTop;

  const allG = M.collectGrammar(m), allW = M.collectWords(m);
  const allS = (m.segments || []).filter((x) => x.ko);
  const plan = { W, H, art: artSize, tx, tw, titleSize, titleLines, subLines, heroTop, bodyTop, grammar: [], words: [], sentences: [] };
  // 文法最多 3 條，但至少留空間給 2 列單字
  const wordMin = allW.length ? SECTION_HEAD + Math.min(2, Math.ceil(allW.length / 2)) * W_ROW : 0;
  if (allG.length) {
    const fit = Math.floor((room - wordMin - SECTION_HEAD - 10) / G_ROW);
    const n = Math.max(0, Math.min(3, allG.length, fit));
    if (n) { plan.grammar = allG.slice(0, n); room -= SECTION_HEAD + n * G_ROW + 10; }
  }
  if (allW.length) {
    const rows = Math.floor((room - SECTION_HEAD) / W_ROW);
    const want = Math.min(Math.ceil(allW.length / 2), sizeKey === 'square' ? 3 : 5);
    const r = Math.max(0, Math.min(rows, want));
    if (r) { plan.words = allW.slice(0, r * 2); room -= SECTION_HEAD + r * W_ROW; }
  }
  // 直式與限時動態還有空間時，加上「重點句子」
  if (sizeKey !== 'square' && allS.length) {
    ctx.font = `600 30px ${FONT}`;
    const segs = [];
    let used = SECTION_HEAD;
    for (const sg of allS.slice(0, 6)) {
      const ko = lines(ctx, sg.ko, W - PAD * 2 - 48, 2);
      ctx.font = `400 26px ${FONT}`;
      const zh = sg.zh ? lines(ctx, sg.zh, W - PAD * 2 - 48, 1) : [];
      ctx.font = `600 30px ${FONT}`;
      const need = ko.length * S_ROW_LINE + zh.length * 34 + 36;
      if (used + need > room) break;
      used += need; segs.push({ ko, zh, need });
    }
    if (segs.length) { plan.sentences = segs; room -= used; }
  }
  plan.spare = room;
  return plan;
}

export async function drawCard(canvas, m, prog, sizeKey) {
  const [W, H] = SIZES[sizeKey];
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const P = planCard(ctx, m, sizeKey);
  ctx.fillStyle = C.cream; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.forest; ctx.fillRect(0, 0, W, HEADER);
  ctx.fillStyle = C.cream; ctx.font = `700 40px ${FONT}`; ctx.textBaseline = 'middle';
  ctx.fillText('차곡차곡 한국어', PAD, 60);
  ctx.font = `500 30px ${FONT}`; ctx.fillStyle = C.butter; ctx.textAlign = 'right';
  ctx.fillText(m.type === 'video' ? '影音學習成果' : '聽歌學習成果', W - PAD, 60); ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // 封面或小狐狸
  const artW = P.art, y0 = P.heroTop;
  ctx.fillStyle = C.paper; rrect(ctx, PAD, y0, artW, artW, 28); ctx.fill();
  try {
    // 沒有封面時用目前的學習夥伴（有正式圖片用「慶祝」動作，沒有就用內建小狐狸）
    const buddy = CP.currentId();
    const buddyUrl = !m.cover && art.companionAvailable(buddy) ? art.companionUrl(buddy, 'happy', 'celebrating') : null;
    const src = m.cover || buddyUrl || URL.createObjectURL(new Blob([foxSvg('happy', 140).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')], { type: 'image/svg+xml' }));
    const img = await loadImage(src);
    ctx.save(); rrect(ctx, PAD, y0, artW, artW, 28); ctx.clip();
    if (m.cover) { const s = Math.max(artW / img.width, artW / img.height); ctx.drawImage(img, PAD + (artW - img.width * s) / 2, y0 + (artW - img.height * s) / 2, img.width * s, img.height * s); }
    else if (buddyUrl) { const fw = artW * 0.86; ctx.drawImage(img, PAD + (artW - fw) / 2, y0 + (artW - fw) / 2, fw, fw); }
    else { ctx.imageSmoothingEnabled = false; const fw = artW * 0.72; ctx.drawImage(img, PAD + (artW - fw) / 2, y0 + (artW - fw * 0.93) / 2, fw, fw * 0.93); }
    ctx.restore();
  } catch { /* 沒有圖片也能產生卡片 */ }
  ctx.fillStyle = C.forest; ctx.font = `700 ${P.titleSize}px ${FONT}`;
  let ty = drawLines(ctx, P.titleLines, P.tx, y0 + P.titleSize, P.titleSize + 10);
  ctx.fillStyle = C.muted; ctx.font = `400 30px ${FONT}`;
  ty = drawLines(ctx, P.subLines, P.tx, ty + 4, 40);
  ctx.font = `400 27px ${FONT}`;
  const score = prog.bestScore ? `${prog.bestScore.mode} ${prog.bestScore.score}` : '尚未測驗';
  ty = drawLines(ctx, lines(ctx, `完成日期：${(prog.completedAt || '').slice(0, 10) || today()}`, P.tw, 1), P.tx, ty + 16, 40);
  drawLines(ctx, lines(ctx, `測驗結果：${score}`, P.tw, 1), P.tx, ty, 40);

  let y = P.bodyTop;
  const section = (title) => { ctx.fillStyle = C.forest; ctx.font = `700 36px ${FONT}`; ctx.fillText(title, PAD, y); y += 20; ctx.fillStyle = C.sage; ctx.fillRect(PAD, y, W - PAD * 2, 4); y += 44; };
  if (P.grammar.length) {
    section('重點文法');
    for (const g of P.grammar) {
      ctx.fillStyle = C.paper; rrect(ctx, PAD, y - 40, W - PAD * 2, 64, 16); ctx.fill();
      ctx.fillStyle = C.ink; ctx.font = `700 32px ${FONT}`;
      const form = lines(ctx, g.form, 360, 1)[0] || '';
      ctx.fillText(form, PAD + 24, y + 2);
      const gx = PAD + 24 + Math.min(ctx.measureText(form).width + 36, 400);
      ctx.font = `400 28px ${FONT}`; ctx.fillStyle = C.muted;
      ctx.fillText(lines(ctx, g.meaning, W - PAD - 24 - gx, 1)[0] || '', gx, y + 2);
      y += G_ROW;
    }
    y += 10;
  }
  if (P.words.length) {
    section('重點單字');
    const colW = (W - PAD * 2 - 24) / 2;
    P.words.forEach((w, i) => {
      const cx = PAD + (i % 2) * (colW + 24), cy = y + Math.floor(i / 2) * W_ROW;
      ctx.fillStyle = C.paper; rrect(ctx, cx, cy - 42, colW, 70, 16); ctx.fill();
      ctx.fillStyle = C.ink; ctx.font = `700 30px ${FONT}`;
      const lemma = lines(ctx, w.lemma, colW * 0.5, 1)[0] || '';
      ctx.fillText(lemma, cx + 22, cy + 4);
      const wx = cx + 22 + ctx.measureText(lemma).width + 20;
      ctx.font = `400 26px ${FONT}`; ctx.fillStyle = C.muted;
      ctx.fillText(lines(ctx, w.meaning, cx + colW - wx - 18, 1)[0] || '', wx, cy + 4);
    });
    y += Math.ceil(P.words.length / 2) * W_ROW;
  }
  if (P.sentences.length) {
    section('重點句子');
    for (const sg of P.sentences) {
      ctx.fillStyle = C.paper; rrect(ctx, PAD, y - 40, W - PAD * 2, sg.need - 12, 16); ctx.fill();
      ctx.fillStyle = C.ink; ctx.font = `600 30px ${FONT}`;
      let yy = drawLines(ctx, sg.ko, PAD + 24, y, S_ROW_LINE);
      ctx.fillStyle = C.muted; ctx.font = `400 26px ${FONT}`;
      drawLines(ctx, sg.zh, PAD + 24, yy - 4, 34);
      y += sg.need;
    }
  }
  if (!P.grammar.length && !P.words.length && !P.sentences.length) { ctx.fillStyle = C.muted; ctx.font = `400 30px ${FONT}`; ctx.fillText('在時間軸加入單字與文法後，會顯示在這裡。', PAD, y); }
  // 頁尾
  ctx.fillStyle = C.butter; ctx.fillRect(0, H - FOOTER, W, FOOTER);
  ctx.fillStyle = C.forest; ctx.font = `500 28px ${FONT}`;
  ctx.fillText(lines(ctx, '차곡차곡 한국어｜하루하루 쌓아 가는 나의 한국어', W - PAD * 2, 1)[0], PAD, H - 36);
  canvas.dataset.bottom = String(Math.round(y)); // 測試用：內容最下緣
}

export async function render({ app, params }) {
  ensureCss('css/media.css');
  const m = await M.getMedia(params.id);
  if (!m) { app.append(pageHeader('找不到教材', null, '#/records')); return; }
  const prog = await M.getProgress(m.id);
  let size = 'square';
  const canvas = h('canvas', { class: 'card-canvas', role: 'img', 'aria-label': `${m.title.ko} 學習成果卡` });
  const redraw = () => drawCard(canvas, m, prog, size);
  const sizeBtns = h('div', { class: 'tabs' }, ...Object.entries(SIZES).map(([k, [, , label]]) => {
    const b = h('button', { type: 'button', class: k === size ? 'on' : '' }, label);
    b.addEventListener('click', async () => { size = k; sizeBtns.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); await redraw(); });
    return b;
  }));
  const png = h('button', { class: 'btn btn-primary', type: 'button' }, '下載 PNG 圖片');
  png.addEventListener('click', () => canvas.toBlob((blob) => blob ? download(`成果卡-${m.title.ko}-${SIZES[size][2].split(' ')[0].replace(':', 'x')}.png`, blob, 'image/png') : toast('圖片產生失敗'), 'image/png'));
  const pdf = h('button', { class: 'btn btn-soft', type: 'button' }, '列印／存成 PDF');
  pdf.addEventListener('click', () => {
    const url = canvas.toDataURL('image/png');
    const img = h('img', { class: 'print-card', src: url, alt: '' });
    document.body.append(img); document.body.classList.add('printing-card');
    setTimeout(() => { try { window.print(); } catch { toast('這個環境不支援列印，請改用下載 PNG'); } document.body.classList.remove('printing-card'); img.remove(); }, 80);
  });
  app.append(pageHeader('學習成果卡', '학습 카드', `#/media/${encodeURIComponent(m.id)}`), sizeBtns,
    h('div', { class: 'card-preview' }, canvas),
    h('div', { class: 'row gap', style: 'margin-top:12px' }, png, pdf),
    h('p', { class: 'muted small' }, '有上傳封面圖片時會使用封面，沒有則使用學習夥伴插圖（YouTube 縮圖無法放進下載的圖片）。'));
  await redraw();
}
