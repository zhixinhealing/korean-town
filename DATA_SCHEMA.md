# DATA_SCHEMA：教材與學習資料結構

網站的資料分成兩種：

| 種類 | 放在哪裡 | 說明 |
| --- | --- | --- |
| 教材與設定 | GitHub 的 `site/content/`（JSON 檔） | 所有裝置共用，修改後要重新發布網站 |
| 個人學習紀錄 | 瀏覽器的 IndexedDB | 只在這台裝置；用完整備份搬移 |

目前資料格式版本：`SCHEMA_VERSION = 2`（`site/js/version.js`）。第 1 版的備份匯入時會自動轉換。

---

## 一、教材（content）

### content/index.json

```json
{
  "kind": "content-index",
  "schemaVersion": 1,
  "placement": "placement/placement-v1.json",
  "lessons": [
    { "id": "2026-12-09", "date": "2026-12-09", "theme": "growth", "level": "初中級",
      "titleKo": "…", "titleZh": "…", "file": "lessons/2026-12/2026-12-09.json" }
  ]
}
```

### 每日教材 lesson（`content/lessons/年-月/日期.json`）

| 欄位 | 必填 | 說明 |
| --- | --- | --- |
| `kind` | ✓ | 固定為 `"lesson"` |
| `schemaVersion` | | 目前為 1 |
| `id` | ✓ | 唯一識別碼，建議用日期，例如 `2026-12-10` |
| `date` | ✓ | `YYYY-MM-DD` |
| `theme` | ✓ | `daily` 日常生活、`culture` 韓國文化、`growth` 心理與自我成長、`travel` 旅遊與美食、`news` 韓國時事、`lifestyle` 興趣與生活風格、`weekly` 每週總複習 |
| `level` | | 基礎恢復／初級／初中級／中級／中高級／高級 |
| `title.ko`、`title.zh` | ✓ | 韓文與中文標題 |
| `source.type` | ✓ | `original`（自編教學示例）或 `cited`（引用真實文章） |
| `source.name`、`source.url`、`source.date` | cited 時必填 name、url | 媒體名稱、原始網址、文章日期 |
| `source.note` | | 自編時的說明文字 |
| `body.ko`、`body.zh` | ✓ | 段落陣列，數量必須相同 |
| `keyPoints` | | 文章重點（建議 3 個） |
| `vocab[]` | ✓ | `lemma` 原形、`pos` 詞性、`meaning` 中文（以上必填）、`pronunciation` 實際發音、`soundChange` 音變、`collocations[]` 常用搭配、`conjugations[]` 活用、`examples[]`（`ko`、`zh`、`label`） |
| `grammar` | ✓ | `form`、`meaning`（必填）、`attach` 接續、`batchim` 收尾音變化、`usage` 使用情境、`mistakes[]` 常見錯誤、`similar[]`（`form`、`diff`）、`examples[]`、`practice[]` 練習題 |
| `styleCompare[]` | | `written` 書面語、`spoken` 口語、`note` 說明 |
| `dialogue[]` | | `speaker`、`ko`、`zh`；`speaker` 為「나」時顯示在學習者那一側 |
| `quiz[]` | | 閱讀理解題（題目格式見下方） |
| `writing[]` | | 造句練習：`prompt`、`models[]` 參考答案 |

範本：`site/content/templates/lesson.template.json`

### 題目格式（共用題庫引擎）

程度測試、每日教材、錯題本、每週測驗都用同一種格式，未來的闖關遊戲也會沿用。

```json
{ "id": "q1", "type": "choice", "prompt": "題目", "options": ["A", "B", "C"], "answer": 0, "explain": "解析" }
{ "id": "q2", "type": "input",  "prompt": "題目", "answers": ["可接受答案一", "可接受答案二"] }
{ "id": "q3", "type": "order",  "prompt": "題目", "tokens": ["저는", "커피를", "마셔요"], "answers": ["저는 커피를 마셔요"] }
```

選填欄位：`passage` 閱讀段落、`tts` 要朗讀的韓文（聽力題）、`hint` 提示、`promptLang`／`optionLang`（填 `"ko"` 表示韓文）。

- 選擇題的選項顯示順序會隨機打亂，`answer` 一律寫正確選項在原陣列的位置（從 0 開始）。
- 填空與重組題比對時會忽略空白與標點，並接受 `answers` 裡的任何一個答案。

### 程度測試（`content/placement/placement-v1.json`）

每題多了 `category`（十類之一）、`skill`（`vocab`、`pron`、`grammar`、`reading`、`conversation`、`listening`）與 `difficulty`（1–5）。

計分方式：從難度 1 開始，每一層答對率達 60% 就算通過，連續通過的層數決定程度（0 層＝基礎恢復，5 層＝高級）。略過的聽力題不列入計算。各能力用同樣方式分別計算。

### 其他設定

- `town.json`：小鎮建築的功能設定（`id`、`ko`、`zh`、`desc`、`route`、`status: open|soon`、`version`、`featured` 名牌顏色、`icon`）。建築的圖片、位置與點擊範圍屬於美術主題，見 ART_SPEC.md 第八節
- `greetings.json`：小狐狸問候（`when`、`mood`、`ko`、`zh`）
- `scenes.json`：各建築室內頁的場景對話：`scenes.<建築id>` = `speaker`（`ko`、`zh`）、`character`（角色圖 id，`fox` 表示小狐狸）、`lines[]`（`ko`、`zh`）
- `changelog.json`：網站內的更新紀錄與未來開發清單

---

### 歌曲與影片（唱片行、電影院）

使用者自行新增或匯入，存在 IndexedDB 的 `media` 資料表；範本 `content/templates/media.template.json`。

| 欄位 | 說明 |
| --- | --- |
| `kind` | 固定為 `"media"` |
| `type` | `song`（唱片行）或 `video`（電影院） |
| `title.ko`（必填）、`title.alt`、`artist` | 名稱、中英文名稱、歌手或頻道 |
| `youtube` | YouTube 網址（只用官方嵌入播放） |
| `cover` | 使用者上傳的封面（縮小後的圖片資料），用於成果卡 |
| `category`、`difficulty`、`notes`、`favorite` | 分類、難度、備註、收藏 |
| `segments[]` | `id`、`start`、`end`（秒數或「分:秒」）、`ko`、`zh`、`chorus` 副歌、`words[]`（`lemma`、`meaning`、`pos`、`pronunciation`、`example`）、`grammar[]`（`form`、`meaning`、`note`）、`speech`（影片：`note`、`polite`、`casual`）、`quiz[]` |

### 冒險章節（`content/adventure/`）

`index.json` 列出章節；每個章節：`kind: "adventure-chapter"`、`id`、`title`、`ko`、`levels[]`，選填 `map.nodes`（闖關地圖上每關的 `[左%, 上%]`；美術主題的 `adventureMaps` 有設定時以主題為準，兩邊都沒有時自動排成蜿蜒小路）。關卡：`id`、`title`、`ko`、`intro`、`boss`、`stages[]`：

- `{ "game": "match" | "memory", "pairs": [{ "ko", "zh" }] }`
- `{ "game": "spell", "items": [{ "word", "zh" }] }`
- `{ "game": "quiz", "questions": [題目] }`，題目多一個 `level`（1 初級、2 中級、3 高級）

範本：`content/templates/adventure.template.json`。匯入的章節存在 `userPacks`。

### 會話情境（`content/talk/scenarios.json`）

`kind: "talk-pack"`、`scenarios[]`：`id`、`title`、`ko`、`place`、`npc`、`register`（預設語體）、`lines[]`：

- `npc`：`ko`（`{ polite, casual, formal }`，缺少的語體會顯示 polite）、`zh`
- `choice`：`options[]`，正確選項 `correct: true` 並附 `zh`；錯誤選項附 `why` 說明原因
- `order`：`tokens`、`answers`
- `free`：`models` 參考答案；判斷條件 `accept`（完全符合）、`keywordsAny`、`keywordsAll`、`pattern`（正規表示式），符合任一即算對

範本：`content/templates/talk.template.json`。

### 商店目錄（`content/shop/catalog.json`）

`slots[]`（家具位置）、`items[]`（`id`、`name`、`slot`、`price`、`starter` 初始擁有、`color` 無圖片時的色塊、`desc`）、`layouts`（房間配置：每個位置的 `[左%, 上%, 寬%, 高%]`）。物品 `id` 對應美術主題 `furniture` 的鍵。

## 二、個人學習紀錄（IndexedDB：`korean-town`）

所有紀錄寫入時自動加上 `updatedAt`（ISO 時間），合併備份與未來跨裝置同步時，以較新的紀錄為準。

| 資料表 | 主鍵 | 內容 |
| --- | --- | --- |
| `kv` | `key` | `settings` 設定（含 `artTheme` 美術主題、`adventureView` 冒險中心顯示方式 map／list、`companion` 學習夥伴 fox／penguin——只影響外觀，切換不改變任何紀錄）、`profile` 程度與個人檔案、`deviceId` 裝置識別碼、`last` 上次學習位置、`lastBackupAt`、`appVersion` |
| `vocab` | `id` = `v:原形` | `lemma`、`senses[]`（`meaning`、`pos`，同一單字的不同詞義）、`pronunciation`、`soundChange`、`collocations[]`、`conjugations[]`、`examples[]`、`sources[]`（`type`、`id`、`title`、`theme`）、`themes[]`、`familiarity`（0–4）、`notes`、`addedDate` |
| `grammar` | `id` = `g:形式` | `form`、`meaning`、`altMeanings[]`、`usage`、`attach`、`batchim`、`mistakes[]`、`similar[]`、`examples[]`、`sources[]`、`familiarity`、`notes`、`addedDate` |
| `srs` | `id` = `vocab:…`／`grammar:…` | `type`、`refId`、`stage`（0–4，對應 1、3、7、14、30 天）、`due`、`reps`、`lapses`、`correct`、`wrong`、`lastResult`、`mastered` |
| `mistakes` | `id` = `來源:來源ID:題目ID` | `source`（lesson、placement、weekly）、`sourceLabel`、`category`、`q`（題目快照）、`given`、`wrongCount`、`correctStreak`、`status`（open、resolved） |
| `ledger` | `id` = `類型:對象` | 金幣與經驗值紀錄：`type`、`coins`、`xp`、`label`、`date`。同一個 id 只會有一筆，所以不會重複領取 |
| `activity` | `date` | 每日學習動作次數，用於學習天數 |
| `lessonProgress` | `lessonId` | `done`、`doneAt`、`quizScore`、`writing`（造句）、`notes`（筆記） |
| `userLessons` | `id` | 在網站匯入的教材（格式同 lesson） |
| `tests` | `id` | 程度測試（`levels`、`categories`、`right`、`total`）與每週測驗結果 |
| `snapshots` | `id` | 還原點：完整備份內容，最多 8 個 |
| `media` | `id` | 歌曲與影片（含時間軸） |
| `mediaProgress` | `mediaId` | `lastSegment`、`seen[]` 看過的片段、`completed`、`modes`（各練習最近成績）、`bestScore` |
| `gameProgress` | `levelId` | `plays`、`clears`、`bestAcc`、`bestStars`、`history[]`（最近 20 次） |
| `talkProgress` | `scenarioId` | `plays`、`bestAcc`、`lastRegister` |
| `diary` | `id` | `date`、`mood`、`ko` 原始版本、`zhIntent`、`learned`、`wantWords`、`wantGrammar`、`reflection`、`revisions[]`（`ko`、`note`、`at`） |
| `inventory` | `itemId` | 擁有的家具與配件（`source`：starter／shop） |
| `room` | `key` | `state`：`layout`、`placed`（位置 → 物品）、`free`（選填，自由擺放：`free.<配置>.<位置>` = `[左%, 上%]`，沒有時用配置的預設位置）、`buddyNames`（選填，每位學習夥伴的名字：`{ fox, penguin }`）、`foxName`（舊版小狐狸名字，保留相容）、`foxAcc`（夥伴配件，兩位共用） |
| `userPacks` | `id` | 匯入的冒險章節（`adventure-chapter`）與會話情境包（`talk-pack`） |

### 規則

- **熟悉程度**：0 未學習、1 不熟悉、2 看得懂、3 聽得懂、4 會使用。複習時「忘記了」會降到「不熟悉」，連續答對會升到「看得懂」；更高的等級由學習者自己標記。
- **已掌握**：熟悉程度「聽得懂」以上，或已連續答對到第 30 天的複習。
- **去除重複**：同一個韓文原形只存一筆；不同詞義存在 `senses`，不同學習來源存在 `sources`。
- **間隔複習**：第一次複習排在隔天。記得 → 進到下一個間隔；有點模糊 → 停在原間隔；忘記了 → 回到第 1 天。
- **獎勵**：閱讀 20、單字 10、文法 10、每日複習 15、每週測驗 50、歌曲 30、影音 30、闖關過關 30（重玩每天 5）、會話 20、日記 10 金幣；每個 `ledger.id` 只發一次。商店兌換在 `ledger` 記一筆負的金幣（`purchase:物品id`）。不會因沒打卡而扣分。
- **學習時間**：`activity.minutes`，畫面開著且最近 2 分鐘內有操作時，每分鐘加 1。

### 完整備份檔格式

```json
{ "app": "korean-town", "kind": "backup", "schemaVersion": 1, "appVersion": "0.1.0",
  "exportedAt": "…", "deviceId": "dev-…", "data": { "vocab": [ … ], "grammar": [ … ], … } }
```

- 匯入時若 `schemaVersion` 比較舊，會依 `MIGRATIONS` 自動轉換；比較新則拒絕匯入並提示先更新網站。
- 「合併」：同一筆紀錄保留 `updatedAt` 較新的；「取代」：以備份完全取代。
- 匯入、還原、清除資料前都會先自動建立還原點。

### AI 與跨裝置同步（預留，尚未啟用）

- `site/js/core/ai.js`：`buildPrompt()` 產生給 GPT／Claude／Gemini 的提示詞（已使用）；`generate()` 為未來 API 串接預留，目前會回傳「尚未啟用」。

### 跨裝置同步（預留）

`site/js/core/sync.js` 定義了 `push()`、`pull()` 介面，目前未啟用。未來接上雲端資料庫後，使用 `deviceId` 與 `updatedAt` 合併資料。API 金鑰不可寫進 GitHub 專案。


## 內建歌曲（`site/content/songs/*.json`，2026-12-08）

與使用者教材相同的 `media` 格式，另外多了：

| 欄位 | 說明 |
|---|---|
| `builtin` | `true`，網站內建，不存在 IndexedDB；使用者在時間軸編輯器存檔後，會以相同 id 存一份自己的版本，優先使用。 |
| `group` | `slow`（慢歌）／`ost`（韓劇 OST）／`upbeat`（節奏輕快） |
| `intro` | 歌曲介紹 |
| `lines` | `[[開始秒, 結束秒], …]`：每一句的時間，取自 MV 字幕的時間，**只存時間、不存歌詞**；播放頁的上一句／下一句、單句重複、A–B 重播使用。沒有 `lines` 時改用 `segments`。 |
| `subs` | `official`（官方韓文字幕）／`auto`（只有自動字幕）／`inVideo`（歌詞影片） |
| `duration` | MV 長度（秒），影片載入後以實際長度為準 |
| `source.lyrics` | `none`：例句為自編，不是歌詞 |

`segments[].start/end` 只涵蓋有教材的時間；前奏、間奏、尾奏沒有教材，播放器繼續播。

## 其他

- `kv.songLists`：我的歌單 `[{ id, name, songs: [mediaId], createdAt }]`
- `mediaProgress` 新增 `lastTime`（上次聽到幾秒）、`lastAt`（上次聽的時間）、`finishedAt`
- 單字／文法的 `sources[]` 若來自歌曲或影片：`{ type: 'song'|'video', id, title, t }`，`t` 是那一段教材的開始秒數，圖書館用它連回 `#/media/:id?t=秒`。


## 每日教材 v2（`schemaVersion: 2`，2026-12-08）

沿用原本的 lesson 格式，新增／調整：

| 欄位 | 說明 |
|---|---|
| `theme` | `daily`／`news`／`song`／`weekly`（舊主題仍可用） |
| `topic` | 主題，例如「點餐」「韓國傳統文化」 |
| `minutes` | 預估閱讀分鐘（3～15） |
| `body.ko`／`body.zh` | 5～8 句，一句一個元素（逐句朗讀） |
| `quiz` | 2 題選擇題（週日複習依實際資料最多 12 題） |
| `source`（新聞） | `{ type: 'news', name, url, articleDate, eventDate（可「起～迄」）, eventKey, note: '學習改寫：…' }` |
| `source`（歌曲） | `{ type: 'song', name, note: '…不含歌詞…' }`，另有 `song: { id, title, artist, points: [{ t, label }] }` |
| `reviewOf` | 週日複習：出題來源的教材 id |

- 佇列：`site/content/queue/日期.json`，由 `tools/publish-daily.mjs` 發布到 `site/content/lessons/年-月/日期.json` 並寫入 `index.json`（新聞另記 `sourceUrl`、`eventKey`；歌曲記 `songId`）。
- 發布紀錄：`site/content/publish-status.json`：`lastAttempt`、`lastSuccess`、`lastSuccessTarget`、`lastResult`、`lastError`、`warnings`、`queue { count, until }`、`history[]`。
- `lessonProgress` 新增：`started`、`startedAt`、`lastOpenAt`、`lastSection`、`seen[]`、`quizAt`、`quizAnswers[]`。
- 設定 `guideCollapsed`：首頁導覽是否收合（沒有值＝第一次使用，展開）。
