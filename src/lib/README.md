# src/lib — 上游純邏輯的鏡像副本

這個目錄由 `scripts/copy-core.mjs` 產生，**請勿手改**。

目錄結構刻意鏡像上游的兩個根：

| 這裡 | 上游 |
|---|---|
| `src/lib/src/` | `labelbuddy-ai/src/` |
| `src/lib/server/` | `labelbuddy-ai/server/` |

因為結構一樣，模組之間的 `../src/types`、`./labelParser` 等相對
路徑**原封不動就能解析**，所以檔案內容與上游 byte-for-byte 相同。
要更新時重跑 `npm run copy:core`，別在這裡直接改 ——
一旦改過就再也無法用 diff 證明「小程序算出來的跟網頁版一樣」。

只收錄零平台依賴的模組；有 `node:`／DOM 依賴的一律不收（見腳本註解）。
