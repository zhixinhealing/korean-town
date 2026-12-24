// 地圖 V3 的彎曲道路：節點＋曲線。畫石板路與夥伴走路共用同一份資料，走的一定是畫出來的路。
const STEPS = 14;

// 路段 [起點, 終點, 彎曲量]：彎曲量是控制點離中點的垂直距離（正負決定往哪邊彎）
export function curve(a, b, bend = 0) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  const cx = (a[0] + b[0]) / 2 - (dy / len) * bend * 2, cy = (a[1] + b[1]) / 2 + (dx / len) * bend * 2;
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS, u = 1 - t;
    return { x: u * u * a[0] + 2 * u * t * cx + t * t * b[0], y: u * u * a[1] + 2 * u * t * cy + t * t * b[1] };
  });
}
export const pathLength = (p) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - p[i].x, q.y - p[i].y), 0);
export function pointAt(path, d) {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], len = Math.hypot(b.x - a.x, b.y - a.y);
    if (d <= len) return { x: a.x + ((b.x - a.x) * d) / (len || 1), y: a.y + ((b.y - a.y) * d) / (len || 1) };
    d -= len;
  }
  return path[path.length - 1];
}
export const segments = (L) => L.paths.map(([a, b, bend]) => ({ a, b, pts: curve(L.nodes[a], L.nodes[b], bend) }));

// 最短路線（Dijkstra；節點只有二十幾個，直接掃描就夠快）
export function route(L, from, to) {
  const segs = segments(L), dist = { [from]: 0 }, prev = {}, done = new Set();
  for (;;) {
    const cur = Object.keys(dist).filter((n) => !done.has(n)).sort((a, b) => dist[a] - dist[b])[0];
    if (!cur) return null;
    if (cur === to) break;
    done.add(cur);
    for (const s of segs) {
      if (s.a !== cur && s.b !== cur) continue;
      const next = s.a === cur ? s.b : s.a, d = dist[cur] + pathLength(s.pts);
      if (dist[next] === undefined || d < dist[next]) { dist[next] = d; prev[next] = { from: cur, pts: s.a === cur ? s.pts : [...s.pts].reverse() }; }
    }
  }
  const out = [];
  for (let n = to; n !== from; n = prev[n].from) out.unshift(...prev[n].pts);
  return out.length ? out : [{ x: L.nodes[from][0], y: L.nodes[from][1] }];
}
// 從目前位置出發（可能在半路上）：先找最近的路段，沿著它走到比較順的那一端，再接最短路線
export function routeFrom(L, pos, to) {
  let best = null;
  for (const s of segments(L)) s.pts.forEach((p, i) => { const d = Math.hypot(p.x - pos.x, p.y - pos.y); if (!best || d < best.d) best = { d, s, i }; });
  const { s, i } = best, last = s.pts.length - 1;
  const ways = [];
  if (i === 0) ways.push(route(L, s.a, to)); else if (i === last) ways.push(route(L, s.b, to));
  else ways.push([...s.pts.slice(i), ...route(L, s.b, to)], [...s.pts.slice(0, i + 1).reverse(), ...route(L, s.a, to)]);
  return [pos, ...ways.sort((a, b) => pathLength(a) - pathLength(b))[0]];
}
