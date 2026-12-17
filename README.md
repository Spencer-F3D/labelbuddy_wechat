# LabelBuddy 微信小程序版

把 `LabelBuddy AI`（營養放大鏡）的網頁版移植過來的微信小程序。
工作區根目錄就是這個項目的根。

---

## 一、功能總覽（全功能已落地）

### 已完成的核心與擴充能力

```
引導（語言 → 身分 → 病症 → 教學 → 分析方式 → 同意）
  → 首頁（身分 / 本週紀錄 / 已把關病症 / 「拍攝標籤」主行動鈕）
  → 全屏相機頁 `pages/camera/index`（內建微信 `<Camera>` 快門 + 左下角本機選圖 + 右下角「手動輸入」自動捲動定位）
  → 或 掃描頁 `pages/scan/index`（拍攝入口 / 手動貼上營養標示 / 示範標籤，無條碼查詢；全站所有返回一律直回主頁）
  → 分析（DeepSeek 雲端 AI 或 裝置端強化規則引擎）
  → 結果卡（紅／黃／綠 + 語音朗讀 + 藍牙生理聯動 + 學一個小知識 + 慢性病提醒）
  → 自動存入飲食紀錄
  → 歷史（7 天分級評分 + 篩選 + 複製週報 + 轉發給家人）
  → 側邊選單：食育學堂 / 健康問答 / 健身專區 / 藍牙健康監測（HealthKit）
```

| 功能 | 狀態 | 實作方式 |
| --- | --- | --- |
| 拍標籤即時辨識（OCR） | ✅ 已完成 | 內建微信 `<Camera>` 即時取景拍照，依模式走端側 VisionKit OCR 或 Worker `/api/ocr`（DeepSeek Vision）＋ `/api/analyze-label`，含本機防誤判退回 |
| 語音朗讀（TTS） | ✅ 已完成 | Worker `GET /api/tts` 輸出 MP3（支援繁中／英文／歐洲澳門葡文 `pt-PT`），小程序以 `wx.createInnerAudioContext()` 逐段播放；設定頁支援 0%–100%（1% 步進）音量控制並依介面語言輸出對應語音 |
| 匯出／分享健康週報 | ✅ 已完成 | `Taro.setClipboardData` 一鍵複製 7 天飲食＋藍牙監測週報，並支援 `openType="share"` 轉發 |
| 字體大小三級調整 | ✅ 已完成 | 標準／大字／特大（儲存在 `AppStore` 與 `fontSize.ts`），即時套用至所有頁面 |
| 食育學堂 + 學一個小知識 | ✅ 已完成 | 知識卡、測驗題庫、閱讀／答題進度與結果頁互動卡片共用紀錄 |
| 健康問答（雲端＋離線） | ✅ 已完成 | 優先走 Worker `/api/ask-health-question`（DeepSeek Chat），並帶入病症與藍牙監測數據 |
| 健身專區 | ✅ 已完成 | 個人化課表、訓練／飲食紀錄、巨量營養素計算，並聯動藍牙健康安全提醒 |
| 藍牙健康監測（HealthKit） | ✅ 已完成 | 整合 iREd BLE SDK（`ired/healthkit.wasm`），支援血壓計、血氧儀、體溫計連線與聯動 |

---

## 二、Cloudflare Worker 代理與架構

1. **自建代理（`worker-ocr/`）**：
   - 部署網址：`https://labelbuddy-ocr-proxy.labelbuddy-ai.workers.dev`
   - 提供端點：`POST /api/ocr`、`POST /api/analyze-label`、`POST /api/ask-health-question`、`POST /api/stt`、`GET /api/tts`、`GET /api/health`（已移除 `/api/barcode`）；統一使用 `deepseek-flash`，`/api/ocr` 採 `reasoning_effort: 'none'` 加速辨識，分析與問答採 `reasoning_effort: 'low'`＋精簡上下文，支援繁中／英文／歐洲澳門葡文三語（含 TTS `pt-PT` 與 STT），全站營養標示單位統一為國際簡稱符號制（`g`、`mg`、`kcal`、`mL`、`µg`）並強化三語錯誤提示。
   - `DEEPSEEK_API_KEY` 保存在 Cloudflare Secret 中，小程序前端不存放敏感金鑰。

2. **本機離線增強（`local_only`）**：
   - 共用核心規則位於 `src/lib/`（`analyzeLabelLocally`），`src/services/analyze.ts` 額外補充簡體標籤與單位正規化、千焦 (`kJ`) 換算大卡、以及咖啡因／代糖／隱藏糖／氫化油／磷酸鹽等成分提醒。

---

## 三、目錄結構

```
src/
├─ app.tsx                  ← 全域 Provider（存檔 + 字級 + fetch polyfill）
├─ app.config.ts            ← 主包 13 頁註冊與藍牙定位權限
├─ app.css                  ← Tailwind v4 入口
├─ ired/                    ← iREd HealthKit BLE SDK（JS + healthkit.wasm）
│
├─ pages/                   ← 主包高頻與引導頁面（另含 subpackages/{classroom,fitness,health,privacy} 共 13 頁）
│  ├─ index/      首頁（「拍攝標籤」直接進入全屏相機頁）
│  ├─ camera/     全屏手機拍照頁（內建 `<Camera>` 快門 + 左下角相簿選圖 + 右下角手動輸入）
│  ├─ scan/       掃描與手動輸入頁（拍攝入口 / 貼上標籤 / 示範標籤）
│  ├─ result/     風險結果卡 + 語音朗讀 + 學一個小知識 + 藍牙聯動提醒
│  ├─ history/    7 天紀錄 + 複製週報 + 轉發分享
│  ├─ favorites/  安心常買清單
│  ├─ qa/         健康問答（雲端 DeepSeek + 離線知識）
│  ├─ onboarding/ 首次引導流程（含健身人士「健身專區」特別功能提示）
│  └─ settings/   摺疊式設定頁（病症 / 身分含健身特別功能說明 / 模式 / 字體 / 0%–100% 語音音量 / 語言 / 清除）
│
├─ components/
│  ├─ TopBrandBar.tsx           ← 全站固定放大頂部「LabelBuddy AI」品牌列（模組級快取視窗與膠囊高度）
│  ├─ PageTransitionOverlay.tsx ← 各頁面專屬轉場過渡畫面（相機深色快門／各功能頁主題色與進度條）
│  ├─ Page.tsx                  ← 頁面外框（固定選單列 + 雙面無縫轉場幕 + GPU 進場動效 + 安全區）
│  ├─ Icon.tsx                  ← 62 個字型圖示，size 單位是 CSS px
│  └─ NutrientFactBars.tsx      ← 營養素長條
│
├─ platform/                ← 平台差異全部關在這裡
│  ├─ storage.ts            ← wx storage → 上游 StorageAdapter
│  ├─ fetch.ts              ← Taro.request → 上游 fetch 介面
│  ├─ image.ts              ← 內建 `<Camera>` 上下文拍照 + 純相簿選圖 + wx.compressImage / canvas → dataURL
│  ├─ api.ts                ← 絕對網址（小程序沒有相對路徑）
│  └─ i18n.tsx              ← 語言 Context
│
├─ services/
│  ├─ analyze.ts            ← 雲端／離線分派、錯誤分類、建紀錄
│  └─ advice.ts             ← 每日建議分派
│
├─ data/                    ← 小程序專屬的資料層
│  ├─ settings.ts           ← 設定讀寫（含舊鍵遷移）
│  ├─ dietRecords.ts        ← 飲食紀錄
│  └─ demoLabels.ts         ← 兩個示範標籤的原文
│
├─ store/AppStore.tsx       ← 全域狀態（設定／紀錄／最近結果）
│
├─ i18n/                    ← 小程序三語字典與葡文引擎（`zh-TW`/`en`/`pt`，不改鏡像檔）
│
└─ lib/                     ← ★ 從上游鏡像過來的純邏輯，不要手改
   ├─ src/...               ← 對應上游 src/
   └─ server/...            ← 對應上游 server/
```

### `src/lib/` 是鏡像檔，不要直接改

`scripts/copy-core.mjs` 每次執行都會整批覆蓋 `src/lib/`。
你要改的東西如果在那裡面，正確做法是：

- 它是平台相關的 → 放進 `src/platform/`
- 它是新功能 → 放進 `src/services/` 或 `src/data/`
- 它真的該在上游修 → 改上游，再跑 `npm run copy:core`

目前鏡像 31 個模組，`npm run check:core-purity` 會檢查它們**不得**
碰到 `node:*`、`document`、`window`、`localStorage`、微信 API、Taro API。

---

## 四、建置

```bash
# 需先讓 Taro 有可寫的家目錄，否則會 EPERM: mkdir 'C:\Users\<user>\.taro4.0'
export USERPROFILE="C:\\Users\\user\\Desktop\\labelbuddy_微信\\.home"
export HOME=/c/Users/user/Desktop/labelbuddy_微信/.home

npm run copy:core        # 從上游同步純邏輯（改了上游才需要）
npm run check:core-purity
npm run icons            # 重新產生圖示字型（上游圖示清單變了才需要）
npx taro build --type weapp
```

⚠️ **`taro build` 不做型別檢查** —— 它走 babel-loader，型別錯誤會被直接剝掉，
建置照樣成功。所以改完程式碼一定要另外跑一次：

```bash
npm run typecheck        # tsc --noEmit
npm run check            # typecheck ＋ check:core-purity 一起跑
```

（2026-12-05 實測：建置 EXIT=0 的同時，`tsc` 其實有 22 個錯誤。
只看建置結果會誤判「編譯通過」。）

產物在 `dist/`，用微信開發者工具開啟**專案根目錄**（`project.config.json`
已設 `miniprogramRoot: "dist/"`）。

目前大小：**679 KB**（主包上限 2 MB，餘裕充足）。

### H5 預覽（看畫面用，不是發佈目標）

**CLI 能開專案，但自動化要另外指定埠**（2026-12-05 實測更正了先前的說法）：

```bash
CLI="/c/Program Files (x86)/Tencent/微信web开发者工具/cli.bat"
"$CLI" open  --project "C:\Users\user\Desktop\labelbuddy_微信\微信導入" --port 19429   # ✓ 開得起來
"$CLI" auto  --project "...\微信導入" --auto-port 19501                                  # ✓ 監聽 19501
```

- `auto` 只給 `--port` 會回 `{ code: 10, message: 'Error: Port is not provided' }` ——
  這個指令要的是 **`--auto-port`**（`cli.bat --help` 沒有列出這個參數）。
- 19501 是 **WebSocket-only**（`curl http://127.0.0.1:19501/` → `426 Upgrade Required`），
  而且不是 DevTools/CDP 那套協議 —— 手寫 `{"method":"Tool.enable"}` 回 `unimplemented`。
  要真的用它跑腳本，得裝官方 `miniprogram-automator`（**新增依賴，未經同意前不要裝**）。
- 所以「專案能不能匯入、能不能編譯」用 `cli open` 驗；**畫面正確性**仍走下面的 H5。

視覺驗證走 H5：

```bash
npx taro build --type h5          # 產物在 dist-h5/（與 dist/ 分開，不互相覆蓋）
cd dist-h5 && python -m http.server 8899   # 需背景執行，否則佔住目錄鎖
```

**為什麼 H5 截圖可以當作小程序外觀的可信預覽**：
`designWidth: 375` 讓 16px 設計值 → 32rpx → 375pt 螢幕上就是 16 CSS px；
H5 端關掉 `pxtransform` 後 px 就是 px。兩邊像素級一致。

⚠️ 只有 `weapp-tailwindcss` 掛在 `h5.webpackChain` 且
`h5.postcss.pxtransform.enable = false` 時才成立，見第五節第 3 條。

---

## 五、踩過的坑（改動前先讀，能省好幾小時）

### 0. 千萬不要用裸識別字碰平台全域（`wx`），會讓整頁變白

三個各自獨立、但症狀完全一樣（**畫面全白、主控台只有一條 favicon 404**）
的地雷，全部發生在「模組求值階段」，React 根本還沒開始渲染：

| 錯誤寫法 | 為什麼會炸 |
| --- | --- |
| `installWxStorage()` 沒先檢查 `typeof wx` | 函式在 `app.tsx` 的**模組頂層**被呼叫，非小程序環境一碰 `wx` 就 `ReferenceError` |
| `typeof wx?.compressImage !== 'function'` | 可選鏈 `?.` 只保護「值是 null/undefined」，**不保護未宣告的變數**；`wx?.x` 會先求值 `wx` 本身 |
| `void wx;`（為了消 lint 警告） | 壓縮後變成裸表達式 `wx;`，同樣在求值時炸 |

正確寫法只有一種 —— 先用 `typeof` 擋掉（`typeof` 對未宣告識別字是安全的，
這是它唯一無可取代的用途），或改走 `(globalThis as any).wx`：

```ts
if (typeof wx === 'undefined' || typeof wx.getStorageSync !== 'function') return;
```

**排查教訓**：`NODE_ENV=development taro build --type h5` 會因
`@tarojs/plugin-framework-react/src/webpack.h5.ts:71` 的 `MODULE_NOT_FOUND` 失敗，
拿不到未壓縮產物；只能從壓縮後 bundle 的 byte offset 反推。
另外 `declare const wx: any;` 的**宣告本身沒問題**（Babel 與 esbuild
單獨編譯都會正確移除），別把它當元兇。

### 1. Tailwind v4 的 `@source` 路徑是相對 CSS 檔，不是專案根

`src/app.css` 裡寫 `@source '../pages/**/*.{ts,tsx}'` **不會報錯，
但什麼都不會產生** —— 因為 `..` 指到專案根，那裡沒有 `pages/`。
正確寫法用 `./` 開頭：

```css
@source './pages/**/*.{ts,tsx}';
@source './components/**/*.{ts,tsx}';
@source './lib/**/*.{ts,tsx}';
@source './*.{ts,tsx}';
```

症狀是：建置成功、class 名稱確實出現在 `pages/*/index.js`，
但 `app.wxss` 裡沒有對應規則。

### 2. `designWidth` 是 375，不是 750

`designWidth: 750` 會讓 1px → 1rpx，而 750rpx = 螢幕寬 = 375 CSS px，
結果 `text-[16px]` 只渲染成 8 CSS px（整份設計縮一半）。
設 375 之後 1px = 2rpx，上游所有 px 值可以**逐字照搬**，不需要 codemod。

### 3. H5 預覽要另外接 Tailwind 管線，並且要關掉 pxtransform

H5 目標的 `app.css` 一開始只有 `@theme` 變數、**一條 utility 都沒有** ——
因為 `weapp-tailwindcss` 外掛只掛在 `mini.webpackChain` 上。
把同一支外掛也掛到 `h5.webpackChain`（`rem2rpx: false`）即可。

同時必須設 `h5.postcss.pxtransform.enable = false`：Taro 在 H5 會把 CSS 裡的 px
換成 rem，並連 `html { font-size: 20px }` 這條也換成 `html { font-size: 1rem }`
（自我指涉、等於沒設），於是所有字級都以瀏覽器預設 16px 為基準、整份縮成 0.8 倍。
關掉之後 px 就是 px，而小程序端 16px 設計值 → 32rpx → 375pt 螢幕上也是 16 CSS px，
**兩邊像素級一致**，H5 截圖可以當作小程序外觀的可信預覽。

### 4. `history.bar*` 傳的是百分比，不是筆數

`history.barRed` 的文案是「紅燈 {n}%」。傳筆數會渲染成「紅燈 1%」
（實際是 100%），看起來像統計壞掉。筆數另外由篩選膠囊的「紅燈 (1)」顯示。

### 5. 圖示尺寸走 `size` prop，不是 `w-*` / `h-*`

字型圖示的大小由 `font-size` 決定。`<Icon>` 的 `size` 是 **CSS px**，
元件內部 `size * 2` 換成 rpx 並同時寫進 `fontSize`/`width`/`height`。
寫在 `className` 裡的 `w-6 h-6` **不報錯但完全無效**，所有圖示會一樣大。

### 6. `PROFILES` 不存在，要用 `getAllLearnerProfiles()`

`src/lib/src/data/learnerProfiles.ts` 匯出的是
`DEFAULT_PROFILE_ID / PROFILE_AGE_ORDER / getAllLearnerProfiles / getLearnerProfile /
getProfilesInDataOrder / getNutrientDirections / isValidProfileId / describeProfiles / TOPIC_*`。
`getAllLearnerProfiles()` 依 `PROFILE_AGE_ORDER` 排序，與上游選單順序一致。

### 7. `wx.getStorageSync` 對不存在的鍵回**空字串**，不是 null

`JSON.parse('')` 會拋錯。`src/platform/storage.ts` 已經把
`'' | undefined | null` 一律轉成 `null`，但如果你繞過它直接用 wx API，要自己處理。

### 8. `Taro.request` 必須用 `dataType: 'text'`

上游的錯誤處理是 `response.json().catch(() => ({}))` ——
**它依賴 `json()` 在拿到 HTML 錯誤頁時拋 SyntaxError**。
如果讓 Taro 直接解析 JSON，HTML 會被吞成空物件，
上游就分不出「後端回的錯誤訊息」與「反向代理的平台錯誤頁」。

### 9. 沒有 OCR，就沒有 `cloud_image`

見第二節。任何新增功能都不要假設照片能被讀懂。

### 10. 改完字之後，H5 要帶 `?v=N` 重開，否則看到的是舊畫面

`taro build --type h5` 產出的 chunk **檔名是固定的**（`chunk/150.js` 等），
所以瀏覽器會沿用快取。實測：原始碼與 `dist-h5/chunk/150.js` 都已經有新字，
但頁面仍顯示舊字 —— 因為分頁根本沒重新下載那個 chunk。

```bash
# 錯：只改 hash 不會觸發重載
http://127.0.0.1:8899/index.html#/pages/settings/index
# 對：加一個查詢字串，瀏覽器就得重新解析 index.html 與它引用的 chunk
http://127.0.0.1:8899/index.html?v=4#/pages/settings/index
```

另外兩邊的**中文存放方式不同**，搜字時要分開處理：

| 產物 | 中文存法 | 怎麼驗 |
| --- | --- | --- |
| `dist-h5/chunk/*.js` | 原始 UTF-8 | `grep` 直接找得到 |
| `dist/common.js`（weapp） | `\uXXXX` 轉義 | 要用 `node -e` 把關鍵字轉義後比對，`grep` 一定找不到 |

---

## 六、跟上游的差異清單（便於日後合併）

| 項目 | 上游 | 這裡 | 為什麼 |
| --- | --- | --- | --- |
| 頁面架構 | 單頁 SPA，`activeTab` 切換 | 10 個獨立頁面 | 小程序是頁面堆疊架構，並新增藍牙健康監測頁 |
| 狀態 | 32 個 `useState` 在 `App.tsx` | `AppStore` Context | 頁面 push/pop 不保留 state |
| 分析與 OCR | 前端 `tesseract.js` + 後端 | Worker `/api/ocr` + `/api/analyze-label` + 強化本機離線引擎 | 避開小程序 2MB 主包限制並以 DeepSeek 統一品質 |
| 預設語言 | `zh-TW` | `zh-TW`（相同） | — |
| 語音朗讀 | `speechSynthesis` | Worker `/api/tts` + `wx.createInnerAudioContext()` | 小程序不支援瀏覽器 `speechSynthesis` |
| 字體大小 | 三級可調（`data-density`） | 三級可調（`AppStore` + `fontSize.ts`） | 小程序無根 `html`，改由 Context 驅動 |
| 匯出／分享 | `navigator.clipboard` / `share` | `Taro.setClipboardData` + `openType="share"` | 改用微信原生剪貼簿與轉發 API |
| 圖示 | inline SVG（lucide-react） | 字型圖示（62 個） | 小程序不支援 inline SVG |
| 樣式 | Tailwind JIT | Tailwind v4 + weapp-tailwindcss | — |
| 健康監測 | 無 | 整合 iREd HealthKit BLE SDK（血壓／血氧／體溫） | 串接實體藍牙設備並聯動結果頁、問答頁、健身頁 |

---

## 七、目錄外的相關位置

- 上游原始碼：`C:\Users\user\Desktop\Labelbuddy AI\labelbuddy-ai (2)\labelbuddy-ai`
- 雲端代理（Cloudflare Worker）：`https://labelbuddy-ocr-proxy.labelbuddy-ai.workers.dev`

⚠️ **上線前必做**：到微信公眾平台「開發管理 → 開發設定 → 伺服器網域」把 `labelbuddy-ocr-proxy.labelbuddy-ai.workers.dev` 加進 `request` 與 `downloadFile` 合法網域，否則真機環境的網路請求與語音播放會被微信攔截。
