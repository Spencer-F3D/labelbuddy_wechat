# LabelBuddy 微信小程序版

把 `LabelBuddy AI`（營養放大鏡）的網頁版移植過來的微信小程序。
工作區根目錄就是這個項目的根。

---

## 一、先看這裡：這一版能做什麼、不能做什麼

### 能做的（核心閉環已完整）

```
引導（語言 → 身分 → 病症 → 教學 → 分析方式 → 同意）
  → 首頁（身分 / 本週紀錄 / 已把關病症）
  → 掃描（貼上營養標示 或 用示範標籤）
  → 分析（雲端 AI 或 裝置端規則引擎）
  → 結果卡（紅／黃／綠 + 營養素長條 + 食育 + 慢性病提醒 + 建議）
  → 自動存入飲食紀錄
  → 歷史（7 天分級評分 + 篩選 + 展開詳情）
```

### 不能做的（**都是平台限制，不是沒做完**）

| 功能 | 狀態 | 原因 |
| --- | --- | --- |
| 拍照片辨識標籤（OCR） | ❌ 待做 | 見下面「OCR 為什麼不在了」 |
| 語音朗讀結果 | ❌ 不支援 | 小程序沒有 `speechSynthesis`；已改為把要念的文字直接顯示 |
| 匯出／分享健康週報 | ❌ 不支援 | 沒有 `navigator.clipboard` / `navigator.share` |
| 字體大小調整 | ❌ 未移植 | 網頁版靠 `html[data-density]` 改根字級，小程序無 `html` |
| 食育學堂 / 健康問答 / 健身專區 | ⏸ 骨架未建 | 本階段範圍限定在核心掃描閉環 |

---

## 二、OCR 為什麼不在了（最重要的一段）

原本網頁版有一條「拍照 → 前端 tesseract.js 辨識 → 得到文字 → 分析」的路。
小程序這條路在技術上不成立，而且**後端也不支援**：

1. **前端不行**：`tesseract.js` 需要 Web Worker + WASM + canvas，
   資產 27.4 MB（`tesseract-core` 20 MB + `tessdata` 7.3 MB）。
   小程序沒有 DOM、沒有 Worker 池、主包上限 2 MB。

2. **後端也不行**（實測，2026-12-03）：
   對 `https://app.labelbuddy-ai.workers.dev/api/analyze-label`
   帶 `imageBase64` 送出，回：

   ```
   400 {"error":"OCR_NOT_AVAILABLE","message":"此伺服器不接受圖片，請使用支援前端辨識的版本。"}
   ```

   原因在 `worker.ts:70`：Cloudflare 版**刻意不注入** `recognizeImage`，
   只有 Node 版（`server.ts:115`）才有。

3. **所以 `cloud_image` 模式在小程序裡一定失敗。**
   我們沒有讓它靜默降級成文字分析（那是不誠實的），
   而是把它從選項裡拿掉，並在設定頁與掃描頁明說原因。

**目前替代方案**：使用者手動貼上營養標示文字，或點內建的兩個示範標籤。
分析引擎本身完全照用上游的規則引擎與雲端 AI，結論品質不受影響 ——
只有「輸入方式」變了。

### OCR 待做清單（使用者已同意先記著）

- [ ] 方案 A：微信服務市場的 OCR 插件（最省事，但依賴第三方）
- [ ] 方案 B：自建雲函數跑 tesseract（可控，但要處理 20 MB 層與冷啟動）
- [ ] 方案 C：接第三方雲 OCR（騰訊雲／百度，最準，但每張計費且要實名）
- [ ] 決定後，`src/services/` 新增 `ocr.ts`，並把 `src/pages/scan/index.tsx`
      的 `handlePickPhoto` 從「跳提示」改成真的呼叫

---

## 三、架構

```
src/
├─ app.tsx                  ← 全域 Provider（存檔 + fetch polyfill 在此掛載）
├─ app.config.ts            ← 頁面註冊、導航列
├─ app.css                  ← Tailwind v4 入口（@source 必須寫對，見第五節）
│
├─ pages/                   ← 6 個頁面
│  ├─ index/      首頁
│  ├─ scan/       貼上標籤 / 示範標籤
│  ├─ result/     風險結果卡
│  ├─ history/    7 天紀錄
│  ├─ settings/   病症 / 身分 / 模式 / 語言 / 清除
│  └─ onboarding/ 首次引導
│
├─ components/
│  ├─ Page.tsx              ← 頁面外框（底部固定 CTA + 安全區）
│  ├─ Icon.tsx              ← 62 個字型圖示，size 單位是 CSS px
│  └─ NutrientFactBars.tsx  ← 營養素長條
│
├─ platform/                ← 平台差異全部關在這裡
│  ├─ storage.ts            ← wx storage → 上游 StorageAdapter
│  ├─ fetch.ts              ← Taro.request → 上游 fetch 介面
│  ├─ image.ts              ← wx.compressImage / canvas → dataURL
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
├─ i18n/local.ts            ← 小程序獨有文字（不改鏡像檔）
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
| 頁面架構 | 單頁 SPA，`activeTab` 切換 | 6 個獨立頁面 | 小程序是頁面堆疊架構 |
| 狀態 | 32 個 `useState` 在 `App.tsx` | `AppStore` Context | 頁面 push/pop 不保留 state |
| 分析模式 | 三種 | 兩種（去掉 `cloud_image`） | 後端不收圖片 |
| 預設語言 | `zh-TW` | `zh-TW`（相同） | — |
| 預設分析方式 | `cloud_image` | `cloud_text` | 同上 |
| 首頁主按鈕 | 拍照 | 貼上標籤 | 按了會失敗的按鈕不該當主角 |
| 語音朗讀 | `speechSynthesis` | 直接顯示文字 | 平台不支援 |
| 字體大小 | 三級可調 | 固定 | 小程序無根字級概念 |
| 圖示 | inline SVG（lucide-react） | 字型圖示（62 個） | 小程序不支援 inline SVG |
| 樣式 | Tailwind JIT | Tailwind v4 + weapp-tailwindcss | — |
| 身分卡片說明 | 只有名稱 | 名稱 + 一句說明（8 句另有英文版） | 上游 `focusSummary` 是純中文，直接顯示會中英夾雜 |
| 引導頁「怎麼用」 | 第一步＝拍照 | 第一步＝輸入標示 | 沒有 OCR，不能承諾拍照 |
| 引導頁介紹 | 六張功能卡 | 四張（去掉食育學堂、健康問答） | 那兩頁沒移植，不能先寫在封面 |
| 分析方式文案 | `mode.cloudText` 等上游鍵 | `modeTextOnly` 等四個本地鍵 | 上游寫「手機把照片讀成文字」「需下載 6 MB 引擎」，本版兩件都不成立 |
| 歷史頁說明標題 | 「長者白話說明」 | 「白話說明」 | 本版 8 種身分，預設不是長者 |
| 病症頁折疊鈕 | 說明句 / 「關閉選單」 | 「顯示更多病症分類」／「收起分類」 | 上游那兩個字都不是動作詞，且方向指錯 |

> 上表後四項全部只在 `src/i18n/local.ts` 覆寫，**沒有動 `src/lib/` 鏡像檔** ——
> 所以 `npm run copy:core` 不會蓋掉。日後接上 OCR 或補齊那兩頁時，
> 把對應的本地鍵刪掉就會自動回到上游文案。

---

## 七、目錄外的相關位置

- 上游原始碼：`C:\Users\user\Desktop\Labelbuddy AI\labelbuddy-ai (2)\labelbuddy-ai`
- 遷移審計報告：`C:\Users\user\Desktop\MIGRATION_AUDIT_REPORT.md`
- 後端（Cloudflare Worker）：`https://app.labelbuddy-ai.workers.dev`

⚠️ **上線前必做**：到微信公眾平台把 `app.labelbuddy-ai.workers.dev`
加進 `request` 合法網域，否則 `wx.request` 會直接失敗。
