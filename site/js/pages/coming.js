// 尚未開放的建築：施工中頁面
import { h, pageHeader } from '../core/ui.js';
import { fetchJSON } from '../core/content.js';
import * as art from '../core/art.js';

const PLANS = {
  records: ['自訂歌曲收藏庫（新增、搜尋、收藏、編輯）', 'YouTube MV 嵌入播放', '依時間軸自動切換單字卡與文法卡', '小狐狸學習進度條、重播與循環片段', '歌曲時間軸編輯器與 JSON 教材匯入', '聽音選字、歌詞填空、單字配對等歌曲測驗', '歌曲學習成果卡（PNG／PDF）'],
  adventure: ['冒險地圖：第一章「韓國旅行」十個關卡', '單字配對、句子重組、文法填空等遊戲', '過關星數、正確率、歷史最佳成績', '可選初級／中級／高級，可無限重玩', '答錯自動加入錯題本', '題庫優先使用學過的單字與文法'],
  cinema: ['韓劇、綜藝、Vlog、新聞片段學習', '與唱片行共用時間軸編輯器', '敬語與半語比較、聽力測驗'],
  cafe: ['自我介紹、點餐、問路等 12 種情境', '角色對話、選擇題、句子重組、自由回答', '敬語／半語／正式表達切換'],
  shop: ['用學習金幣兌換家具、盆栽、燈具、唱片機等', '所有道具皆為虛擬獎勵，不需付費'],
  home: ['韓系像素小屋布置', '更換家具、牆面與地板', '小狐狸配件'],
  rooftop: ['韓文日記（保留原始版本與修正版本）', '今日心情、想使用的單字與文法', '未來加入 AI 文法修正']
};

export async function render({ app, params }) {
  const town = await fetchJSON('town.json');
  const b = town.buildings.find((x) => x.id === params.id);
  if (!b) { location.replace('#/'); return; }
  const a = art.building(b.id);
  app.append(pageHeader(`${b.zh}`, b.ko),
    art.interiorBanner(b.id),
    h('div', { class: 'card', style: 'text-align:center' },
      h('div', { class: 'row', style: 'justify-content:center;gap:16px;align-items:flex-end' },
        a ? h('img', { class: 'coming-bd', src: a.srcUrl, alt: '', width: 128, height: Math.round(128 * a.h / a.w) }) : null,
        art.foxEl('wink', 56)),
      h('h2', { style: 'margin-top:12px' }, '施工中・即將開放'),
      h('p', null, `${b.desc}，預計在 ${b.version || '之後的版本'} 開放。`)),
    h('div', { class: 'card' }, h('h2', null, '預計功能'), h('ul', null, ...(PLANS[b.id] || []).map((p) => h('li', null, p)))),
    h('a', { class: 'btn btn-primary btn-block', href: '#/', style: 'margin-top:14px' }, '回到小鎮'));
}
