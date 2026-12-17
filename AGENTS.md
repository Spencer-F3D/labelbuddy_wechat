# LabelBuddy AI（營養放大鏡）微信小程序 — 專案入口地圖

## 1. 目錄職責樹

- `config/index.ts`：Taro webpack5 建置設定（`designWidth: 375`、`mini.optimizeMainPackage` 主包優化、複製 `healthkit.wasm`、注入代理網址）。
- `src/app.tsx` / `src/app.config.ts`：應用根入口（獨立匯入去重 `iconfont.wxss`、掛載儲存／fetch polyfill 與全域 Provider）、主包 13 頁路由設定（全域 `navigationStyle: 'custom'`，由 `TopBrandBar.tsx` 固定並放大頂部 `LabelBuddy AI` 標題，含 `pages/camera/index` 全屏相機頁與 `backgroundColorContent: '#F7F5F0'` 消除白閃，預先註冊全部頁面免去首次進入 JS 解析延遲）。
- `src/store/AppStore.tsx`：全域狀態單例（一次性同步惰性初始化設定、飲食紀錄、安心常買清單、24 小時最後分析輕量快取與去重標記、清除全部資料）。
- `src/pages/`：高頻與引導頁面（`index`、`camera` 全屏相機頁、`scan` 含 `components/ManualAndDemoSection.tsx`、`result`、`history`、`favorites`、`qa`、`onboarding`、`settings`），其中 `history/components/` 拆分各自大型卡片區塊。
- `src/subpackages/`：原分包目錄頁面（`classroom/index` 食育學堂、`fitness/index` 健身專區含 `components/` 分頁子元件、`health/index` 藍牙健康監測含 `components/` 面板子元件、`privacy/index` 私隱條款），已併入主包以消除分包「正在載入中」全屏遮罩，並維持原路徑零破壞。
- `src/components/`：共用 UI 外殼與元件（`TopBrandBar.tsx` 固定放大頂部 `LabelBuddy AI` 標題並模組級快取系統視窗／膠囊高度指標、`PageTransitionOverlay.tsx` 單節點純色防閃底襯（零進度條／零文字）、`Page.tsx` 固定選單列／抽屜導覽／純 GPU 頁面專屬進場動畫（`slide`／`rise`／`result`／`camera`）與三級字體、`Icon.tsx`、`ValidationBanner.tsx`、`NutrientFactBars.tsx`、`LearnFromScanCard.tsx`）。
- `src/services/`：純業務服務（`analyze.ts`、`ocr.ts`、`localOcr.ts`、`scanSession.ts`、`workerAuth.ts`、`qa.ts`、`stt.ts`、`tts.ts`、`healthKit.ts` 含版本號快取、`healthKitBle.ts` 含單例防重初始化、`bleBridge.ts` 含配對快照快取、`weeklyComparison.ts`、`weeklyReport.ts`、`advice.ts`）。
- `src/platform/`：微信原生 API 適配層（`storage.ts` 含記憶體讀透快取、`navigation.ts` 統一 320ms 防連點／兩層 `[HOME, 當前子頁]` 堆疊確保頂部「←」與系統側滑皆直達主頁／0ms 同步切頁派發（`< 10ms`）與純色防閃底襯徹底消除閃主頁／跨頁捲動意圖、`fetch.ts`、`image.ts` 內建 `<Camera>` 上下文拍照／純相簿選圖與圖片壓縮、`localOcr.ts`、`voice.ts`、`feedback.ts`、`i18n.tsx`、`api.ts`）。
- `src/data/`：本機資料層（`settings.ts`、`dietRecords.ts`、`favorites.ts`、`lastAnalysis.ts`、`demoLabels.ts`、`privacyPolicy.ts`）。
- `src/i18n/`：小程序三語（繁中 `zh-TW`／英文 `en`／歐洲澳門葡文 `pt`）統一語言層，包含 `types.ts`、`local.ts`（`pick()`）、`ptTranslations.ts`、`bilingual.ts`、`ptFitness.ts`、`ptEducation.ts` 與 `ptLocalEngine.ts`（葡文離線標籤與問答引擎），在不修改 `src/lib/` 的前提下由 `platform/i18n.tsx`（`t()`／`l()`）統一取用。
- `src/ired/`：iREd HealthKit BLE SDK（`HealthkitBleManager.js` + `healthkit.wasm`）。
- `src/lib/`：【唯讀鏡像】與網頁版共用的 31 個純 TS 核心模組，禁止直接修改。
- `worker-ocr/src/index.ts`：Cloudflare Worker 代理（`/api/ocr`、`/api/analyze-label`、`/api/ask-health-question`、`/api/tts`、`/api/stt`、`/api/health`），統一使用 `deepseek-flash`，`/api/ocr` 採 `reasoning_effort: 'none'` 關閉深度思考極速抄錄，`/api/analyze-label` 與 `/api/ask-health-question` 採 `reasoning_effort: 'low'`＋精簡上下文，支援 `zh-TW`／`en`／`pt` 三語提示詞與語音輸出（TTS `tl=pt-PT`、`tl=pt` 與 STT 葡語轉錄），並統一輸出國際簡稱符號單位（`g`、`mg`、`kcal`、`mL`、`µg`）；含 CORS 白名單、App 識別／`Referer` AppID／時間窗 HMAC-SHA256 簽章驗證、分端點 IP 節流、8 種身分 `profileId` 提示詞注入與問答可選 `foodContext` 食品摘要；`/api/ocr` 無法辨識時回傳 `HTTP 200 { unreadable: true }` 與友善三語提示。
- `tests/core-flows.test.ts`：48 項純邏輯、快取與效能基準、防連點與雙面無縫轉場、語音音量 `0%–100%`、國際單位統一、歐洲／澳門葡文全鏈路與 Worker 端點自動化測試。
- `scripts/`：`check-core-purity.mjs`、`run-tests.mjs`、`sync-to-import.mjs`（同步 `dist/` 至 `微信導入/`）。

## 2. 技術棧與核心依賴

- **前端框架**：Taro `4.3.3` + React `18.3.1` + TypeScript `5.9.3` + Webpack `5.91.0` + Tailwind CSS `4.3.5`（`weapp-tailwindcss` `5.8.0`）。
- **資料儲存**：本機優先，透過 `src/lib/src/data/storage.ts` 抽象介面適配微信小程序 `wx.*StorageSync`（含 `labelbuddy_*` 與 iREd `paired*` 鍵）。
- **狀態與語言管理**：React Context 雙層單例（`AppProvider` 管理資料與設定、`I18nProvider` 管理 `zh-TW`/`en` 並提供 `t()` 與 `l()`），首頁透過輕量 `bleBridge.ts` 訂閱藍牙狀態（將 iREd BLE SDK 隔離於 `subpackages/health` 頁面），健康監測頁由 `healthKitBle.ts` 驅動並同步橋接。
- **雲端代理**：Cloudflare Workers（代理 DeepSeek Vision/Chat、Workers AI Whisper 與 TTS）。

## 3. 資料流與入口點

- **啟動分流與驗證回饋**：`src/app.tsx` 頂層執行 `installWxStorage()` 與 `installFetch()` → `pages/index/index` 若未完成引導則 `reLaunch` 至 `pages/onboarding/index`（`profile` 步驟強制選擇身分且對齊 `DEFAULT_PROFILE_ID`）；表單頁共用 `ValidationBanner.tsx` + `platform/feedback.ts` 自動將錯誤提示／欄位捲入可視區。
- **標籤把關主鏈路**：主頁點擊「拍攝標籤」直接進入全屏相機頁 `pages/camera/index`（`navigationStyle: 'custom'`，內建微信 `<Camera>` 中央快門 `takePhotoWithCamera`＋左下角本機相簿選圖 `pickImageFromAlbum`＋右下角前往 `pages/scan/index` 並自動捲動至 `#manual-input-card`；`pages/scan/index` 僅保留前往拍照按鈕、手動輸入與示範標籤，無相簿選圖按鈕與商品條碼）。全站任一子頁透過 `navigation.ts` 維持 `[HOME, 當前子頁]` 兩層棧，確保任何返回動作皆一步回到主頁。拍照／選圖後由 `scanSession.ts` 統一管理操作序號、`AbortSignal` 與背景／強制退出恢復；`local_only`/`cloud_text` 走 `platform/localOcr.ts` → `services/localOcr.ts` 端側 VisionKit OCR 零上傳，`cloud_image` 走 `platform/image.ts` → `services/ocr.ts` → `services/analyze.ts`（雲端 `/api/analyze-label` 附帶 `workerAuth.ts` HMAC 簽章並由本機規則引擎執行「只升不降」安全交叉覆核，或純本機 `src/lib/server/localAnalysis.ts`，含 `not_food_label` 防誤判降級）→ `AppStore.setLastAnalysis()` 寫入 `data/lastAnalysis.ts` 24 小時輕量快取 → `pages/result/index` 依 `lastAnalysisId` 與 60 秒短時內容去重延遲 320ms 至原生滑入後寫入 `dietRecords`（卸載前強制落盤），支援冷啟動無結果備援引導、綠燈收藏至 `favorites` 與跳轉健康問答。
- **生理聯動與週報**：`subpackages/health/index` 透過 `ired/HealthkitBleManager.js` 寫入 `services/healthKit.ts`（卸載時保留既有 BLE 連線並提供未配對／已配對未連線／已連線三態操作按鈕）→ 單次異常聯動 `result`、`qa`、`subpackages/fitness/index`；`evaluateHealthTrends()` 偵測連續 3 天或 3 筆異常／趨勢時主動於 `pages/index/index` 與 `pages/history/index` 提示（`weeklyComparison.ts` 與 `weeklyReport.ts` 產出 7 日趨勢與週對週對比）。
- **語音問答**：`pages/qa/index` 透過 `platform/voice.ts` 錄音 → `services/stt.ts`（`/api/stt`）→ `services/qa.ts`（整合 `lastResult` 可選食品脈絡、慢性病／藍牙數據與 `profileId` 呼叫 `/api/ask-health-question`）→ `services/tts.ts` 朗讀。

## 4. 驗證指令

- 型別與核心純度檢查：`npm run check`
- 單元測試（48 項）：`npm test`
- 編譯微信小程序（Windows 須先設 `USERPROFILE` 與 `HOME` 至 `.home`）：`npx taro build --type weapp`
- 安全同步至微信開發者工具目錄：`npm run sync:import`
- 部署雲端代理（於 `worker-ocr/`）：`npx wrangler deploy`
