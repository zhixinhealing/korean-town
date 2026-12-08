// YouTube 合法嵌入播放器（官方 IFrame API）。不下載、不轉存影片。
// 不是每支影片都允許嵌入：被擋時 onError 會收到說明文字。

export function parseYouTubeId(input) {
  if (!input) return null;
  const s = String(input).trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1, 12) || null;
    if (u.searchParams.get('v')) return u.searchParams.get('v').slice(0, 11);
    const m = u.pathname.match(/\/(embed|shorts|live)\/([\w-]{11})/);
    return m ? m[2] : null;
  } catch { return null; }
}

export function thumbUrl(id) { return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null; }

let apiPromise = null;
export function loadApi(timeoutMs = 12000) {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (prev) prev(); resolve(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { apiPromise = null; reject(new Error('無法連線到 YouTube。請確認網路，或這個環境不允許嵌入影片。')); };
    document.head.appendChild(s);
    setTimeout(() => { if (!(window.YT && window.YT.Player)) { apiPromise = null; reject(new Error('YouTube 播放器載入逾時。')); } }, timeoutMs);
  });
  return apiPromise;
}

const ERR = {
  2: '影片網址或 ID 不正確。',
  5: '這支影片無法在網頁播放器播放。',
  100: '找不到這支影片，可能已被刪除或設為私人。',
  101: '影片擁有者不允許在其他網站嵌入播放，請改用其他官方上傳的版本。',
  150: '影片擁有者不允許在其他網站嵌入播放，請改用其他官方上傳的版本。'
};

// 建立播放器。回傳控制物件；所有方法在播放器未就緒時安全地不做事。
export async function createPlayer(el, videoId, { onReady, onState, onError, onTime, captions = false, start = 0 } = {}) {
  const YT = await loadApi();
  let player = null, timer = null, ready = false;
  await new Promise((resolve) => {
    player = new YT.Player(el, {
      videoId, width: '100%', height: '100%',
      playerVars: { playsinline: 1, rel: 0, modestbranding: 1, enablejsapi: 1, ...(/^https?:$/.test(location.protocol) ? { origin: location.origin } : {}), ...(captions ? { cc_load_policy: 1, cc_lang_pref: 'ko', hl: 'ko', start: Math.floor(start) } : { cc_load_policy: 0 }) },
      events: {
        onReady: () => { ready = true; resolve(); onReady && onReady(); },
        onStateChange: (e) => onState && onState(e.data),
        onError: (e) => { onError && onError(ERR[e.data] || `播放器錯誤（代碼 ${e.data}）`); resolve(); }
      }
    });
  });
  if (onTime) timer = setInterval(() => { if (ready && player.getCurrentTime) onTime(player.getCurrentTime()); }, 250);
  return {
    get ready() { return ready; },
    play: () => ready && player.playVideo(),
    pause: () => ready && player.pauseVideo(),
    seek: (t) => ready && player.seekTo(t, true),
    time: () => (ready ? player.getCurrentTime() : 0),
    duration: () => (ready ? player.getDuration() : 0),
    rates: () => (ready && player.getAvailablePlaybackRates ? player.getAvailablePlaybackRates() : [1]),
    setRate: (r) => ready && player.setPlaybackRate(r),
    playing: () => ready && player.getPlayerState() === 1,
    state: () => (ready && player.getPlayerState ? player.getPlayerState() : -2),
    destroy: () => { clearInterval(timer); try { player.destroy(); } catch { /* 忽略 */ } }
  };
}
