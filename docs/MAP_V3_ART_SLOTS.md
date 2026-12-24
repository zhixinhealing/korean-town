# 地圖 V3 圖檔規格（給 M）

目前底圖與大學城是程式畫的**暫用版**，十棟建築沿用既有插畫（沒有季節版）。M 的圖放進下面的位置後會自動換上，不用改程式；缺哪一張，就只有那一張維持暫用。

## 1. 底圖（必要 8 張）

| 檔名（放在 `site/assets/art/healing-v1/map/v3/`） | 比例與建議尺寸 |
|---|---|
| `portrait-spring.webp`、`-summer`、`-autumn`、`-winter` | 直立 390:2080，建議 1170×6240（至少 780×4160） |
| `landscape-spring.webp`、`-summer`、`-autumn`、`-winter` | 橫式 2000:920，建議 3000×1380 |

- 底圖**不要畫建築和文字**；十棟建築、大學城、名牌、夥伴都是獨立圖層。
- 同一版面的四季，道路、河流、橋、路燈的**位置要完全相同**，只換季節外觀。
- 構圖可以和暫用版不同。圖定案後由 C 依圖調整 `site/content/town-map-v3.json` 的座標（網址 `#/map?debug=map` 會畫出道路與座標）。
- 每張底圖建議 600 KB 以內；整站目標 15 MB。

暫用版的位置（底圖座標：直立 390×2080、橫式 2000×920），照著畫就不用調整。x＝建築中心、y＝建築底邊：

| 地點 | 直立 | 橫式 | | 地點 | 直立 | 橫式 |
|---|---|---|---|---|---|---|
| 大學城（最頂端） | 195, 262 | 1000, 300 | | 電影院 | 300, 1180 | 1470, 380 |
| 圖書館 | 90, 480 | 210, 330 | | 自習室 | 90, 1510 | 1500, 780 |
| 書店 | 300, 580 | 480, 780 | | 商店 | 300, 1610 | 1815, 740 |
| 咖啡廳 | 90, 780 | 530, 380 | | 我的小屋 | 90, 1810 | 180, 730 |
| 唱片行 | 300, 880 | 790, 740 | | 冒險中心 | 300, 1910 | 1790, 330 |
| 屋頂日記 | 90, 1080 | 1080, 780 | | | | |

每棟建築寬約 140～155（直立）／170～195（橫式）單位，門口往下 60 單位要留給道路與夥伴。

## 2. 建築（選配：十棟＋大學城 × 四季）

- 去背 WebP 或 PNG，建議 640×640，建築**底邊貼齊圖片下緣**、左右置中。
- 檔名 `buildings/v3/<id>-<季節>.webp`；id：`bookstore library study cafe records cinema shop adventure home rooftop university`。
- 大學城目前沒有任何正式插畫，建議優先提供。

## 3. 夜晚版（選配）

底圖與建築都可以另外給夜晚版，檔名在季節後加 `-night`。沒有時，程式會疊夜色並加上路燈與門口燈光。

## 4. 登記位置

`site/assets/art/healing-v1/theme.json` 的 `townV3`（放圖後 `version` 加 1）：

```json
"townV3": {
  "ground": { "portrait": { "spring": "map/v3/portrait-spring.webp" }, "landscape": { "spring": "map/v3/landscape-spring.webp" } },
  "buildings": { "university": { "winter": "buildings/v3/university-winter.webp", "winter-night": "buildings/v3/university-winter-night.webp" } }
}
```
