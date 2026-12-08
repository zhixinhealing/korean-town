# SOP：每日教材與網站維護流程

---

## 一、每日教材：兩種新增方式

| 方式 | 適合 | 誰看得到 |
| --- | --- | --- |
| A. 在網站「我的 › 網站管理」匯入 JSON | 快速試用、只在一台裝置使用 | 只有匯入的那台裝置 |
| B. 放進 GitHub 的 `site/content/lessons/` | 正式收錄、每台裝置都要看到 | 所有裝置 |

### 方式 A：在網站匯入（最簡單）

1. 用下方「二、用 GPT／Gemini 產生教材」取得教材 JSON。
2. 打開網站 →「我的」→「網站管理」。
3. 選擇其中一種：
   - 按「選擇 JSON 檔匯入」，選擇存好的 `.json` 檔；或
   - 把 JSON 全部貼到文字框，按「檢查並儲存貼上的 JSON」。
4. 綠色訊息＝成功。紅色訊息會列出哪裡有問題，請照訊息修正（或把錯誤訊息貼回 GPT／Gemini 請它修正）。
5. 到書店就能看到新教材。

### 方式 B：放進 GitHub（正式收錄）

1. 把教材 JSON 存成檔名 `年-月-日.json`，例如 `2026-12-10.json`。
2. 打開 https://github.com/zhixinhealing/korean-town ，依序點 `site` → `content` → `lessons`。
3. 進入當月資料夾（例如 `2026-12`）。如果還沒有當月資料夾，可以請 Claude 建立。
4. 點右上「Add file」→「Upload files」，把檔案拖進去，按「Commit changes」。
5. 回到 `site/content/index.json`，按鉛筆圖示編輯，在 `"lessons": [` 下面加一行（最新的放最上面）：

   ```json
   { "id": "2026-12-10", "date": "2026-12-10", "theme": "travel", "level": "初中級", "titleKo": "韓文標題", "titleZh": "中文標題", "file": "lessons/2026-12/2026-12-10.json" },
   ```

   注意每一行最後要有逗號，最後一行不要有逗號。
6. 按「Commit changes」。
7. 依照 DEPLOY.md「步驟 3」重新發布網站。

> 不熟悉的話，直接把教材 JSON 交給 Claude，請它「收錄到網站」即可。

---

## 二、用 GPT／Claude／Gemini 產生教材

**最簡單**：網站「我的 › 網站管理 › 開啟 AI 提示詞產生器」會自動產生提示詞（含範本、你的程度、最近學過的單字），複製貼到 AI 即可。以下是手動版本。

把下面整段複製給 GPT 或 Gemini，替換【】裡的內容：

```text
請依照下面的 JSON 格式，產生一篇韓文每日教材。
- 日期：【2026-12-10】
- 主題：【travel】（daily 日常生活／culture 韓國文化／growth 心理與自我成長／travel 旅遊與美食／news 韓國時事／lifestyle 興趣與生活風格／weekly 每週總複習）
- 程度：【初中級】（基礎恢復／初級／初中級／中級／中高級／高級）
- 學習者：臺灣人，使用臺灣繁體中文，曾經學過韓文，正在恢復語感。

規則：
1. 韓文短文 3 段，每段 1～3 句，自然、正確，符合程度。
2. 中文翻譯用臺灣繁體中文，段落數必須與韓文相同。
3. 5 個重點單字，含原形、詞性、實際發音、音變、中文意思、常用搭配、活用、例句。
4. 1 個重點文法，含接續方式、收尾音變化、使用情境、常見錯誤、相似文法比較、例句，以及 2 題練習（1 題選擇題、1 題填空題）。
5. 3 題閱讀理解選擇題，answer 是正確選項的索引（從 0 開始）。
6. 如果是自己編寫的短文，source.type 填 "original"。
   如果改寫自真實新聞或文章，source.type 填 "cited"，並且必須提供真實可查核的 name、url、date。不確定的資訊不要編造。
7. 例句的 label 填 "教學示例"。
8. 只輸出 JSON，不要加任何說明文字。

JSON 格式：
【把 site/content/templates/lesson.template.json 的內容貼在這裡，也可以在網站「網站管理」按「下載教材範本」取得】
```

**收到教材後請自己檢查**：韓文是否自然、翻譯是否正確、引用來源網址打得開。AI 可能出錯，教材只要有疑慮就不要收錄。

---

## 三、其他教材的新增方式

| 教材 | 在網站匯入（只在這台裝置） | 正式收錄（每台裝置都看得到） |
| --- | --- | --- |
| 歌曲／影片 | 唱片行或電影院 › 匯入 JSON，或網站管理貼上 | 歌曲與影片屬於個人收藏，用完整備份搬到其他裝置 |
| 冒險關卡 | 冒險中心 › 匯入關卡包，或網站管理貼上 | 章節 JSON 放到 `site/content/adventure/`，並加到 `index.json` 的 `chapters` |
| 會話情境 | 咖啡廳 › 匯入情境包，或網站管理貼上 | 加到 `site/content/talk/scenarios.json` 的 `scenarios` |
| 商店家具 | — | 在 `site/content/shop/catalog.json` 的 `items` 加一筆（`slot` 要是既有位置），美術圖依 ART_SPEC.md |

修改 `site/content/` 後，執行 `node tools/validate-content.mjs` 檢查，或直接請 Claude 收錄。

## 四、每日教材自動發布（2026-12-08 起）

### 教材怎麼產生、什麼時候更新

| 星期 | 內容 | 來源 |
|---|---|---|
| 一、三、五 | 日常短文（上班、點餐、購物、旅行、心情） | 自編 |
| 二、四 | 韓國生活、文化或音樂新聞 | 依可靠新聞改寫，附原文連結、事件日期、新聞發布日期，標示「學習改寫」 |
| 六 | 唱片行歌曲推薦 | 自編例句與解說（不含歌詞），連到歌曲與時間點 |
| 日 | 本週複習 | **自動產生**：只從本週實際發布的教材出題，題量依內容 |

1. **寫好的教材先放進佇列**：`site/content/queue/日期.json`（每天一篇，檔名就是日期）。
2. **每天臺灣時間 06:00 前後**，GitHub Actions「每日教材發布」（`.github/workflows/daily.yml`）會：
   - 執行 `node tools/publish-daily.mjs`：日期已到的教材驗證後移到 `site/content/lessons/`，更新 `site/content/index.json`；週日自動產生複習。
   - 把結果寫進 `site/content/publish-status.json`，推回 `main`，再重新部署網站。
   - 排程在 05:40 跑一次、07:20 補跑一次（GitHub 排程可能延遲）；重跑不會重複建立。漏跑的日子下次會一起補上。
3. **網站本身**也會等到臺灣時間 06:00 才顯示當天教材；還沒發布時，首頁顯示最新一篇和它的實際日期。
4. **失敗時**：已發布的教材不受影響。網站「我的 › 網站管理」會顯示最後成功時間、失敗原因與最近紀錄；Actions 那一次會標紅色。

### 發布前會檢查

日期與檔名、主題、程度、閱讀分鐘、5～8 句短文且每句有翻譯、3～8 個單字、文法、1～12 題選擇題且答案索引正確、選項不重複；
新聞須有 https 來源、新聞發布日期、事件日期、eventKey（同一事件或同一網址不會重複發布）、「學習改寫」標示；
歌曲教材須連到唱片行已有的歌，時間點不超過歌曲長度，並註明不含歌詞。
日期還沒到的教材有問題時只會「提醒」，到了那天仍未修正才算失敗。

### 補充下週教材

- 佇列目前排到哪一天：網站管理頁「待發布」，或看 `site/content/queue/`。
- 補充方式：請 Claude 寫下週一到週六的教材放進 `site/content/queue/`（新聞要先查證來源），執行 `node tools/publish-daily.mjs --check` 沒有問題再推上 `main`。
- 已設定 Claude 的每週排程任務自動補充（見下方），也可以手動請 Claude 補。
- 手動試跑：Actions › 每日教材發布 › Run workflow（可指定日期）。本機模擬：`node tools/publish-daily.mjs --date=2026-12-10`。

### 需要的設定

- Settings › Pages › Source：GitHub Actions（已設定）。
- Settings › Actions › General › Workflow permissions：選「Read and write permissions」，Actions 才能把發布結果推回 main。
- 不使用付費 API。GitHub Actions 在公開專案免費；Claude 排程任務使用你現有的 Claude 方案額度，不另外收費。

### 注意：main 每天會有機器人的提交

`dev/v1` 開發前請先合併 `main`（`git merge origin/main`），避免覆蓋已發布的教材與發布紀錄。

## 五、網站維護流程

### 每次修改網站（Claude 會照這個流程做）

1. 先從 GitHub 取得最新版本，確認沒有其他電腦剛改過的內容。
2. 修改程式或教材。
3. 執行 `node tools/validate-content.mjs` 檢查教材格式與網站容量。
4. 在手機與電腦尺寸實際測試（見 ACCEPTANCE.md）。
5. 更新 `CHANGELOG.md` 與 `site/content/changelog.json`。
6. 發布新版本時：
   - 更新 `site/js/version.js` 的 `APP_VERSION`
   - 更新 `site/index.html` 裡 `app.js?v=` 與 `base.css?v=` 的版本號（讓瀏覽器載入新檔案）
   - 加上版本標籤（例如 `v0.2.0`）
7. 存回 GitHub，重新發布網站。

### 開發分支與正式版本

- 大型開發在獨立分支進行（例如 `dev/v1`），`main` 維持穩定版本。
- 使用者驗收通過後，才把開發分支合併到 `main`，並在 GitHub 網頁建立版本標籤（Releases › Create a new release › 輸入 `v1.0.0` › Create new tag › Publish release）。
- 進度與未解決問題記在 `DEVELOPMENT_PLAN.md`。

### 新功能不可破壞舊資料

- 改變學習資料格式時，`SCHEMA_VERSION` +1，並在 `site/js/core/backup.js` 的 `MIGRATIONS` 寫好舊資料的轉換方式。
- 網站更新後第一次開啟，會自動建立「更新前」的還原點。

---

## 六、學習紀錄的備份與還原

| 情況 | 做法 |
| --- | --- |
| 定期備份（建議每週） | 我的 › 資料備份與還原 › 匯出完整備份，把檔案存到雲端硬碟 |
| 換手機或在另一台電腦學習 | 舊裝置匯出完整備份 → 新裝置匯入完整備份（選「合併」） |
| 不小心刪掉資料、匯入錯誤 | 我的 › 資料備份與還原 › 還原點 › 選擇時間 › 還原 |
| 想重新開始 | 清除所有學習紀錄（需要兩次確認，並會先建立還原點） |

> 還原點存在同一台裝置的瀏覽器裡。如果清除瀏覽器資料，還原點也會不見，所以仍然要定期匯出完整備份。
> iPhone 的 Safari 若長時間沒有開啟網站，可能清除網站資料，請特別注意備份。
