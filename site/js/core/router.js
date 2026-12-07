// 簡易路由：網址 # 後面的路徑決定顯示哪一頁，每一頁在需要時才載入（Lazy Loading）。
const routes = [];

// pattern 例：'lesson/:id'
export function route(pattern, loader, group = 'town') {
  const keys = [];
  const re = new RegExp('^' + pattern.split('/').map((p) => {
    if (p.startsWith(':')) { keys.push(p.slice(1)); return '([^/]+)'; }
    return p;
  }).join('/') + '$');
  routes.push({ re, keys, loader, group });
}

export function parse(hash = location.hash) {
  const raw = hash.replace(/^#\/?/, '');
  const [path, qs] = raw.split('?');
  const query = Object.fromEntries(new URLSearchParams(qs || ''));
  for (const r of routes) {
    const m = path.match(r.re);
    if (m) {
      const params = {};
      r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
      return { r, params, query, path };
    }
  }
  return null;
}

export function go(hash) { location.hash = hash; }
