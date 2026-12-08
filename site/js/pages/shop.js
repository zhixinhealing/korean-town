// 商店：用學習金幣兌換家具與學習夥伴配件（虛擬獎勵，不需真實付費）。
import { h, pageHeader, toast, confirmDialog, svg, ICON } from '../core/ui.js';
import * as art from '../core/art.js';
import * as H from '../core/home.js';
import * as store from '../core/store.js';

export async function render({ app }) {
  await store.setLast('#/shop', '商店');
  const cat = await H.catalog();
  await H.ensureStarter();
  let own = await H.owned();
  let w = await store.wallet();
  let slot = '';
  const coinsEl = h('span', { class: 'px' });
  const grid = h('div', { class: 'shop-grid' });
  const tabs = h('div', { class: 'tabs', style: 'overflow-x:auto' });

  const drawTabs = () => tabs.replaceChildren(...[['', '全部'], ['furniture', '家具'], ['deco', '裝飾'], ['room', '牆面地板'], ['foxAcc', '夥伴配件']].map(([k, l]) => {
    const b = h('button', { type: 'button', class: slot === k ? 'on' : '', style: 'white-space:nowrap' }, l);
    b.addEventListener('click', () => { slot = k; drawTabs(); draw(); });
    return b;
  }));
  const group = (s) => (['bed', 'desk', 'chair', 'bookshelf'].includes(s) ? 'furniture' : ['wall', 'floor'].includes(s) ? 'room' : s === 'foxAcc' ? 'foxAcc' : 'deco');

  const draw = () => {
    coinsEl.textContent = String(w.coins);
    const items = cat.items.filter((x) => !x.starter && (!slot || group(x.slot) === slot));
    grid.replaceChildren(...items.map((it) => {
      const has = own.has(it.id);
      const url = art.furnitureUrl(it.id);
      const buy = h('button', { class: 'btn btn-sm ' + (has ? 'btn-ghost' : 'btn-primary'), type: 'button', disabled: has || w.coins < it.price }, has ? '已擁有' : w.coins < it.price ? `還差 ${it.price - w.coins}` : '兌換');
      buy.addEventListener('click', async () => {
        if (!(await confirmDialog({ title: `兌換「${it.name}」？`, message: `使用 ${it.price} 金幣。這是虛擬獎勵，不需要真實付費。`, confirmText: '兌換' }))) return;
        const r = await store.spend(it.id, it.price, it.name);
        if (!r.ok) { toast(r.reason); return; }
        await H.addItem(it.id);
        own = await H.owned(); w = await store.wallet();
        toast(`已兌換「${it.name}」，到我的小屋擺放吧！`); draw();
      });
      return h('div', { class: 'shop-item' + (has ? ' owned' : '') },
        url ? h('img', { class: 'shop-img', src: url, alt: '' }) : h('span', { class: 'shop-swatch', style: `background:${it.color}`, 'aria-hidden': 'true' }),
        h('strong', null, it.name), h('span', { class: 'muted small' }, it.desc),
        h('span', { class: 'row gap small' }, svg(ICON.coin), h('span', { class: 'px' }, String(it.price))), buy);
    }));
  };

  app.append(pageHeader('商店', '상점'), art.sceneEl('shop'),
    h('div', { class: 'card row gap' }, h('span', null, '持有金幣'), svg(ICON.coin), coinsEl, h('span', { class: 'grow' }), h('a', { class: 'btn btn-soft btn-sm', href: '#/home' }, '我的小屋')),
    h('p', { class: 'note' }, '學習獲得的金幣可以兌換家具與學習夥伴配件（小狐狸、小企鵝共用）。所有道具都是虛擬獎勵，不需要真實付費。沒有正式美術圖時，以色塊和名稱暫時顯示。'),
    tabs, grid);
  drawTabs(); draw();
}
