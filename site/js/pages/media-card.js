// 學習成果卡：依歌曲／影片的學習內容產生圖片（1:1、4:5、9:16）與 PDF。
import { h, pageHeader, toast, download, ensureCss } from '../core/ui.js';
import * as M from '../core/media.js';
import { foxSvg } from '../core/fox.js';
import { today } from '../core/date.js';

const SIZES = { square: [1080, 1080, '1:1 正方形'], portrait: [1080, 1350, '4:5 直式'], story: [1080, 1920, '9:16 限時動態'] };
const C = { cream: '#F6F3EB', sage: '#A8B79D', forest: '#465B43', butter: '#F2E3B0', ink: '#2F3A2D', muted: '#5E5A53', paper: '#FFF8EE', fox: '#D98B57' };
const FONT = '-apple-system, "PingFang TC", "Apple SD Gothic Neo", "Noto Sans TC", "Noto Sans KR", "Microsoft JhengHei", "Malgun Gothic", sans-serif';

function loadImage(src) { return new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; }); }

function wrap(ctx, text, x, y, maxW, lh, maxLines = 3) {
  const chars = [...String(text || '')];
  let line = '', lines = 0;
  for (const ch of chars) {
    if (ctx.measureText(line + ch).width > maxW && line) {
      ctx.fillText(line, x, y); y += lh; line = ch; lines++;
      if (lines >= maxLines - 1) { const rest = chars.slice(chars.indexOf(ch)).join(''); let t = rest; while (ctx.measureText(t + '…').width > maxW && t.length) t = t.slice(0, -1); ctx.fillText(t + (t.length < rest.length ? '…' : ''), x, y); return y + lh; }
    } else line += ch;
  }
  if (line) { ctx.fillText(line, x, y); y += lh; }
  return y;
}

function rrect(ctx, x, y, w, hh, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + hh, r); ctx.arcTo(x + w, y + hh, x, y + hh, r); ctx.arcTo(x, y + hh, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

export async function drawCard(canvas, m, prog, sizeKey) {
  const [W, H] = SIZES[sizeKey];
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = C.cream; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.forest; ctx.fillRect(0, 0, W, 120);
  ctx.fillStyle = C.cream; ctx.font = `700 40px ${FONT}`; ctx.textBaseline = 'middle';
  ctx.fillText('차곡차곡 한국어', 56, 60);
  ctx.font = `500 30px ${FONT}`; ctx.fillStyle = C.butter; ctx.textAlign = 'right';
  ctx.fillText(m.type === 'video' ? '影音學習成果' : '聽歌學習成果', W - 56, 60); ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // 封面或小狐狸
  const art = 220;
  let y = 170;
  ctx.fillStyle = C.paper; rrect(ctx, 56, y, art, art, 28); ctx.fill();
  try {
    const src = m.cover || URL.createObjectURL(new Blob([foxSvg('happy', 140).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')], { type: 'image/svg+xml' }));
    const img = await loadImage(src);
    ctx.save(); rrect(ctx, 56, y, art, art, 28); ctx.clip();
    if (m.cover) { const s = Math.max(art / img.width, art / img.height); ctx.drawImage(img, 56 + (art - img.width * s) / 2, y + (art - img.height * s) / 2, img.width * s, img.height * s); }
    else { ctx.imageSmoothingEnabled = false; ctx.drawImage(img, 56 + 30, y + 40, 160, 149); }
    ctx.restore();
  } catch { /* 沒有圖片也能產生卡片 */ }
  const tx = 56 + art + 36, tw = W - tx - 56;
  ctx.fillStyle = C.forest; ctx.font = `700 54px ${FONT}`;
  let ty = wrap(ctx, m.title.ko, tx, y + 60, tw, 64, 2);
  ctx.fillStyle = C.muted; ctx.font = `400 32px ${FONT}`;
  ty = wrap(ctx, [m.title.alt, m.artist].filter(Boolean).join('・'), tx, ty + 6, tw, 42, 2);
  ctx.font = `400 28px ${FONT}`;
  ctx.fillText(`完成日期：${(prog.completedAt || '').slice(0, 10) || today()}`, tx, Math.max(ty + 10, y + art - 50));
  ctx.fillText(`測驗結果：${prog.bestScore ? `${prog.bestScore.mode} ${prog.bestScore.score}` : '尚未測驗'}`, tx, Math.max(ty + 50, y + art - 10));
  y += art + 60;

  // 重點文法 1–3
  const grammar = M.collectGrammar(m).slice(0, 3);
  let words = M.collectWords(m).slice(0, 10);
  const section = (title) => { ctx.fillStyle = C.forest; ctx.font = `700 36px ${FONT}`; ctx.fillText(title, 56, y); y += 20; ctx.fillStyle = C.sage; ctx.fillRect(56, y, W - 112, 4); y += 44; };
  if (grammar.length) {
    section('重點文法');
    for (const g of grammar) {
      ctx.fillStyle = C.paper; rrect(ctx, 56, y - 38, W - 112, 64, 16); ctx.fill();
      ctx.fillStyle = C.ink; ctx.font = `700 32px ${FONT}`; ctx.fillText(g.form, 80, y + 4);
      ctx.font = `400 28px ${FONT}`; ctx.fillStyle = C.muted;
      const gx = 80 + Math.min(ctx.measureText(g.form).width + 40, 380);
      wrap(ctx, g.meaning, gx, y + 4, W - gx - 80, 34, 1);
      y += 80;
    }
    y += 10;
  }
  if (words.length) {
    section('重點單字');
    const rows = Math.max(2, Math.floor((H - 110 - y) / 84));
    words = words.slice(0, rows * 2);
    const colW = (W - 112 - 24) / 2;
    words.forEach((w, i) => {
      const cx = 56 + (i % 2) * (colW + 24), cy = y + Math.floor(i / 2) * 84;
      ctx.fillStyle = C.paper; rrect(ctx, cx, cy - 42, colW, 70, 16); ctx.fill();
      ctx.fillStyle = C.ink; ctx.font = `700 30px ${FONT}`; ctx.fillText(w.lemma, cx + 22, cy + 4);
      ctx.font = `400 26px ${FONT}`; ctx.fillStyle = C.muted;
      const wx = cx + 22 + Math.min(ctx.measureText(w.lemma).width * 1.15 + 24, colW * 0.5);
      wrap(ctx, w.meaning, wx, cy + 4, cx + colW - wx - 16, 30, 1);
    });
    y += Math.ceil(words.length / 2) * 84;
  }
  if (!grammar.length && !words.length) { ctx.fillStyle = C.muted; ctx.font = `400 30px ${FONT}`; ctx.fillText('在時間軸加入單字與文法後，會顯示在這裡。', 56, y); }
  // 頁尾
  ctx.fillStyle = C.butter; ctx.fillRect(0, H - 90, W, 90);
  ctx.fillStyle = C.forest; ctx.font = `500 28px ${FONT}`;
  ctx.fillText('차곡차곡 한국어｜하루하루 쌓아 가는 나의 한국어', 56, H - 36);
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
    h('p', { class: 'muted small' }, '有上傳封面圖片時會使用封面，沒有則使用小狐狸插圖（YouTube 縮圖無法放進下載的圖片）。'));
  await redraw();
}
