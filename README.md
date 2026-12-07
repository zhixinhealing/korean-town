# 차곡차곡 한국어｜一點一滴學韓語

> 하루하루 쌓아 가는 나의 한국어 — 日復一日，累積屬於自己的韓語能力。

私人使用的韓文學習小鎮網站。結合每日韓文教材、程度測試、單字與文法庫、間隔複習與錯題本，並以原創像素小鎮與小狐狸陪伴學習。手機優先，也支援平板與電腦，可部署到 GitHub Pages。

目前版本：**v0.1.1**（第一階段＋可替換美術架構）。更新內容見 [CHANGELOG.md](CHANGELOG.md)。

---

## 目前可以用的功能（V0.1）

| 小鎮建築 | 功能 |
| --- | --- |
| 書店 서점 | 每日教材：短文、中文翻譯切換、重點、單字、文法、書面語與口語、會話、閱讀測驗、造句、舊單字複習、筆記、A4 PDF |
| 圖書館 도서관 | 單字庫與文法庫：搜尋、篩選、新增、編輯、刪除、熟悉程度、CSV／JSON 匯出 |
| 自習室 공부방 | 程度測試、第 1／3／7／14／30 天間隔複習、錯題本、容易忘記的單字、隨機與主題複習、每週總測驗 |

另外還有：小鎮早晨／午後／傍晚／夜晚光影、今日任務、金幣與經驗值、完整備份匯入匯出、還原點、教材 JSON 匯入。

**施工中**（地圖上有告示牌，點進去會說明預計版本）：唱片行（V0.2）、冒險中心（V0.3）、咖啡廳與電影院（V0.4）、商店、我的小屋、屋頂（V0.5）。完整清單見 [CHANGELOG.md 的未來開發清單](CHANGELOG.md#未來開發清單)。

---

## 資料夾結構

```
korean-town/
├─ site/                    ← 網站本體（只有這個資料夾會被部署）
│  ├─ index.html            ← 網站入口
│  ├─ css/                  ← 樣式：base（共用）、town（小鎮）、lesson（教材與列印）
│  ├─ js/
│  │  ├─ app.js             ← 啟動、頂部狀態列、底部導覽、路由表
│  │  ├─ version.js         ← 網站版本與資料格式版本
│  │  ├─ core/              ← 共用模組（資料庫、題庫引擎、複習排程、備份…）
│  │  └─ pages/             ← 每個頁面一個檔案，進入該頁時才載入
│  ├─ assets/art/           ← 美術主題（placeholder＝暫用 SVG；正式美術之後放新資料夾）
│  └─ content/              ← 教材與設定（JSON），和程式碼分開
│     ├─ index.json         ← 教材目錄
│     ├─ lessons/2026-12/   ← 每日教材，依月份分資料夾
│     ├─ placement/         ← 程度測試題目
│     ├─ templates/         ← 教材範本
│     ├─ town.json          ← 小鎮建築位置與狀態
│     ├─ greetings.json     ← 小狐狸每日問候
│     └─ changelog.json     ← 網站內顯示的更新紀錄
├─ art-source/             ← GPT 產出的美術原始檔（不會部署）
├─ tools/                  ← 開發工具：教材檢查、美術壓縮（不會部署）
├─ .github/workflows/pages.yml ← 部署到 GitHub Pages 的設定
├─ README.md   DEPLOY.md   SOP.md   DESIGN.md   ART_SPEC.md   DATA_SCHEMA.md   CHANGELOG.md   ACCEPTANCE.md
```

## 文件

- [DEPLOY.md](DEPLOY.md)：GitHub 與 GitHub Pages 一步一步設定教學
- [SOP.md](SOP.md)：新增每日教材、用 GPT／Gemini 產生教材、網站維護、版本還原
- [DESIGN.md](DESIGN.md)：視覺設計規範與輕量化原則
- [ART_SPEC.md](ART_SPEC.md)：美術素材規格、命名規則與 GPT 提示詞
- [DATA_SCHEMA.md](DATA_SCHEMA.md)：教材與學習資料格式
- [CHANGELOG.md](CHANGELOG.md)：版本更新紀錄與未來開發清單
- [ACCEPTANCE.md](ACCEPTANCE.md)：測試方式與功能驗收清單

## 重要提醒

- **學習紀錄只存在你正在用的那台裝置的瀏覽器裡**，手機和電腦之間不會自動同步。請定期到「我的 › 資料備份與還原」匯出完整備份。
- 程度測試只作為個人學習參考，不等同正式 TOPIK 檢定結果。
- 範例教材全部是原創教學示例。引用真實文章時必須附上可查核的來源網址。
- 不要把 AI API 金鑰或任何私密資料放進這個專案。
- GitHub Pages 是靜態網站，**無法自己用 AI 產生教材**；每日教材自動化需要另外的服務（列在未來開發清單）。

## 技術說明（給未來的維護者）

- 純 HTML、CSS、JavaScript（ES Modules），不需要安裝或編譯，沒有第三方套件。
- 頁面在進入時才載入（`import()`）；教材依月份分檔，只有打開時才下載。
- 個人資料存在 IndexedDB（無法使用時改用 localStorage），每筆紀錄都有 `updatedAt`，預留跨裝置同步。
- 字型使用裝置內建字型；只有數字使用的像素字型 DotGothic16 會從 Google Fonts 載入極小的子集。
- 本機測試：在 `site` 資料夾執行 `python3 -m http.server 8000`，再打開 http://localhost:8000 。
