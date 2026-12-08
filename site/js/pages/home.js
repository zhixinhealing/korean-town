// 我的小屋：家具布置（預設位置＋自由拖曳擺放）、牆面與地板、房間配置、學習夥伴（小狐狸／小企鵝）養成（名字、配件、每日互動、心情）。
// 家具圖片來自美術主題 furniture.<家具 id>；沒有圖片時畫色塊。自由擺放的位置存在 room.free[配置][位置]（百分比）。
import { h, pageHeader, toast, clear } from '../core/ui.js';
import * as art from '../core/art.js';
import * as CP from '../core/companion.js';
import * as H from '../core/home.js';
import * as store from '../core/store.js';
import * as db from '../core/db.js';
import { today } from '../core/date.js';

export async function render({ app }) {
  await store.setLast('#/home', '我的小屋');
  const cat = await H.catalog();
  const byId = new Map(cat.items.map((x) => [x.id, x]));
  let st = await H.roomState();
  let own = await H.owned();
  const weekDays = await store.weekDays();
  const totalDays = await store.totalDays();
  const patted = await store.hasReward(`foxCare:${today()}`);

  const room = h('div', { class: 'room', role: 'img', 'aria-label': '我的小屋' });
  const panel = h('div', { class: 'card' });
  let sel = null, editing = false;

  const drawRoom = () => {
    clear(room);
    const wall = byId.get(st.placed.wall) || {}, floor = byId.get(st.placed.floor) || {};
    const bg = art.resolve('interiors', 'home-empty');
    room.style.setProperty('--wall', wall.color || '#F6F3EB');
    room.style.setProperty('--floor', floor.color || '#D8C3A5');
    if (bg) {
      // 空房間背景：牆面、地板商品用半透明疊色表現（預設的奶油白牆與原木地板就是背景本身的顏色）
      const line = (art.themeInfo && art.themeInfo().room && art.themeInfo().room.wallLine) || 66.5;
      room.style.setProperty('--wall-line', line + '%');
      room.append(h('img', { class: 'room-bg', src: bg, alt: '' }));
      if (wall.tint) room.append(h('div', { class: 'room-tint room-tint-wall', style: `background:${wall.tint}` }));
      if (floor.tint) room.append(h('div', { class: 'room-tint room-tint-floor' + (floor.tint === 'plaid' ? ' plaid' : ''), style: floor.tint === 'plaid' ? '' : `background:${floor.tint}` }));
    }
    else room.append(h('div', { class: 'room-wall' }), h('div', { class: 'room-floor' }), h('div', { class: 'room-window', 'aria-hidden': 'true' }));
    const pos = cat.layouts[st.layout].pos;
    const free = (st.free && st.free[st.layout]) || {};
    const BACK = { rug: 1, curtain: 2, wallDecor: 2, crystal: 3 };
    for (const [slot, [x0, y0, w, hh]] of Object.entries(pos)) {
      const id = st.placed[slot];
      const it = id && byId.get(id);
      if (!it && !editing) continue;
      const [x, y] = free[slot] || [x0, y0];
      const z = BACK[slot] || Math.round(10 + y + hh); // 越下面的家具越靠前
      const btn = h('button', { type: 'button', class: 'slot' + (it ? ' filled' : '') + (sel === slot ? ' sel' : '') + (editing && it ? ' movable' : ''), style: `left:${x}%;top:${y}%;width:${w}%;height:${hh}%;z-index:${z}`, 'aria-label': `${cat.slots.find((s) => s.id === slot).name}：${it ? it.name : '空位'}` });
      if (it) {
        const url = art.furnitureUrl(it.id);
        btn.append(url ? h('img', { src: url, alt: '', draggable: 'false' }) : h('span', { class: 'slot-block', style: `background:${it.color}` }, h('span', { class: 'slot-name' }, it.name)));
      } else btn.append(h('span', { class: 'slot-empty' }, '+'));
      let drag = null, moved = false;
      btn.addEventListener('pointerdown', (e) => {
        if (!editing || !it) return;
        const r = room.getBoundingClientRect();
        drag = { sx: e.clientX, sy: e.clientY, x, y, r }; moved = false;
        btn.setPointerCapture(e.pointerId);
      });
      btn.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const dx = ((e.clientX - drag.sx) / drag.r.width) * 100, dy = ((e.clientY - drag.sy) / drag.r.height) * 100;
        if (!moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
        moved = true;
        const nx = Math.max(0, Math.min(100 - w, drag.x + dx)), ny = Math.max(0, Math.min(100 - hh, drag.y + dy));
        btn.style.left = nx + '%'; btn.style.top = ny + '%'; btn.dataset.nx = nx; btn.dataset.ny = ny;
      });
      btn.addEventListener('pointerup', async () => {
        if (!drag) return;
        drag = null;
        if (moved) { await setFree(slot, [+(+btn.dataset.nx).toFixed(1), +(+btn.dataset.ny).toFixed(1)]); sel = slot; drawRoom(); drawPanel(); }
      });
      btn.addEventListener('click', () => { if (moved) { moved = false; return; } editing = true; sel = slot; drawRoom(); drawPanel(); });
      room.append(btn);
    }
    const mood = new Date().getHours() >= 22 || new Date().getHours() < 6 ? 'sleepy' : weekDays >= 3 ? 'cheer' : patted ? 'happy' : 'normal';
    const acc = st.foxAcc && byId.get(st.foxAcc);
    const accUrl = acc && art.furnitureUrl(acc.id);
    room.append(h('div', { class: 'room-fox' }, art.foxEl(mood, 64, mood === 'sleepy' ? 'sleeping' : null), acc ? (accUrl ? h('img', { class: 'fox-acc-img', src: accUrl, alt: acc.name, title: acc.name }) : h('span', { class: 'fox-acc' }, acc.name)) : null));
  };

  const setFree = async (slot, xy) => {
    st.free = st.free || {};
    st.free[st.layout] = st.free[st.layout] || {};
    if (xy) st.free[st.layout][slot] = xy; else delete st.free[st.layout][slot];
    await H.saveRoom(st);
  };
  // 微調位置（不方便拖曳時使用，也方便鍵盤操作）
  const nudge = async (dx, dy) => {
    const [x0, y0, w, hh] = cat.layouts[st.layout].pos[sel];
    const cur = (st.free && st.free[st.layout] && st.free[st.layout][sel]) || [x0, y0];
    await setFree(sel, [Math.max(0, Math.min(100 - w, cur[0] + dx)), Math.max(0, Math.min(100 - hh, cur[1] + dy))]);
    drawRoom();
  };

  const drawPanel = () => {
    clear(panel);
    if (!sel) {
      panel.append(h('h2', null, '布置小屋'), h('p', { class: 'small' }, editing ? '點家具可以更換；按住家具拖曳，可以自由擺放位置（虛線框是空位）。' : '按「開始布置」後，點房間裡的家具就能更換或拖曳擺放。'),
        h('button', { class: 'btn btn-sm ' + (editing ? 'btn-soft' : 'btn-primary'), type: 'button', style: 'margin-bottom:10px', onclick: () => { editing = !editing; drawRoom(); drawPanel(); } }, editing ? '結束布置' : '開始布置'),
        h('div', { class: 'row gap' }, h('span', { class: 'small' }, '房間配置'),
          ...Object.entries(cat.layouts).map(([k, l]) => h('button', { class: 'btn btn-sm ' + (st.layout === k ? 'btn-primary' : 'btn-ghost'), type: 'button', onclick: async () => { st.layout = k; await H.saveRoom(st); drawRoom(); drawPanel(); } }, l.name))),
        h('div', { class: 'row gap', style: 'margin-top:10px' },
          ...['wall', 'floor'].map((slot) => h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: () => { sel = slot; drawPanel(); } }, slot === 'wall' ? '更換牆面' : '更換地板')),
          h('a', { class: 'btn btn-ghost btn-sm', href: '#/shop' }, '去商店')));
      return;
    }
    const slotName = cat.slots.find((s) => s.id === sel).name;
    const choices = cat.items.filter((x) => x.slot === sel && own.has(x.id));
    panel.append(h('h2', null, `更換：${slotName}`),
      choices.length ? h('div', { class: 'item-grid' }, ...choices.map((it) => h('button', { class: 'item-card' + (st.placed[sel] === it.id ? ' on' : ''), type: 'button', onclick: async () => { st.placed[sel] = it.id; await H.saveRoom(st); drawRoom(); drawPanel(); } },
        h('span', { class: 'item-swatch', style: `background:${it.color}` }), h('span', null, it.name)))) : h('p', { class: 'muted' }, `還沒有${slotName}，可以到商店用學習金幣兌換。`),
      !['wall', 'floor'].includes(sel) && st.placed[sel] ? h('div', { class: 'row gap', style: 'margin-top:10px', role: 'group', 'aria-label': '移動位置' },
        h('span', { class: 'small' }, '移動'),
        ...[['←', -2, 0, '往左'], ['→', 2, 0, '往右'], ['↑', 0, -2, '往上'], ['↓', 0, 2, '往下']].map(([t, dx, dy, lb]) => h('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'aria-label': lb, onclick: () => nudge(dx, dy) }, t)),
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: async () => { await setFree(sel, null); drawRoom(); } }, '回到預設位置')) : null,
      h('div', { class: 'row gap', style: 'margin-top:10px' },
        !['wall', 'floor'].includes(sel) && st.placed[sel] ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: async () => { delete st.placed[sel]; await H.saveRoom(st); drawRoom(); drawPanel(); } }, '移除') : null,
        h('a', { class: 'btn btn-ghost btn-sm', href: '#/shop' }, '去商店'),
        h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: () => { sel = null; drawRoom(); drawPanel(); } }, '完成')));
  };

  // 學習夥伴（小狐狸或小企鵝）：名字各自保存；配件、每日互動與紀錄兩位共用
  const B = CP.info();
  const nameInp = h('input', { class: 'input', type: 'text', maxlength: '12', lang: 'ko', 'aria-label': `${B.zh}的名字` });
  nameInp.value = CP.nameOf(st);
  nameInp.addEventListener('change', async () => {
    const v = nameInp.value.trim() || B.defaultName;
    st.buddyNames = { ...(st.buddyNames || {}), [B.id]: v };
    if (B.id === 'fox') st.foxName = v; // 相容舊版資料
    await H.saveRoom(st); toast(`${B.zh}現在叫「${v}」`);
  });
  const accs = cat.items.filter((x) => x.slot === 'foxAcc' && own.has(x.id));
  const accSel = h('select', { class: 'select', 'aria-label': `${B.zh}配件` }, h('option', { value: '' }, '不戴配件'), ...accs.map((a) => h('option', { value: a.id, selected: st.foxAcc === a.id }, a.name)));
  accSel.addEventListener('change', async () => { st.foxAcc = accSel.value || null; await H.saveRoom(st); drawRoom(); });
  const pat = h('button', { class: 'btn btn-soft', type: 'button', disabled: patted }, patted ? `今天已經陪${B.zh}玩過了` : `摸摸${B.zh}`);
  pat.addEventListener('click', async () => { const g = await store.grant('foxCare', today()); pat.disabled = true; pat.textContent = `${B.zh}很開心！`; toast(g ? `${B.zh}好開心（+${g.xp} XP）` : `今天已經陪${B.zh}玩過了`); drawRoom(); });

  app.append(pageHeader('我的小屋', '나의 집'), art.sceneEl('home'), room, panel,
    h('div', { class: 'card' }, h('h2', null, `學習夥伴：${B.zh}`),
      h('p', { class: 'small' }, `已經一起學習 ${totalDays} 天，本週 ${weekDays} 天。${weekDays >= 3 ? `${B.zh}充滿幹勁！` : `一起學習，${B.zh}會越來越有精神。`}`),
      h('p', { class: 'muted small' }, `不會因為沒有打卡而扣分或讓${B.zh}難過。想換學習夥伴，請到「我的 › 學習設定」，切換不會影響任何紀錄。`),
      h('label', { class: 'field' }, h('span', null, '名字'), nameInp),
      h('label', { class: 'field' }, h('span', null, '配件'), accSel), pat));
  drawRoom(); drawPanel();
}
