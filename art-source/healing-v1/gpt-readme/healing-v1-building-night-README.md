# healing-v1 十棟建築夜晚版

十張夜晚建築皆為 1024 × 1024 RGBA PNG。每一張都保留對應白天原圖的畫布與逐像素透明度，可沿用白天圖的裁切範圍、地圖座標及縮放。

將 PNG 放入 `art-source/healing-v1/buildings/`，依專案現行流程以白天圖的範圍裁切並轉成 WebP。將 `theme.json` 中各 `buildings.<id>.variants.night` 對應到 `buildings/bldg-<id>-night.webp`，於 `dev/v1` 切換夜晚檢查十棟建築與新版夜晚底圖。檔名及尺寸見 `assets-manifest.json`。
