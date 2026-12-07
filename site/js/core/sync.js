// 跨裝置同步（預留架構，尚未開放）。
// 未來可接上雲端資料庫：push() 上傳本機變更、pull() 下載雲端變更，
// 再用 backup.importAll(資料, 'merge') 依 updatedAt 保留較新的紀錄。
// 注意：API 金鑰不可寫進公開的 GitHub 專案。

export const sync = {
  provider: 'local-only',
  enabled: false,
  status() {
    return { enabled: false, note: '目前學習紀錄只存在這台裝置的瀏覽器，手機和電腦之間不會自動同步。請用「匯出／匯入完整備份」搬移資料。' };
  },
  async push() { throw new Error('跨裝置同步尚未開放'); },
  async pull() { throw new Error('跨裝置同步尚未開放'); }
};
