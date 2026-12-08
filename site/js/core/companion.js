// 學習夥伴（雙角色系統）：小狐狸 fox、小企鵝 penguin。
// 選哪一位只存在「設定」settings.companion，只影響外觀；
// 學習進度、經驗值、金幣、小屋與其他紀錄都和角色無關，切換不會改變任何紀錄。
// 角色圖片由美術主題提供（theme.json 的 companions），見 ART_SPEC.md。

export const COMPANIONS = {
  fox: { id: 'fox', zh: '小狐狸', ko: '여우', defaultName: '여우', builtin: true },
  penguin: { id: 'penguin', zh: '小企鵝', ko: '펭귄', defaultName: '펭귄', builtin: false }
};
export const COMPANION_IDS = Object.keys(COMPANIONS);

// 六種表情、四種動作（檔名：<角色>-<表情或動作>.png，例如 penguin-happy.png、fox-reading.png）
export const EXPRESSIONS = ['neutral', 'happy', 'wink', 'surprised', 'cheer', 'sleepy'];
export const ACTIONS = ['reading', 'listening', 'celebrating', 'sleeping'];
export const EXPRESSION_LABEL = { neutral: '平常', happy: '開心', wink: '眨眼', surprised: '驚訝', cheer: '加油', sleepy: '想睡' };
export const ACTION_LABEL = { reading: '讀書', listening: '聽歌', celebrating: '慶祝', sleeping: '睡覺' };

// 舊程式與問候資料用 normal 表示平常表情
export function normExpression(e) { return e === 'normal' || !EXPRESSIONS.includes(e) ? 'neutral' : e; }

let current = 'fox';
export function setCurrent(id) { current = COMPANIONS[id] ? id : 'fox'; }
export function currentId() { return current; }
export function info(id = current) { return COMPANIONS[id] || COMPANIONS.fox; }

// 小屋裡每位夥伴的名字（舊資料只有 foxName）
export function nameOf(room, id = current) {
  const names = (room && room.buddyNames) || {};
  if (names[id]) return names[id];
  if (id === 'fox' && room && room.foxName) return room.foxName;
  return info(id).defaultName;
}
