// 地圖 V3 的暫用底圖：用程式畫出草地、彎曲石板路、河流瀑布、池塘木橋、樹木花叢與路燈，四季各一套顏色。
// M 的正式底圖放進美術主題（theme.json 的 townV3.ground）後就不會用到這裡；見 docs/MAP_V3_ART_SLOTS.md。
import { curve, segments } from './town-paths.js';

const PAL = {
  spring: { grass: ['#CFE0A6', '#BCD493'], blot: ['#DCE9B8', '#AECB87'], path: '#E9DAC0', edge: '#BFA986', stone: ['#F6ECD9', '#D9C7A6', '#E3D3B6'], water: '#93CBDD', deep: '#6FB3CC', bank: '#A9B983', foam: '#F2FBFF', leaf: [['#F7C3D2', '#EFA6BC', '#FBDDE6'], ['#F7C3D2', '#EFA6BC', '#FBDDE6'], ['#9CC47E', '#7FAE66', '#B9D79C']], flower: ['#F59BB6', '#FFF3F6', '#F8D66D', '#C9A7E8'] },
  summer: { grass: ['#A5CB7B', '#8DBB67'], blot: ['#B7D88E', '#7CAC59'], path: '#E6D6B6', edge: '#B29B73', stone: ['#F3E8CF', '#D4C099', '#DFCFAB'], water: '#7CC5DE', deep: '#4FA6C6', bank: '#8DAA66', foam: '#F2FCFF', leaf: [['#6FA857', '#528B42', '#93C574'], ['#7FB562', '#5F984B', '#A2CF82'], ['#5D9A5B', '#457F47', '#80B878']], flower: ['#FFD24F', '#FF8E6E', '#FFFFFF', '#6FA8E8'] },
  autumn: { grass: ['#D9CB8C', '#C9B874'], blot: ['#E6D79B', '#BBA765'], path: '#E8D3B0', edge: '#B08F63', stone: ['#F5E6CB', '#D5B98F', '#E2CBA3'], water: '#8DBFCB', deep: '#659FB0', bank: '#B09E62', foam: '#F5FAFA', leaf: [['#D9583B', '#B8402B', '#EE8157'], ['#F0BE3E', '#D99F26', '#F9D872'], ['#E0813A', '#C2652A', '#F1A661']], flower: ['#E0733D', '#F3C04C', '#FFF1D8', '#B85C8A'] },
  winter: { grass: ['#EDF2F5', '#DDE7EE'], blot: ['#F9FCFD', '#CFDDE7'], path: '#D9CFC3', edge: '#A99E92', stone: ['#EFE8DF', '#C6BBAE', '#D8CEC2'], water: '#BBDDEA', deep: '#93C1D5', bank: '#C3D0D8', foam: '#FFFFFF', leaf: [['#5F8C79', '#4A7464', '#FFFFFF'], ['#6E9A86', '#54806E', '#FFFFFF'], ['#5F8C79', '#4A7464', '#FFFFFF']], flower: ['#D6495A', '#FFFFFF', '#E7C66B', '#FFFFFF'] }
};

function rng(seed) { let s = seed * 9301 + 49297; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; }
const smooth = (g, pts) => {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  const e = pts[pts.length - 1]; g.lineTo(e[0], e[1]);
};
const line = (g, pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); };
const oval = (g, x, y, rx, ry, fill) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };

function tree(g, x, y, s, c, winter) {
  oval(g, x, y, 15 * s, 5 * s, 'rgba(50,60,40,.2)');
  g.fillStyle = '#8A6A4E'; g.fillRect(x - 2.6 * s, y - 14 * s, 5.2 * s, 14 * s);
  if (winter) { // 積雪的松樹
    for (const [dy, w] of [[-8, 17], [-20, 14], [-31, 10]]) {
      g.fillStyle = c[0]; g.beginPath(); g.moveTo(x, y + (dy - 17) * s); g.lineTo(x + w * s, y + dy * s); g.lineTo(x - w * s, y + dy * s); g.fill();
      g.fillStyle = c[2]; g.beginPath(); g.moveTo(x, y + (dy - 18) * s); g.lineTo(x + w * 0.62 * s, y + (dy - 7) * s); g.quadraticCurveTo(x, y + (dy - 3) * s, x - w * 0.62 * s, y + (dy - 7) * s); g.fill();
    }
    return;
  }
  for (const [dx, dy, r, k] of [[0, -20, 15, 1], [-10, -23, 11, 1], [10, -23, 11, 1], [-5, -32, 12, 0], [7, -31, 11, 0], [-1, -24, 12, 0], [-6, -35, 5.5, 2], [5, -28, 4.5, 2], [-11, -25, 3.6, 2]]) oval(g, x + dx * s, y + dy * s, r * s, r * 0.92 * s, c[k]);
}
function lamp(g, x, y) {
  oval(g, x, y, 6, 2.4, 'rgba(50,60,40,.22)');
  g.fillStyle = '#5B5146'; g.fillRect(x - 1.3, y - 32, 2.6, 32); g.fillRect(x - 4, y - 2.5, 8, 2.5);
  g.fillStyle = '#FFE9A8'; g.fillRect(x - 4, y - 42, 8, 10);
  g.fillStyle = '#5B5146'; g.beginPath(); g.moveTo(x - 6.5, y - 41); g.lineTo(x, y - 48); g.lineTo(x + 6.5, y - 41); g.fill();
}
function bridge(g, a, b, winter) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), n = Math.round(len / 6);
  g.save(); g.translate(a[0], a[1]); g.rotate(Math.atan2(dy, dx));
  g.fillStyle = 'rgba(40,60,70,.22)'; g.fillRect(-2, -15, len + 4, 36);
  for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? '#B98A5C' : '#C89A6B'; g.fillRect((i * len) / n, -17, len / n - 0.8, 34); }
  g.fillStyle = '#8A6140'; g.fillRect(-3, -20, len + 6, 4); g.fillRect(-3, 16, len + 6, 4);
  if (winter) { g.fillStyle = '#fff'; g.fillRect(-3, -21.5, len + 6, 2.4); g.fillRect(-3, 14.5, len + 6, 2.4); }
  g.restore();
}

// boxes：建築佔的範圍 { x, y, w, h }，樹和花會避開；k：每單位幾像素
export function paintScene(cv, L, season, boxes, k) {
  const P = PAL[season] || PAL.spring, W = L.width, H = L.height, r = rng(L.seed), winter = season === 'winter';
  cv.width = Math.round(W * k); cv.height = Math.round(H * k);
  const g = cv.getContext('2d'); g.scale(cv.width / W, cv.height / H);
  g.lineCap = g.lineJoin = 'round';
  const bg = g.createLinearGradient(0, 0, W * 0.3, H); bg.addColorStop(0, P.grass[0]); bg.addColorStop(1, P.grass[1]);
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // 草地深淺色塊與小草
  g.globalAlpha = 0.34;
  for (let i = 0; i < (W * H) / 9000; i++) oval(g, r() * W, r() * H, 26 + r() * 60, 12 + r() * 26, P.blot[i % 2]);
  g.globalAlpha = 1; g.strokeStyle = P.blot[1]; g.lineWidth = 1.3;
  for (let i = 0; i < (W * H) / 1500; i++) { const x = r() * W, y = r() * H; g.beginPath(); g.moveTo(x - 2.4, y - 4); g.lineTo(x, y); g.lineTo(x + 2.4, y - 4.5); g.stroke(); }

  // 河流、瀑布、池塘
  for (const [w, c] of [[58, P.bank], [48, P.deep], [38, P.water]]) { smooth(g, L.river); g.lineWidth = w; g.strokeStyle = c; g.stroke(); }
  g.save(); g.setLineDash([16, 26]); g.globalAlpha = 0.75; g.strokeStyle = P.foam; g.lineWidth = 2;
  for (const off of [-9, 2, 11]) { const flat = W < H; smooth(g, L.river.map(([x, y]) => (flat ? [x + off * 3, y + off] : [x + off, y + off * 3]))); g.lineDashOffset = off * 5; g.stroke(); }
  g.restore();
  const wf = L.waterfall;
  if (wf) {
    const x0 = wf.x - wf.w / 2;
    for (let i = 0; i < 9; i++) oval(g, x0 + (i / 8) * wf.w, wf.y - wf.h / 2 + (i % 3) * 6, wf.w / 8 + 4, 12 + (i % 2) * 5, i % 2 ? '#A79F92' : '#948C80');
    g.fillStyle = '#8B8377'; g.fillRect(x0, wf.y - wf.h / 2 + 6, wf.w, wf.h * 0.72);
    const fall = g.createLinearGradient(0, wf.y - wf.h / 2, 0, wf.y + wf.h / 2); fall.addColorStop(0, P.water); fall.addColorStop(1, P.foam);
    g.fillStyle = fall; g.fillRect(wf.x - wf.w * 0.27, wf.y - wf.h / 2, wf.w * 0.54, wf.h);
    g.strokeStyle = P.foam; g.lineWidth = 2; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(wf.x + i * wf.w * 0.1, wf.y - wf.h / 2 + 4); g.lineTo(wf.x + i * wf.w * 0.1, wf.y + wf.h / 2 - 6); g.stroke(); }
    g.globalAlpha = 0.9; for (let i = 0; i < 8; i++) oval(g, wf.x - wf.w * 0.32 + (i / 7) * wf.w * 0.64, wf.y + wf.h / 2 + (i % 2) * 3, 7, 5, P.foam); g.globalAlpha = 1;
  }
  const pd = L.pond;
  if (pd) {
    oval(g, pd.x, pd.y, pd.rx + 7, pd.ry + 6, P.bank); oval(g, pd.x, pd.y, pd.rx, pd.ry, P.deep); oval(g, pd.x - 2, pd.y + 2, pd.rx - 6, pd.ry - 5, P.water);
    for (let i = 0; i < 16; i++) { const t = (i / 16) * 6.283; oval(g, pd.x + Math.cos(t) * (pd.rx + 4), pd.y + Math.sin(t) * (pd.ry + 4), 5 + (i % 3), 3.6 + (i % 2), i % 2 ? '#B9B1A4' : '#A39B8E'); }
    if (!winter) for (const [dx, dy] of [[-0.45, -0.2], [-0.3, 0.35], [0.5, 0.3]]) { oval(g, pd.x + dx * pd.rx, pd.y + dy * pd.ry, 7, 4, '#7FAE66'); oval(g, pd.x + dx * pd.rx + 2, pd.y + dy * pd.ry - 2, 2.6, 2.2, '#F7C3D2'); }
    bridge(g, [pd.x + pd.rx * 0.1, pd.y - pd.ry - 6], [pd.x + pd.rx * 0.1, pd.y + pd.ry + 6], winter);
  }

  // 建築腳下的空地：讓建築坐在場景裡
  for (const b of boxes) { g.globalAlpha = 0.55; oval(g, b.x + b.w / 2, b.y + b.h - 8, b.w * 0.6, 26, P.path); g.globalAlpha = 1; }
  // 彎曲石板路
  const segs = segments(L);
  for (const [id, b] of [['university', L.university], ...Object.entries(L.buildings)]) { const [x, y] = L.nodes[b.node || `d_${id}`]; segs.push({ pts: curve([x, y], [b.x, b.base - 6]) }); } // 門口到建築的一小段
  for (const [w, c] of [[31, P.edge], [26, P.path]]) { g.lineWidth = w; g.strokeStyle = c; for (const s of segs) line(g, s.pts); }
  for (const s of segs) for (let i = 1; i < s.pts.length; i++) {
    const a = s.pts[i - 1], b = s.pts[i], len = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
    for (let d = 0; d < len; d += 9) for (const o of [-8, 0, 8]) { const t = d / len, j = (r() - 0.5) * 3; oval(g, a.x + (b.x - a.x) * t + nx * (o + j), a.y + (b.y - a.y) * t + ny * (o + j), 3.6 + r() * 1.2, 2.8 + r(), P.stone[Math.floor(r() * 3)]); }
  }
  for (const [a, b] of L.bridges || []) bridge(g, L.nodes[a], L.nodes[b], winter);

  // 花叢與樹：避開道路、水面、建築
  const road = segs.flatMap((s) => s.pts), river = [];
  for (let i = 1; i < L.river.length; i++) river.push(...curve(L.river[i - 1], L.river[i]));
  const free = (x, y, m) => !road.some((p) => Math.hypot(p.x - x, p.y - y) < 20 + m) && !river.some((p) => Math.hypot(p.x - x, p.y - y) < 32 + m)
    && !(pd && ((x - pd.x) / (pd.rx + 14 + m)) ** 2 + ((y - pd.y) / (pd.ry + 12 + m)) ** 2 < 1) && !(wf && Math.abs(x - wf.x) < wf.w / 2 + m && Math.abs(y - wf.y) < wf.h / 2 + m + 20)
    && !boxes.some((b) => x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m * 0.4 + 6);
  for (let i = 0, n = 0; i < 1600 && n < L.trees * 2; i++) {
    const x = r() * W, y = r() * H; if (!free(x, y, 4)) continue; n++;
    if (winter) { oval(g, x, y, 13, 5, '#fff'); if (n % 3) continue; }
    const c = P.flower[n % 4];
    for (let j = 0; j < 7; j++) { const fx = x + (r() - 0.5) * 26, fy = y + (r() - 0.5) * 12; oval(g, fx, fy + 2, 2.4, 1.6, 'rgba(90,120,60,.5)'); oval(g, fx, fy, 2.3, 2.3, c); oval(g, fx, fy, 0.9, 0.9, '#FFF6CF'); }
  }
  const ts = [];
  for (let i = 0; i < 4000 && ts.length < L.trees; i++) {
    const x = r() * W, y = 34 + r() * (H - 30), s = 0.8 + r() * 0.5;
    if (free(x, y, 12) && free(x, y - 24, 8) && !ts.some((t) => Math.hypot(t.x - x, (t.y - y) * 1.3) < 30)) ts.push({ x, y, s, c: P.leaf[Math.floor(r() * 3)] });
  }
  for (const t of ts.sort((a, b) => a.y - b.y)) tree(g, t.x, t.y, t.s, t.c, winter);
  for (const [x, y] of L.lamps) lamp(g, x, y);
}
