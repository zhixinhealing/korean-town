// 網站版本與資料格式版本
// 每次發布新版時更新 APP_VERSION，並同步修改 index.html 裡 app.js 的 ?v= 參數與 CHANGELOG.md
export const APP_VERSION = '0.1.1';
// 個人學習資料的格式版本。改變資料結構時 +1，並在 core/backup.js 的 MIGRATIONS 加上轉換函式。
export const SCHEMA_VERSION = 1;
export const APP_ID = 'korean-town';
