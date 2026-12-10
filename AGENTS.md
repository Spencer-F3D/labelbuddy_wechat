# LabelBuddy AI（營養放大鏡）微信小程序 — 專案入口地圖

## 1. 目錄職責樹

- `config/index.ts`：Taro webpack5 建置設定（`designWidth: 375`、複製 `healthkit.wasm`、注入代理網址）。
- `src/app.tsx` / `src/app.config.ts`：應用根入口（掛載儲存／fetch polyfill 與全域 Provider）、主包 8 頁與 `subpackages` 4 個獨立分包路由設定。
- `src/store/AppStore.tsx`：全域狀態單例（設定、飲食紀錄、安心常買清單、清除全部資料）。
- `src/pages/`：主包 8 個高頻與引導頁面（`index`、`scan`、`result`、`history`、`favorites`、`qa`、`onboarding`、`settings`），其中 `scan/components/` 與 `history/components/` 拆分各自大型卡片區塊。
- `src/subpackages/`：4 個獨立微信分包頁面（`classroom/index` 食育學堂、`fitness/index` 健身專區含 `components/` 分頁子元件、`health/index` 藍牙健康監測含 `components/` 面板子元件、`privacy/index` 私隱條款），按需下載載入以縮短冷啟動時間。
- `src/components/`：共用 UI 外殼與元件（`Page.tsx` 抽屜導覽與三級字體、`Icon.tsx`、`ValidationBanner.tsx`、`NutrientFactBars.tsx`、`LearnFromScanCard.tsx`）。
- `src/services/`：純業務服務（`analyze.ts`、`ocr.ts`、`localOcr.ts`、`scanSession.ts`、`workerAuth.ts`、`barcode.ts`、`qa.ts`、`stt.ts`、`tts.ts`、`healthKit.ts`、`healthKitBle.ts`、`bleBridge.ts`、`weeklyComparison.ts`、`weeklyReport.ts`、`advice.ts`）。
- `src/platform/`：微信原生 API 適配層（`storage.ts`、`fetch.ts`、`image.ts`、`localOcr.ts`、`barcode.ts`、`voice.ts`、`feedback.ts`、`i18n.tsx`、`api.ts`）。
- `src/data/`：本機資料層（`settings.ts`、`dietRecords.ts`、`favorites.ts`、`lastAnalysis.ts`、`demoLabels.ts`、`privacyPolicy.ts`）。
- `src/i18n/local.ts`：小程序統一雙語字典（`pick()`，支援 `{name}` 插值，收斂各頁與元件專屬繁中／英文文案，並由 `platform/i18n.tsx` 的 `useI18n().l()` 統一取用）。
- `src/ired/`：iREd HealthKit BLE SDK（`HealthkitBleManager.js` + `healthkit.wasm`）。
- `src/lib/`：【唯讀鏡像】與網頁版共用的 31 個純 TS 核心模組，禁止直接修改。
- `worker-ocr/src/index.ts`：Cloudflare Worker 代理（`/api/ocr`、`/api/analyze-label`、`/api/ask-health-question`、`/api/tts`、`/api/barcode`、`/api/stt`、`/api/health`），含 CORS 白名單、App 識別／`Referer` AppID／時間窗 HMAC-SHA256 簽章驗證與分端點 IP 節流。
- `tests/core-flows.test.ts`：38 項純邏輯、安全覆核與 Worker 端點自動化測試。
- `scripts/`：`check-core-purity.mjs`、`run-tests.mjs`、`sync-to-import.mjs`（同步 `dist/` 至 `微信導入/`）。

## 2. 技術棧與核心依賴

- **前端框架**：Taro `4.3.3` + React `18.3.1` + TypeScript `5.9.3` + Webpack `5.91.0` + Tailwind CSS `4.3.5`（`weapp-tailwindcss` `5.8.0`）。
- **資料儲存**：本機優先，透過 `src/lib/src/data/storage.ts` 抽象介面適配微信小程序 `wx.*StorageSync`（含 `labelbuddy_*` 與 iREd `paired*` 鍵）。
- **狀態與語言管理**：React Context 雙層單例（`AppProvider` 管理資料與設定、`I18nProvider` 管理 `zh-TW`/`en` 並提供 `t()` 與 `l()`），由 `healthKitBle.ts` 訂閱驅動藍牙狀態重繪。
- **雲端代理**：Cloudflare Workers（代理 DeepSeek Vision/Chat、Workers AI Whisper、Open Food Facts 與 TTS）。

## 3. 資料流與入口點

- **啟動分流**：`src/app.tsx` 頂層執行 `installWxStorage()` 與 `installFetch()` → `pages/index/index` 若未完成引導則 `reLaunch` 至 `pages/onboarding/index`。
- **標籤把關主鏈路**：`pages/scan/index`（由 `scanSession.ts` 統一管理操作序號、`AbortSignal` 與背景／強制退出恢復；拍照 `local_only`/`cloud_text` 走 `platform/localOcr.ts` → `services/localOcr.ts` 端側 VisionKit OCR 零上傳，`cloud_image` 走 `platform/image.ts` → `services/ocr.ts`；條碼 `platform/barcode.ts` → `services/barcode.ts`，查無資料或網路不佳可切換拍照／手動並保留條碼編號作為品名參考；或手動／示範文字）→ `services/analyze.ts`（雲端 `/api/analyze-label` 附帶 `workerAuth.ts` HMAC 簽章並由本機規則引擎執行「只升不降」安全交叉覆核，或純本機 `src/lib/server/localAnalysis.ts`，含 `not_food_label` 防誤判降級）→ `AppStore.setLastAnalysis()` → `pages/result/index` 寫入 `dietRecords` 並可收藏綠燈至 `favorites`。
- **生理聯動與週報**：`subpackages/health/index` 透過 `ired/HealthkitBleManager.js` 寫入 `services/healthKit.ts` → 單次異常聯動 `result`、`qa`、`subpackages/fitness/index`；`evaluateHealthTrends()` 偵測連續 3 天或 3 筆異常／趨勢時主動於 `pages/index/index` 與 `pages/history/index` 提示（`weeklyComparison.ts` 與 `weeklyReport.ts` 產出 7 日趨勢與週對週對比）。
- **語音問答**：`pages/qa/index` 透過 `platform/voice.ts` 錄音 → `services/stt.ts`（`/api/stt`）→ `services/qa.ts`（整合 `lastResult` 可選食品脈絡、慢性病／藍牙數據與 `profileId` 呼叫 `/api/ask-health-question`）→ `services/tts.ts` 朗讀。

## 4. 驗證指令

- 型別與核心純度檢查：`npm run check`
- 單元測試（38 項）：`npm test`
- 編譯微信小程序（Windows 須先設 `USERPROFILE` 與 `HOME` 至 `.home`）：`npx taro build --type weapp`
- 安全同步至微信開發者工具目錄：`npm run sync:import`
- 部署雲端代理（於 `worker-ocr/`）：`npx wrangler deploy`
