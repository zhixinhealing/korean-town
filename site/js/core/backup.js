// 備份、還原、匯入匯出、資料格式版本管理、還原點。
import * as db from './db.js';
import { APP_ID, APP_VERSION, SCHEMA_VERSION } from '../version.js';
import { getDeviceId } from './store.js';
import { nowIso, today } from './date.js';

const DATA_STORES = Object.keys(db.STORES).filter((s) => s !== 'snapshots');
const MAX_SNAPSHOTS = 8;

// 資料格式升級：MIGRATIONS[n] 把第 n 版資料轉成第 n+1 版。目前只有第 1 版。
const MIGRATIONS = {
  // v1 → v2：新增唱片行、冒險、會話、日記、小屋等資料表，舊資料不需轉換
  1: (data) => ({ ...data, media: [], mediaProgress: [], gameProgress: [], talkProgress: [], diary: [], inventory: [], room: [], userPacks: [] })
};

export async function exportAll() {
  const data = {};
  for (const s of DATA_STORES) data[s] = await db.all(s);
  return {
    app: APP_ID, kind: 'backup', schemaVersion: SCHEMA_VERSION, appVersion: APP_VERSION,
    exportedAt: nowIso(), deviceId: await getDeviceId(), data
  };
}

export function migrate(backup) {
  let v = backup.schemaVersion || 1;
  if (v > SCHEMA_VERSION) throw new Error(`這份備份來自較新的網站版本（資料格式 ${v}），請先更新網站再匯入。`);
  let data = backup.data;
  while (v < SCHEMA_VERSION) {
    const fn = MIGRATIONS[v];
    if (!fn) throw new Error(`缺少資料格式 ${v} → ${v + 1} 的轉換程式`);
    data = fn(data);
    v++;
  }
  return { ...backup, schemaVersion: v, data };
}

export function checkBackup(obj) {
  if (!obj || obj.app !== APP_ID || obj.kind !== 'backup' || typeof obj.data !== 'object') {
    throw new Error('這不是「차곡차곡 한국어」的完整備份檔。');
  }
  return migrate(obj);
}

// mode：'replace' 以備份完全取代目前資料；'merge' 合併，同一筆資料保留較新的版本
export async function importAll(obj, mode = 'merge') {
  const b = checkBackup(obj);
  await createSnapshot('匯入備份前自動建立');
  const keepDevice = await db.get('kv', 'deviceId');
  for (const s of DATA_STORES) {
    const incoming = Array.isArray(b.data[s]) ? b.data[s] : [];
    if (mode === 'replace') {
      await db.clearStore(s);
      await db.bulkPut(s, incoming.filter((r) => !(s === 'kv' && r.key === 'deviceId')));
    } else {
      const key = db.STORES[s];
      const current = new Map((await db.all(s)).map((r) => [r[key], r]));
      const toPut = [];
      for (const r of incoming) {
        if (s === 'kv' && r.key === 'deviceId') continue;
        const c = current.get(r[key]);
        if (!c || String(r.updatedAt || '') > String(c.updatedAt || '')) toPut.push(r);
      }
      await db.bulkPut(s, toPut);
    }
  }
  if (keepDevice) await db.put('kv', keepDevice, { keepTime: true });
}

export async function markBackedUp() { await db.kvSet('lastBackupAt', today()); }
export async function lastBackupAt() { return db.kvGet('lastBackupAt', null); }

// ---- 還原點（存在本機，最多保留 8 個） ----
export async function createSnapshot(label) {
  const payload = await exportAll();
  const id = 'snap-' + Date.now();
  await db.put('snapshots', { id, label, createdAt: nowIso(), appVersion: APP_VERSION, payload });
  const list = (await db.all('snapshots')).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const old of list.slice(MAX_SNAPSHOTS)) await db.del('snapshots', old.id);
  return id;
}

export async function listSnapshots() {
  return (await db.all('snapshots')).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ id, label, createdAt, appVersion, payload }) => ({ id, label, createdAt, appVersion, size: JSON.stringify(payload).length }));
}

export async function restoreSnapshot(id) {
  const s = await db.get('snapshots', id);
  if (!s) throw new Error('找不到這個還原點');
  await importAll(s.payload, 'replace');
}

export async function deleteSnapshot(id) { await db.del('snapshots', id); }

export async function clearAllData() {
  await createSnapshot('清除資料前自動建立');
  const keepDevice = await db.get('kv', 'deviceId');
  for (const s of DATA_STORES) await db.clearStore(s);
  if (keepDevice) await db.put('kv', keepDevice, { keepTime: true });
}

// ---- 匯出單字庫 CSV、文法庫、教材 ----
function csvCell(v) {
  const s = Array.isArray(v) ? v.join(' / ') : String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function vocabCsv() {
  const { FAMILIARITY } = await import('./store.js');
  const srsMap = new Map((await db.all('srs')).map((r) => [r.id, r]));
  const head = ['韓文原形', '中文意思', '詞性', '發音', '音變', '常用搭配', '活用', '例句', '來源', '主題', '熟悉程度', '新增日期', '複習次數', '正確率', '下次複習', '個人筆記'];
  const rows = (await db.all('vocab')).map((v) => {
    const r = srsMap.get('vocab:' + v.id) || {};
    const total = (r.correct || 0) + (r.wrong || 0);
    return [v.lemma, v.senses.map((s) => s.meaning), v.senses.map((s) => s.pos), v.pronunciation, v.soundChange, v.collocations, v.conjugations,
      v.examples.map((e) => `${e.ko}（${e.zh || ''}）`), (v.sources || []).map((s) => s.title), v.themes || [],
      FAMILIARITY[v.familiarity ?? 0], v.addedDate, r.reps || 0, total ? Math.round((r.correct / total) * 100) + '%' : '', r.due || '', v.notes]
      .map(csvCell).join(',');
  });
  return '﻿' + [head.join(','), ...rows].join('\n');
}

export async function grammarJson() {
  return { app: APP_ID, kind: 'grammar-export', exportedAt: nowIso(), items: await db.all('grammar') };
}

export async function userLessonsJson() {
  return { app: APP_ID, kind: 'lessons-export', exportedAt: nowIso(), items: await db.all('userLessons') };
}
