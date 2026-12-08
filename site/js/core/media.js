// 唱片行與電影院共用的「影音時間軸教材」資料模型與工具。
import * as db from './db.js';
import { nowIso } from './date.js';
import { parseYouTubeId } from './youtube.js';

export const SONG_CATEGORIES = ['抒情', '舞曲', 'OST', '嘻哈', '獨立樂團', '民謠', '其他'];
export const VIDEO_CATEGORIES = ['韓劇片段', '韓國綜藝', 'YouTuber', '生活 Vlog', '韓文新聞', '韓文教學影片', '其他'];
export const DIFFICULTY = ['初級', '初中級', '中級', '中高級', '高級'];

// 秒數 ↔「分:秒.小數」
export function fmtTime(sec) {
  if (sec === null || sec === undefined || isNaN(sec)) return '';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}
export function parseTime(str) {
  if (typeof str === 'number') return str;
  const t = String(str || '').trim();
  if (!t) return null;
  const parts = t.split(':').map(Number);
  if (parts.some(isNaN)) return null;
  return parts.length === 2 ? parts[0] * 60 + parts[1] : parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0];
}

const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function blankMedia(kind = 'song') {
  return {
    kind: 'media', schemaVersion: 1, id: uid(kind === 'song' ? 'song-' : 'video-'), type: kind,
    title: { ko: '', alt: '' }, artist: '', youtube: '', cover: null, category: '', difficulty: '初中級', notes: '',
    favorite: false, source: { lyrics: 'user', note: '歌詞／台詞由使用者自行輸入或合法取得的短句' },
    segments: [], createdAt: nowIso()
  };
}

export function blankSegment(start = 0) {
  return { id: uid('s'), start, end: start + 5, ko: '', zh: '', chorus: false, words: [], grammar: [], speech: null, quiz: [] };
}

// 整理匯入或編輯的資料：補上缺少的欄位、依開始時間排序
export function normalize(m) {
  const base = blankMedia(m.type === 'video' ? 'video' : 'song');
  const out = { ...base, ...m, title: { ...base.title, ...(m.title || {}) } };
  out.youtubeId = parseYouTubeId(out.youtube);
  out.segments = (m.segments || []).map((s) => ({ ...blankSegment(), ...s, start: parseTime(s.start) ?? 0, end: parseTime(s.end) ?? 0 }))
    .sort((a, b) => a.start - b.start);
  return out;
}

export async function listMedia(type, { includeBuiltin = true } = {}) {
  return (await db.all('media')).filter((m) => (!type || m.type === type) && (includeBuiltin || !isBuiltin(m.id)))
    .sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

// ---- 網站內建歌曲（content/songs/，不用匯入就能看到）----
export const SONG_GROUPS = { slow: '慢歌', ost: '韓劇 OST', upbeat: '節奏輕快' };
let builtinCache = null;
export function isBuiltin(id) { return String(id || '').startsWith('builtin-'); }
export function listBuiltin() {
  if (!builtinCache) {
    builtinCache = fetch('content/songs/index.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : { songs: [] }))
      .then((idx) => Promise.all((idx.songs || []).map((e) => fetch(`content/songs/${e.file}`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null))))
      .then((list) => list.filter(Boolean).map((m) => normalize({ ...m, builtin: true })))
      .catch(() => { builtinCache = null; return []; });
  }
  return builtinCache;
}

// 先找使用者自己的資料（含自訂過的內建歌），找不到再找網站內建歌曲
export async function getMedia(id) {
  const m = await db.get('media', id);
  if (m) return normalize(m);
  if (isBuiltin(id)) return (await listBuiltin()).find((x) => x.id === id) || null;
  return null;
}
export async function saveMedia(m) { const n = normalize(m); delete n.youtubeId; return db.put('media', n); }
export async function deleteMedia(id) { await db.del('media', id); await db.del('mediaProgress', id); }

export async function getProgress(id) {
  return (await db.get('mediaProgress', id)) || { mediaId: id, lastSegment: 0, seen: [], completed: false, modes: {}, bestScore: null, completedAt: null };
}
export async function saveProgress(p) { return db.put('mediaProgress', p); }

// 從片段整理出所有單字與文法（去除重複），用於測驗與成果卡
export function collectWords(m) {
  const map = new Map();
  for (const s of m.segments) for (const w of s.words || []) if (w.lemma && !map.has(w.lemma)) map.set(w.lemma, { ...w, segId: s.id });
  return [...map.values()];
}
export function collectGrammar(m) {
  const map = new Map();
  for (const s of m.segments) for (const g of s.grammar || []) if (g.form && !map.has(g.form)) map.set(g.form, { ...g, segId: s.id });
  return [...map.values()];
}

export function validateMedia(m) {
  const errors = [];
  if (!m || typeof m !== 'object') return { ok: false, errors: ['不是有效的 JSON 物件'] };
  if (m.kind !== 'media') errors.push('kind 必須是 "media"');
  if (!['song', 'video'].includes(m.type)) errors.push('type 必須是 "song" 或 "video"');
  if (!m.title || !m.title.ko) errors.push('缺少 title.ko');
  if (!Array.isArray(m.segments)) errors.push('segments 必須是陣列');
  else m.segments.forEach((s, i) => {
    if (parseTime(s.start) === null || parseTime(s.end) === null) errors.push(`segments[${i}] 的 start／end 時間格式不正確（例：1:23.5 或秒數）`);
    else if (parseTime(s.end) <= parseTime(s.start)) errors.push(`segments[${i}] 的結束時間必須晚於開始時間`);
    if (!s.ko) errors.push(`segments[${i}] 缺少 ko（韓文短句）`);
  });
  return { ok: errors.length === 0, errors };
}

// ---- 唱片行：所有歌曲（內建＋自己新增）、搜尋、能學什麼、我的歌單 ----
export async function listSongs() {
  const mine = (await listMedia('song')).map(normalize);
  const ids = new Set(mine.map((m) => m.id));
  // 自訂過的內建歌，仍保留內建的分組與排序
  const merged = [...(await listBuiltin()).map((b) => (ids.has(b.id) ? { ...mine.find((x) => x.id === b.id), builtin: true, group: b.group, intro: b.intro } : b)), ...mine.filter((m) => !isBuiltin(m.id))];
  return merged;
}
export function teaches(m, n = 4) {
  const w = collectWords(m).map((x) => x.lemma), g = collectGrammar(m).map((x) => x.form);
  return { words: w, grammar: g, short: [...w.slice(0, n), ...g.slice(0, 2)] };
}
export function matchSong(m, q) {
  if (!q) return true;
  const t = teaches(m);
  const hay = [m.title.ko, m.title.alt, m.artist, m.difficulty, m.category, SONG_GROUPS[m.group] || '', m.intro || '',
    ...t.words, ...t.grammar, ...collectWords(m).map((w) => w.meaning), ...m.segments.map((s) => s.focus || '')].join(' ').toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((k) => hay.includes(k));
}
// 目前播放時間落在哪一段教材；不在任何一段時回傳 -1（沒有教材的地方）
export function segAt(segs, t) { return segs.findIndex((s) => t >= s.start && t < s.end); }
export function lineAt(lines, t) {
  let k = -1;
  for (let i = 0; i < lines.length; i++) { if (lines[i].start <= t + 0.05) k = i; else break; }
  return k;
}
export const fmtClock = (t) => (t >= 9000 ? '結束' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);

// 我的歌單（存在這台裝置，會跟著備份一起匯出）
export async function getLists() { return db.kvGet('songLists', []); }
export async function saveLists(l) { await db.kvSet('songLists', l); return l; }
export async function createList(name) {
  const lists = await getLists();
  const l = { id: 'l' + Date.now().toString(36), name: String(name || '').trim().slice(0, 20) || `我的歌單 ${lists.length + 1}`, songs: [], createdAt: nowIso() };
  lists.push(l); await saveLists(lists); return l;
}
export async function toggleInList(listId, songId) {
  const lists = await getLists(); const l = lists.find((x) => x.id === listId); if (!l) return false;
  const on = !l.songs.includes(songId);
  l.songs = on ? [...l.songs, songId] : l.songs.filter((x) => x !== songId);
  await saveLists(lists); return on;
}
