# art-source：美術原始檔

這裡保存 GPT 產生的原始 PNG。**這個資料夾不會放上網站**，網站使用的是 Claude 壓縮後放在 `site/assets/art/` 的 WebP 檔。

規格與 GPT 提示詞請看專案根目錄的 [ART_SPEC.md](../ART_SPEC.md)。

## 交給 Claude 的兩種方式

### 方式一：直接附加在 Claude 對話（最簡單）

把圖片拖進 Claude 的對話框，說「整合到 healing-v1」。

### 方式二：上傳到 GitHub

1. 打開 https://github.com/zhixinhealing/korean-town
2. 依序點 `art-source` → `healing-v1` → 對應的資料夾（例如 `buildings`）。
3. 點右上角「Add file」→「Upload files」。
4. 把圖片拖進去（一次可以多張）。
5. 在下方說明欄寫「新增建築素材」，按綠色的「Commit changes」。
6. 回到 Claude 對話說「GitHub 上的新素材可以整合了」。

## 資料夾

| 資料夾 | 放什麼 |
| --- | --- |
| `map/` | `map-01.png`、`map-02.png`（與 `-night` 夜晚版） |
| `buildings/` | `bldg-<id>.png`（與 `-night` 夜晚版） |
| `fox/` | `fox-sheet-moods.png`、`fox-sheet-actions.png` |
| `interiors/` | `interior-<id>.png`、`interior-home-empty.png` |
| `furniture/` | `furn-<名稱>-<編號>.png`、`room-wall-01.png`、`room-floor-01.png` |
| `icons/` | `icon-sheet-01.png` |
| `fx/` | `fx-construction-sign.png` |
