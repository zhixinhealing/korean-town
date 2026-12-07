# GitHub 與網站部署教學

這份文件一步一步說明如何管理程式碼、讓網站上線。不需要使用終端機，全部都在瀏覽器裡完成。

---

## 一、名詞小辭典

| 名詞 | 意思 |
| --- | --- |
| Repository（專案、repo） | 放網站所有檔案的地方，例如 `zhixinhealing/korean-town` |
| Private／Public | 私人（只有你看得到）／公開（任何人都看得到程式碼） |
| Commit | 一次「存檔」，會記錄改了什麼、什麼時候改的 |
| Tag（標籤） | 替某次存檔取名字，例如 `v0.1.0`，方便以後找回 |
| GitHub Pages | GitHub 提供的免費網站空間 |
| Actions | GitHub 的自動化工具，這裡用來把網站發布到 GitHub Pages |

---

## 二、在兩台電腦之間管理網站

GitHub 上的專案就是唯一的「正本」。家裡和公司的電腦都直接看 GitHub 上的檔案，所以不會有版本不同的問題。

**請 Claude 修改網站時**：直接告訴 Claude 要改什麼。Claude 每次修改前都會先從 GitHub 取得最新版本，改完再存回 GitHub，並寫好更新紀錄。

**自己在 GitHub 網頁上修改檔案時**：

1. 打開 https://github.com/zhixinhealing/korean-town
2. 點進要修改的檔案，按右上角的鉛筆圖示（Edit this file）。
3. 修改完成後，按右上角綠色的「Commit changes…」。
4. 在跳出的視窗寫一句說明（例如「新增 12/10 教材」），再按「Commit changes」。

> 小提醒：不要同時在兩台電腦打開同一個檔案編輯。如果真的發生，GitHub 會提示有衝突，這時請告訴 Claude 幫忙處理。

---

## 三、讓網站上線（GitHub Pages）

### 先知道一個限制

GitHub **免費帳號的私人專案不能使用 GitHub Pages**。所以正式上線時有兩種選擇：

| 選擇 | 說明 |
| --- | --- |
| A. 把專案改成公開（Public） | 免費。別人可以看到程式碼和教材，但**看不到你的學習紀錄**（學習紀錄只存在你的瀏覽器）。網站網址也是公開的，但不會被主動推薦給別人。 |
| B. 升級 GitHub Pro | 每月付費，專案維持私人，就可以使用 GitHub Pages。 |

在你決定之前，可以先用 Claude 提供的**測試連結**使用網站（只有你看得到）。

### 選擇 A：改成公開並開啟 GitHub Pages

**步驟 1：把專案改成公開**

1. 打開 https://github.com/zhixinhealing/korean-town
2. 點上方的「Settings」（齒輪圖示）。
3. 捲到最下面的「Danger Zone」，點「Change visibility」→「Change to public」。
4. 依照畫面指示輸入專案名稱確認。

**步驟 2：設定 GitHub Pages 使用 Actions 發布**

1. 一樣在「Settings」，點左側選單的「Pages」。
2. 在「Build and deployment」下方的「Source」，選「GitHub Actions」。

**步驟 3：發布網站**

1. 點專案上方的「Actions」。
2. 左側點「部署網站到 GitHub Pages」。
3. 右側點「Run workflow」，再按綠色的「Run workflow」。
4. 等 1～2 分鐘，出現綠色勾勾就完成了。
5. 網站網址：**https://zhixinhealing.github.io/korean-town/**

> 之後每次網站更新，都要重複「步驟 3」一次（按 Run workflow）。如果希望改完自動發布，可以請 Claude 調整設定。

### 只有 `site` 資料夾會被發布

文件（README、SOP 等）和 `tools` 開發工具不會出現在網站上，讓網站保持輕量。

---

## 四、版本還原（回到舊版網站）

每個正式版本都會加上標籤（例如 `v0.1.0`）。

**查看舊版本**：在專案頁點「Tags」或右側的「Releases」，就能看到每個版本的檔案。

**要回到舊版本**：直接告訴 Claude「把網站還原到 v0.1.0」。Claude 會建立一次新的存檔把檔案改回舊版本，原本的紀錄都會保留，所以隨時可以再改回來。

> 網站版本還原不會影響你的學習紀錄。學習紀錄另外有「還原點」與「完整備份」，見 SOP.md。

---

## 五、在自己的電腦上測試（進階，非必要）

如果電腦有 Python：

1. 下載專案（專案頁的綠色「Code」→「Download ZIP」），解壓縮。
2. 打開「終端機」，輸入 `cd ` （後面有一個空格），把解壓縮後的 `site` 資料夾拖進終端機視窗，按 Enter。
3. 輸入 `python3 -m http.server 8000` 按 Enter。
4. 用瀏覽器打開 http://localhost:8000
5. 測試完在終端機按 Control + C 結束。

> 直接雙擊 `index.html` 打開是**不能用的**，因為瀏覽器會擋住讀取教材檔案。
