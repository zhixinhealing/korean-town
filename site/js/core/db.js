// 個人學習資料庫（IndexedDB）。瀏覽器不支援或被封鎖時，自動改用 localStorage。
// 每筆資料寫入時會自動加上 updatedAt，未來跨裝置同步時用來判斷哪一筆比較新。

const DB_NAME = 'korean-town';
const DB_VERSION = 2;

// 資料表定義：名稱 → 主鍵欄位。新增資料表時要把 DB_VERSION +1。
export const STORES = {
  kv: 'key',              // 設定、個人檔案、雜項
  vocab: 'id',            // 單字庫
  grammar: 'id',          // 文法庫
  srs: 'id',              // 間隔複習排程
  mistakes: 'id',         // 錯題本
  ledger: 'id',           // 金幣與經驗值紀錄（防止重複領取）
  activity: 'date',       // 每日學習紀錄
  lessonProgress: 'lessonId', // 每日教材的閱讀進度、筆記、造句
  userLessons: 'id',      // 使用者匯入的教材
  tests: 'id',            // 程度測試、每週測驗結果
  snapshots: 'id',        // 還原點（完整資料備份）
  // ---- v2 新增 ----
  media: 'id',            // 唱片行歌曲與電影院影片（含時間軸教材）
  mediaProgress: 'mediaId', // 歌曲／影片學習進度與測驗結果
  gameProgress: 'levelId',  // 冒險關卡星數與最佳成績
  talkProgress: 'scenarioId', // 咖啡廳情境會話進度
  diary: 'id',            // 屋頂・韓文日記
  inventory: 'itemId',    // 擁有的家具與道具
  room: 'key',            // 小屋布置與小狐狸狀態
  userPacks: 'id'         // 匯入的冒險關卡包、會話情境包
};

let dbPromise = null;
let mode = 'idb';

function openIdb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { reject(new Error('no indexedDB')); return; }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const [name, keyPath] of Object.entries(STORES)) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('indexedDB blocked'));
  });
}

export async function initDb() {
  if (!dbPromise) {
    dbPromise = openIdb().catch((e) => {
      console.warn('IndexedDB 無法使用，改用 localStorage：', e);
      mode = 'local';
      return null;
    });
  }
  await dbPromise;
  return mode;
}

export function storageMode() { return mode; }

// ---- localStorage 後備 ----
function lsKey(store) { return `${DB_NAME}:${store}`; }
function lsRead(store) {
  try { return JSON.parse(localStorage.getItem(lsKey(store)) || '{}'); } catch { return {}; }
}
function lsWrite(store, obj) { localStorage.setItem(lsKey(store), JSON.stringify(obj)); }

function req2p(req) {
  return new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
}

async function tx(store, rw = 'readonly') {
  const db = await dbPromise;
  return db.transaction(store, rw).objectStore(store);
}

export async function get(store, key) {
  await initDb();
  if (mode === 'local') return lsRead(store)[key] ?? undefined;
  return req2p((await tx(store)).get(key));
}

export async function all(store) {
  await initDb();
  if (mode === 'local') return Object.values(lsRead(store));
  return req2p((await tx(store)).getAll());
}

export async function put(store, obj, { keepTime = false } = {}) {
  await initDb();
  const rec = keepTime ? obj : { ...obj, updatedAt: new Date().toISOString() };
  if (mode === 'local') {
    const data = lsRead(store);
    data[rec[STORES[store]]] = rec;
    lsWrite(store, data);
    return rec;
  }
  await req2p((await tx(store, 'readwrite')).put(rec));
  return rec;
}

export async function bulkPut(store, list, { keepTime = true } = {}) {
  await initDb();
  if (mode === 'local') {
    const data = lsRead(store);
    for (const r of list) data[r[STORES[store]]] = keepTime ? r : { ...r, updatedAt: new Date().toISOString() };
    lsWrite(store, data);
    return;
  }
  const db = await dbPromise;
  await new Promise((resolve, reject) => {
    const t = db.transaction(store, 'readwrite');
    const os = t.objectStore(store);
    for (const r of list) os.put(keepTime ? r : { ...r, updatedAt: new Date().toISOString() });
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
}

export async function del(store, key) {
  await initDb();
  if (mode === 'local') { const d = lsRead(store); delete d[key]; lsWrite(store, d); return; }
  await req2p((await tx(store, 'readwrite')).delete(key));
}

export async function clearStore(store) {
  await initDb();
  if (mode === 'local') { localStorage.removeItem(lsKey(store)); return; }
  await req2p((await tx(store, 'readwrite')).clear());
}

export async function count(store) {
  await initDb();
  if (mode === 'local') return Object.keys(lsRead(store)).length;
  return req2p((await tx(store)).count());
}

// 小工具：讀寫 kv 資料表
export async function kvGet(key, fallback) {
  const r = await get('kv', key);
  return r === undefined ? fallback : r.value;
}
export async function kvSet(key, value) { return put('kv', { key, value }); }

// 請瀏覽器盡量不要自動清除本網站的資料
export async function requestPersist() {
  try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch { /* 忽略 */ }
  return false;
}
