// 我的小屋與商店的共用資料：目錄、擁有物品、布置狀態、小狐狸。
import * as db from './db.js';
import { fetchJSON } from './content.js';
import { nowIso } from './date.js';

export const catalog = () => fetchJSON('shop/catalog.json');

// 第一次使用時發放初始家具
export async function ensureStarter() {
  const cat = await catalog();
  for (const it of cat.items.filter((x) => x.starter)) {
    if (!(await db.get('inventory', it.id))) await db.put('inventory', { itemId: it.id, source: 'starter', at: nowIso() });
  }
  let st = await db.get('room', 'state');
  if (!st) {
    st = { key: 'state', layout: 'cozy', placed: { bed: 'bed-01', desk: 'desk-01', chair: 'chair-01', bookshelf: 'bookshelf-01', wall: 'wall-01', floor: 'floor-01' }, foxName: '여우', foxAcc: null };
    await db.put('room', st);
  }
  return st;
}

export async function owned() { return new Set((await db.all('inventory')).map((x) => x.itemId)); }
export async function roomState() { return ensureStarter(); }
export async function saveRoom(st) { return db.put('room', st); }
export async function addItem(id) { return db.put('inventory', { itemId: id, source: 'shop', at: nowIso() }); }
