// AI 教材產生：提示詞產生器（免費使用自己的 GPT／Claude／Gemini 訂閱）與未來 API 串接的預留介面。
// 網站本身不呼叫任何付費 API；API 金鑰不可寫進 GitHub 專案。
import { fetchJSON } from './content.js';
import * as store from './store.js';
import * as db from './db.js';

export const PROVIDERS = [
  { id: 'manual', name: '手動：複製提示詞到自己的 AI 訂閱', enabled: true, note: '零額外費用。產生提示詞 → 貼到 GPT、Claude 或 Gemini → 把產生的 JSON 匯回網站。' },
  { id: 'api', name: '自動：AI API（每日教材自動化）', enabled: false, note: '尚未啟用。需要另外的後端服務與 API 金鑰（可能產生費用），GitHub Pages 靜態網站無法安全保存金鑰。啟用前必須經過使用者同意。' }
];

// 未來的自動化流程（目前為手動步驟，見 SOP.md）
export const PIPELINE = ['讀取個人學習設定', '讀取已學單字及文法紀錄', '選擇符合程度的文章', '確認來源及內容', '產生每日教材', '產生測驗題目', '產生 PDF 講義', '更新每日教材資料庫', '將新單字及文法加入對應資料庫', '安排後續複習'];

export async function generate() { throw new Error('AI API 尚未啟用：請使用提示詞產生器，或等待後端服務設定完成。'); }

const THEME_HINT = 'daily 日常生活／culture 韓國文化／growth 心理與自我成長／travel 旅遊與美食／news 韓國時事／lifestyle 興趣與生活風格／weekly 每週總複習';

async function learnerContext() {
  const p = await store.getProfile();
  const level = p.levels ? store.LEVELS[p.levels.overall] : '初中級';
  const vocab = (await db.all('vocab')).sort((a, b) => (b.addedDate || '').localeCompare(a.addedDate || '')).slice(0, 30).map((v) => v.lemma);
  const grammar = (await db.all('grammar')).slice(0, 15).map((g) => g.form);
  return { level, vocab, grammar };
}

export const TYPES = {
  lesson: { name: '每日教材', template: 'templates/lesson.template.json' },
  song: { name: '歌曲時間軸教材', template: 'templates/media.template.json' },
  video: { name: '影片時間軸教材', template: 'templates/media.template.json' },
  adventure: { name: '冒險關卡', template: 'templates/adventure.template.json' },
  talk: { name: '情境會話', template: 'templates/talk.template.json' }
};

export async function buildPrompt(type, opt) {
  const ctx = await learnerContext();
  const tpl = JSON.stringify(await fetchJSON(TYPES[type].template), null, 1);
  const common = `學習者：臺灣人，使用臺灣繁體中文，目前韓文程度約為「${opt.level || ctx.level}」。
${ctx.vocab.length ? `已學過的單字（請優先複習、自然地使用其中幾個）：${ctx.vocab.join('、')}` : ''}
${ctx.grammar.length ? `已學過的文法：${ctx.grammar.join('、')}` : ''}
規則：韓文必須自然正確；中文用臺灣繁體中文；不確定的資訊不要編造；只輸出 JSON，不要加說明文字或程式碼框。`;
  if (type === 'lesson') return `請依照下面的 JSON 格式，產生一篇韓文每日教材。
- 日期：${opt.date}（id 也使用這個日期）
- 主題：${opt.theme}（可選：${THEME_HINT}）
- 文章方向：${opt.topic || '自由選擇適合主題的日常內容'}
${common}
內容要求：韓文短文 3 段；中文翻譯段落數相同；3 個重點；5 個單字（原形、詞性、實際發音、音變、中文、搭配、活用、例句）；1 個文法（接續、收尾音變化、使用情境、常見錯誤、相似文法、例句、1 題選擇題與 1 題填空題）；書面語與口語比較 2 組；延伸會話 4 句；3 題閱讀理解選擇題；2 題造句。
自編短文：source.type 用 "original"。改寫自真實新聞或文章：source.type 用 "cited"，並提供真實可查核的 name、url、date。
answer 是正確選項在 options 中的位置（從 0 開始）。例句的 label 填 "教學示例"。
JSON 格式：
${tpl}`;
  if (type === 'song' || type === 'video') return `請依照下面的 JSON 格式，把我提供的${type === 'song' ? '歌詞短句' : '台詞'}整理成${type === 'song' ? '聽歌學韓文' : '影音學習'}的時間軸教材。
- ${type === 'song' ? '歌名／歌手' : '影片標題／頻道'}：${opt.topic || '（請填寫）'}
- YouTube 網址：${opt.url || '（請填寫）'}
- type 請填 "${type}"
${common}
著作權規則：只使用我下面提供的短句，不要自行補上或搜尋完整${type === 'song' ? '歌詞' : '台詞'}。
時間：如果我有提供時間就照用；沒有提供時 start、end 先填 "0:00" 與 "0:05" 這類估計值，我會在網站的時間軸編輯器調整。
每個片段：中文意思、1–3 個重點單字（原形、中文、詞性、發音、例句）、0–1 個文法、1 題選擇題。${type === 'song' ? '副歌片段的 chorus 設為 true。' : '每個片段的 speech 請提供口語用法說明（note）、敬語說法（polite）、半語說法（casual）。'}
我提供的短句（一行一句，可附時間）：
${opt.lines || '（請貼上你自己輸入的短句）'}
JSON 格式：
${tpl}`;
  if (type === 'adventure') return `請依照下面的 JSON 格式，產生一個韓文闖關遊戲章節。
- 章節主題：${opt.topic || '韓國生活情境'}
- 關卡數：${opt.count || 5}（最後一關是 boss: true 的綜合魔王關）
${common}
每一關：一個生活情境；stages 包含 match（5 組韓文與中文配對）、spell 或 memory、quiz（5–6 題）。
quiz 題型請混合：情境選擇、聽力（tts 填要朗讀的韓文）、助詞選擇、文法填空（input，answers 列出所有合理答案）、敬語與半語轉換、找出錯誤句子、句子重組（order）。
level 代表難度：1 初級、2 中級、3 高級，每關都要有三種難度。answer 是正確選項的位置（從 0 開始），每題附 explain 解析。
id 請用不重複的英數字，例如 c3、c3-01。
JSON 格式：
${tpl}`;
  return `請依照下面的 JSON 格式，產生韓文情境會話練習。
- 情境：${opt.topic || '日常生活情境'}
- 數量：${opt.count || 3} 個情境
${common}
每個情境：npc 台詞與學習者回應交錯，共 5–7 行；npc 台詞的 ko 請同時提供 polite（해요體）、casual（半語）、formal（합니다體）三種說法（不自然的語體可以省略）。
choice：一個正確選項（correct: true、附中文意思）與兩個常見錯誤（why 說明錯誤原因）。
free：自由回答題，提供 models 參考答案，以及 keywordsAny 或 keywordsAll 關鍵字，讓網站判斷是否合理。
JSON 格式：
${tpl}`;
}
