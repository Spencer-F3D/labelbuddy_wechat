/**
 * 小程序新增的介面文字。
 *
 * 【為什麼不直接改 `translations.ts`】
 *   那個檔案是上游鏡像過來的（`scripts/copy-core.mjs` 每次同步都會覆蓋），
 *   在裡面加鍵會在下次同步時無聲消失。
 *
 * 【為什麼不另外做一套 i18n】
 *   這批文字是**小程序獨有**的（OCR 未上線的替代輸入方式、權限引導…），
 *   上游沒有對應的概念，硬塞進 `TranslationKey` 的聯合型別只會讓
 *   鏡像檔與本地檔互相污染。
 *   所以用一個獨立的小字典，由 `pick()` 依當前語言取字。
 */

/**
 * ⚠️ `Language` 的定義在 `lib/src/i18n/translations.ts`，**不在** `lib/src/types.ts`。
 *    原本從 `types` 匯入，`tsc` 直接報 TS2305（模組沒有這個匯出），
 *    連帶讓 `pick()` 的參數型別退化成錯誤型別。
 *    與 `src/platform/i18n.tsx` 保持同一個來源，避免兩處各自宣告。
 */
import type { Language } from '../lib/src/i18n/translations';

type Entry = { 'zh-TW': string; en: string };

const DICT = {
  /* ── 首頁 ─────────────────────────────────────────────────── */
  homeSubtitle: {
    'zh-TW': '把包裝上的營養標示貼進來，我幫您看能不能買。',
    en: 'Paste the nutrition label and I will tell you whether it is a good buy.',
  },
  homeScanCta: { 'zh-TW': '貼上標籤看結論', en: 'Paste a label to see the verdict' },
  homeScanHint: { 'zh-TW': '不用拍照，直接把數字打進來', en: 'No photo needed - just type the numbers' },

  /* ── 引導頁第 1 步：介紹與功能清單 ─────────────────────────── */
  /*
   * ⚠️ 為什麼覆寫上游的 `onboard.introTitle/Body` 與第 4、5 條功能：
   *
   *   上游第一頁寫的是「拍下包裝背後的標籤，馬上知道能不能買」、
   *   「對準包裝背後的成分表與營養標示拍一張就好」，
   *   功能清單列了六條，其中第 4 條是「食育學堂」、第 5 條是「健康問答」。
   *
   *   這個小程序版本**沒有照片辨識**（OCR 待做，見 README），
   *   也**沒有**獨立的「食育學堂」頁與「健康問答」頁 ——
   *   `educationContent` / `quizBank` 等模組有鏡像進來，但沒有任何頁面匯入它們；
   *   `app.config.ts` 只有 6 個頁面，沒有這兩頁。
   *
   *   在引導頁承諾做不到的事情，等於讓使用者第一步就去找相機、
   *   找不到、然後不再信任後面的說明（同一理由見下方 how1Title 的註解）。
   *   所以這裡只列**這個版本真的做得到**的四條，並把「拍照」改成「貼上」。
   *   日後補上 OCR 或補上那兩頁時，把本區塊的鍵刪掉就會自動回到上游文案。
   */
  introTitle: {
    'zh-TW': '貼上包裝背後的標籤，馬上知道能不能買',
    en: 'Paste the label from the pack — know at once if you can buy it',
  },
  introBody: {
    'zh-TW': '把包裝背後的「營養標示」文字貼進來或打進來就好，不用整理。',
    en: 'Copy or type the "Nutrition Facts" text from the back of the pack — no need to tidy it up.',
  },
  featListTitle: { 'zh-TW': '這個 App 有什麼', en: 'What this app does' },
  feat1Title: { 'zh-TW': '看結論', en: 'Get a verdict' },
  feat1Body: { 'zh-TW': '紅黃綠，一眼看懂能不能買', en: 'Red, yellow, green at a glance' },
  feat2Title: { 'zh-TW': '白話說明', en: 'Plain-language explanation' },
  /*
   * ⚠️ 不能寫「唸給您聽」。
   *
   *   上游這句話本來含語音朗讀（`speechSynthesis`），但小程序的 JS 執行環境
   *   沒有這個 API，本版也沒有替代方案（README「不能做」表列為 ❌ 不支援；
   *   見本檔 speechUnsupported 與 result/history 兩頁開頭的說明）。
   *   沿用「看不懂的字也講給您聽」會讓長者去找播放鈕、找不到，
   *   跟 feat2 承諾的相反 —— 這正是引導頁最不該犯的錯。
   *   所以只保留「用白話解釋」這個真的做得到的部分。
   */
  feat2Body: {
    'zh-TW': '用簡單的話解釋為什麼，看不懂的名詞會換成白話',
    en: 'Why it is fine, or why not — jargon explained in plain words',
  },
  feat3Title: { 'zh-TW': '飲食紀錄', en: 'History' },
  feat3Body: {
    'zh-TW': '每次結果自動存下來，看得到自己的變化',
    en: 'Every result is saved so you can see the pattern',
  },
  feat4Title: { 'zh-TW': '健康設定', en: 'Health settings' },
  feat4Body: {
    'zh-TW': '選身分、勾慢性病，結論更貼近您',
    en: 'Pick your profile and conditions for a sharper verdict',
  },
  feat5Title: { 'zh-TW': '食育學堂', en: 'Food education' },
  feat5Body: {
    'zh-TW': '用圖卡與小測驗學看營養標示，離線也能用',
    en: 'Learn to read labels with cards & quizzes, even offline',
  },
  feat6Title: { 'zh-TW': '健康問答', en: 'Health Q&A' },
  feat6Body: {
    'zh-TW': '有飲食與慢性病疑問直接問，給您白話解答',
    en: 'Ask food & health questions for plain-language answers',
  },

  /* ── 掃描：拍照 OCR 與文字輸入 ─────────────────────────────── */
  scanPhotoTitle: {
    'zh-TW': '拍照或選取包裝照片',
    en: 'Take a photo or pick from album',
  },
  scanPhotoBody: {
    'zh-TW': '拍下包裝背面的「營養標示」，系統會自動辨識文字並進行分析。',
    en: 'Snap the "Nutrition Facts" panel and the app will read and analyse it automatically.',
  },
  scanPickAlbum: { 'zh-TW': '從相簿選圖', en: 'Pick from album' },
  scanRecognizing: {
    'zh-TW': '正在辨識包裝照片文字，請稍候…',
    en: 'Reading text from your photo…',
  },
  scanBarcodeTitle: {
    'zh-TW': '掃描商品條碼',
    en: 'Scan Product Barcode',
  },
  scanBarcodeBody: {
    'zh-TW': '對準包裝上的條碼，直接帶出營養成分進行把關；若查無資料可改拍背面並記住此條碼。',
    en: 'Scan the pack barcode to pull nutrition facts automatically, or snap the label to save it.',
  },
  scanBarcodeBtn: {
    'zh-TW': '掃描條碼查詢',
    en: 'Scan Barcode',
  },
  scanBarcodeInputPlaceholder: {
    'zh-TW': '或手動輸入 8～14 位條碼數字',
    en: 'Or enter 8–14 digit barcode',
  },
  scanBarcodeQueryBtn: {
    'zh-TW': '查詢',
    en: 'Look up',
  },
  scanBarcodeLookingUp: {
    'zh-TW': '正在查詢商品條碼資料…',
    en: 'Looking up barcode…',
  },
  scanBarcodeMissingIngredients: {
    'zh-TW': '條碼無完整配料表，過敏原建議補拍成分表',
    en: 'Ingredients missing for this barcode; snap ingredients to check allergens.',
  },
  scanBarcodeFallbackTitle: {
    'zh-TW': '查無完整條碼資料，請改用以下方式',
    en: 'Barcode data unavailable — try another way',
  },
  scanBarcodeNetworkFallbackTitle: {
    'zh-TW': '網路不佳，已保留條碼供切換辨識',
    en: 'Poor connection — barcode kept for fallback',
  },
  scanBarcodeFallbackHint: {
    'zh-TW': '切換「拍照辨識」或「手動貼上」時會保留此條碼編號作為品名參考，完成分析後自動記住。',
    en: 'Your barcode number is kept as a product reference when switching to photo OCR or manual paste, and saved after analysis.',
  },
  scanBarcodeFallbackPhotoBtn: {
    'zh-TW': '拍照辨識',
    en: 'Photo OCR',
  },
  scanBarcodeFallbackManualBtn: {
    'zh-TW': '手動貼上',
    en: 'Manual Paste',
  },
  scanBarcodeManualPrefilled: {
    'zh-TW': '已保留條碼作為品名參考，請在下方貼上營養標示',
    en: 'Barcode kept as product reference — paste label below',
  },
  scanBarcodeRemembered: {
    'zh-TW': '已記住此條碼，下次掃描可直接分析',
    en: 'Barcode saved for future scans',
  },
  scanBarcodeFromCache: {
    'zh-TW': '已從本機條碼記憶庫載入',
    en: 'Loaded from local barcode cache',
  },
  scanBarcodeCameraAuthBody: {
    'zh-TW': '請到右上角「⋯」→「設定」開啟相機權限，才能掃描商品條碼。',
    en: 'Open “⋯” → “Settings” at the top right and allow camera access to scan barcodes.',
  },
  ocrPendingTitle: {
    'zh-TW': '照片辨識還在開發中',
    en: 'Photo reading is still in progress',
  },
  ocrPendingBody: {
    'zh-TW':
      '這個版本還不能直接看照片。您可以先把包裝上的「營養標示」數字打進來，或用下面的示範標籤試試看。',
    en: 'This version cannot read photos yet. Type the numbers from the nutrition label, or try a demo label below.',
  },
  manualTitle: { 'zh-TW': '貼上或輸入營養標示', en: 'Paste or type the nutrition label' },
  manualHint: {
    'zh-TW': '把包裝背面的文字照抄進來就好，不用整理。鈉、糖、熱量有寫到的會自動抓。',
    en: 'Copy the text from the back of the pack. Sodium, sugar and calories are picked up automatically.',
  },
  manualPlaceholder: {
    'zh-TW': '例如：\n營養標示\n每一份量 30 公克\n熱量 135 大卡\n鈉 620 毫克\n糖 8.5 公克\n碳水化合物 18 公克',
    en: 'e.g.\nNutrition facts\nServing size 30 g\nCalories 135 kcal\nSodium 620 mg\nSugar 8.5 g\nCarbohydrate 18 g',
  },
  manualEmpty: { 'zh-TW': '請先輸入或貼上標示文字', en: 'Please enter or paste the label text first' },
  manualSubmit: { 'zh-TW': '開始分析標籤', en: 'Analyze label' },
  demoTitle: { 'zh-TW': '沒有食品？用示範標籤', en: 'No product? Try a demo label' },
  demoRamen: { 'zh-TW': '🍜 高鈉泡麵', en: '🍜 High-sodium instant noodles' },
  demoRamenTag: { 'zh-TW': '高鈉警示', en: 'High sodium' },
  demoOat: { 'zh-TW': '🥣 純燕麥片', en: '🥣 Plain oats' },
  demoOatTag: { 'zh-TW': '安全適合', en: 'Safe choice' },

  /* ── 分析模式：小程序實際可用的只有兩種 ───────────────────── */
  /*
   * ⚠️ 為什麼不用上游的 `mode.cloudText` / `mode.cloudTextNote`：
   *
   *   上游那兩個鍵寫的是「本機圖像識別」「手機先把照片讀成文字，只把文字送給 AI」——
   *   那是**有 OCR 的版本**才成立。本版沒有照片辨識（README「不能做」表：OCR ❌），
   *   文字是使用者自己貼進來或打進來的，手機完全沒有「把照片讀成文字」這一步。
   *   引導頁第 5 步與設定頁的分析方式區塊都用這兩個鍵，
   *   照抄等於在教使用者一件不會發生的事，而且會讓他一直去找拍照鍵。
   *
   *   同理 `mode.localOnlyNote` 說「第一次使用需要下載約 6 MB 的辨識引擎」——
   *   本版的規則引擎是**內建在主程式碼裡**，沒有任何下載行為（16 MB 主包上限內，
   *   `dist/` 只有 678 KB）。說要下載會讓沒網路的使用者以為功能不能用。
   *
   *   所以四個鍵都在這裡覆寫，只描述這個版本真的發生的事。
   *   日後接上 OCR 時，把這四個鍵刪掉就會回到上游文案。
   */
  modeImageLabel: { 'zh-TW': '上傳原圖給 AI', en: 'Upload photo to AI' },
  modeImageNote: {
    'zh-TW': '拍下包裝照片後，直接交由雲端視覺 AI 辨識營養標示並分析。',
    en: 'Sends your label photo to cloud vision AI to read and analyse directly.',
  },
  modeTextOnly: { 'zh-TW': '只上傳文字給 AI', en: 'Upload text only to AI' },
  modeTextOnlyNote: {
    'zh-TW': '把標示的文字送給雲端 AI 判斷，判斷比較有彈性。手機不上傳照片。',
    en: 'Sends the label text to the cloud AI for a more flexible verdict. No photo leaves your phone.',
  },
  modeLocalLabel: { 'zh-TW': '只在本機', en: 'On this device only' },
  modeLocalNote: {
    'zh-TW': '完全在這台手機上判斷，不上傳任何資料，斷網也能用。建議會比較簡短。',
    en: 'Judged entirely on this phone. Nothing is uploaded and it works offline, with shorter advice.',
  },
  /**
   * 分析方式卡片下方的常駐說明。
   *
   * ⚠️ 原本寫「不支援『雲端辨識照片』，請改用…」——「請改用」是寫給
   *    「按了卻失敗」的人看的，但這兩個選項從頭到尾沒出現過，
   *    使用者根本無從「改用」。改成說明**為什麼只有兩種**，
   *    讓它讀起來是解釋而不是糾正。
   */
  modeUnavailable: {
    'zh-TW':
      '這個版本沒有「拍照片辨識」：那需要另一套圖片辨識服務，目前還沒接上，所以只有上面兩種方式。要辨識包裝，請把標示文字貼進來。',
    en: 'This version has no photo reading: that needs a separate image-recognition service, which is not connected yet, so there are only the two options above. To check a pack, paste its label text instead.',
  },
  modeLocalOnlyNote: {
    'zh-TW': '完全在手機上判斷，不上傳任何資料。',
    en: 'Judged entirely on this phone. Nothing is uploaded.',
  },

  /* ── 朗讀：小程序沒有 speechSynthesis ─────────────────────── */
  speechUnsupported: {
    'zh-TW': '這個版本還不能朗讀，之後會補上。',
    en: 'Reading aloud is not available in this version yet.',
  },

  /* ── 權限 ─────────────────────────────────────────────────── */
  needAuthTitle: { 'zh-TW': '需要相簿權限', en: 'Photo permission needed' },
  needAuthBody: {
    'zh-TW': '請到右上角「⋯」→「設定」開啟相簿權限，才能選擇照片。',
    en: 'Open “⋯” → “Settings” at the top right and allow photos to pick an image.',
  },

  /* ── 分析過程 ─────────────────────────────────────────────── */
  analyzing: { 'zh-TW': '正在幫您看…', en: 'Checking for you…' },
  analyzingCloud: {
    'zh-TW': '正在把標籤文字送去雲端分析，通常需要 5 到 10 秒。',
    en: 'Sending the label text to the cloud. Usually 5–10 seconds.',
  },

  /* ── 結果頁：小程式沒有的語音區塊標題（替代說明） ─────────── */
  resultSavedOk: { 'zh-TW': '已存入飲食紀錄', en: 'Saved to your history' },
  resultRescan: { 'zh-TW': '再測一個標籤', en: 'Check another label' },
  resultConcerns: { 'zh-TW': '營養留意項目', en: 'Nutrition concerns' },

  /* ── 歷史 ─────────────────────────────────────────────────── */
  historyEmptyTitle: { 'zh-TW': '還沒有紀錄', en: 'No records yet' },
  historyEmptyBody: {
    'zh-TW': '去看一個標籤，結果會自動存到這裡。',
    en: 'Check a label and the result will be saved here automatically.',
  },
  /**
   * 歷史頁「清除所有資料」確認框的內文。
   *
   * ⚠️ 這個鍵先前漏建，而呼叫端 `pick(language, 'historyClearBody')` 已經
   *    存在 —— `pick()` 的合約是「找不到鍵就回傳鍵名本身」（為了讓漏字
   *    立刻看得見），所以畫面上會出現字面的 `historyClearBody`。
   *
   *    為什麼型別檢查沒抓到：`DICT` 被標註成 `Record<string, Entry>`，
   *    `keyof typeof DICT` 因此退化成 `string`，任何字串都能通過。
   *    這一類漏字**只能靠這支的合約在畫面上抓**，不能靠 tsc。
   */
  historyClearBody: {
    'zh-TW': '這會刪掉所有掃描紀錄，但保留你的身分與病症設定。清除後無法復原。',
    en: 'This deletes all scan records but keeps your profile and condition settings. It cannot be undone.',
  },

  /**
   * 歷史頁展開卡片時那一行標籤。
   *
   * ⚠️ 上游 `history.plainLabel` 是「💬 長者白話說明：」。
   *    上游把主要使用者設定成長者，所以把「白話」跟「長者」綁在一起寫。
   *    但本版有 8 種身分，預設不是長者 —— 青年掃完一包泡麵，展開紀錄
   *    卻看到「長者白話說明」，會以為那段話是寫給別人看的、與自己無關，
   *    反而跳過最重要的解釋。改成身分中立。
   *    （內文 `plain_summary` 本來就用「您」的語氣，不受影響。）
   */
  historyPlainLabel: { 'zh-TW': '💬 白話說明：', en: '💬 In plain words:' },

  /* ── 設定 ─────────────────────────────────────────────────── */
  settingsTitle: { 'zh-TW': '健康設定', en: 'Health settings' },
  settingsConditions: { 'zh-TW': '慢性病與過敏原', en: 'Conditions & allergens' },
  settingsProfile: { 'zh-TW': '身分', en: 'Profile' },
  settingsMode: { 'zh-TW': '分析方式', en: 'Analysis mode' },
  settingsLanguage: { 'zh-TW': '語言', en: 'Language' },
  settingsClear: { 'zh-TW': '清除所有資料', en: 'Clear all data' },
  settingsClearConfirm: {
    'zh-TW': '確定要清除所有紀錄與設定嗎？這個動作無法復原。',
    en: 'Clear all records and settings? This cannot be undone.',
  },
  saved: { 'zh-TW': '已儲存', en: 'Saved' },

  /*
   * 引導頁第 4 步（how）的三段說明。
   *
   * ⚠️ 為什麼不用上游的 `onboard.how1Title/Body`：
   *    上游第一步寫的是「拍照：對準包裝後面那張表拍一張」，
   *    但這個小程序版本**目前沒有照片辨識**（OCR 待做，見 README）。
   *    照抄等於在引導階段就承諾一個做不到的動作 ——
   *    使用者第一步就會去找相機、找不到、然後不再信任後面的說明。
   *    所以這裡改成「把標示文字打進來」，其餘兩步照舊。
   */
  how1Title: { 'zh-TW': '第一步：輸入標示', en: 'Step 1: Enter the label' },
  how1Body: {
    'zh-TW':
      '把包裝背面「營養標示」上的文字照抄進來就好，不用整理。鈉、糖、熱量有寫到的會自動抓。也可以直接用下面的示範標籤試試看。',
    en:
      'Just copy the text from the "Nutrition Facts" panel on the back of the pack - no need to tidy it up. Sodium, sugar and calories are picked up automatically. You can also try one of the sample labels below.',
  },
  how2Title: { 'zh-TW': '第二步：看顏色', en: 'Step 2: Read the colour' },
  /*
   * ⚠️ 這裡原本寫「也可以唸給您聽」，是上游帶過來、在這個版本做不到的承諾。
   *   小程序沒有 `speechSynthesis`（README「不能做」表：語音朗讀 ❌ 不支援），
   *   這一步又是引導頁倒數第二步、使用者準備開始掃描的時刻，
   *   在這裡提到播放反而會讓他等一下去找按鈕。刪掉這句，只講顏色與白話解釋。
   *   日後真的接上語音（例如雲端 TTS）再把句子加回來。
   */
  how2Body: {
    'zh-TW':
      '綠色可以買。黃色少吃一點。紅色先放回去。按下去之後，我會用白話告訴您為什麼。',
    en:
      'Green means it is fine to buy. Yellow means go easy on it. Red means put it back. Once you scan, I explain why in plain words.',
  },
  how3Title: { 'zh-TW': '第三步：沒網路的時候', en: 'Step 3: When offline' },
  how3Body: {
    'zh-TW':
      '收訊不好也不怕。選「只在本機」時，全部計算都在這台手機上完成，斷網也能用，只是講得比較簡單。',
    en:
      'Bad signal is fine. With "On this device only", every calculation runs on this phone - it works offline, in simpler words.',
  },

  qaVoiceStart: {
    'zh-TW': '語音提問（粵語／國語／英文）',
    en: 'Voice Input (Cantonese / Mandarin / EN)',
  },
  qaVoiceRecording: {
    'zh-TW': '錄音中 {s} 秒，點此結束並提問',
    en: 'Recording {s}s — tap to finish & ask',
  },
  qaVoiceTranscribing: {
    'zh-TW': '正在辨識語音…',
    en: 'Transcribing voice…',
  },
  qaVoiceCancel: {
    'zh-TW': '取消',
    en: 'Cancel',
  },
  qaVoiceTooShort: {
    'zh-TW': '錄音時間太短，請至少說滿 1 秒再結束。',
    en: 'Recording too short. Please speak for at least 1 second.',
  },
  qaVoiceAuthTitle: {
    'zh-TW': '需要麥克風權限',
    en: 'Microphone permission needed',
  },
  qaVoiceAuthBody: {
    'zh-TW': '請到右上角「⋯」→「設定」開啟麥克風權限，才能使用語音提問。',
    en: 'Open “⋯” → “Settings” at the top right and allow microphone access for voice input.',
  },
  qaVoiceUnsupported: {
    'zh-TW': '目前環境不支援錄音，請於手機真機使用或直接打字提問。',
    en: 'Recording is unavailable here. Please use a real phone or type your question.',
  },
  qaVoiceLocalHint: {
    'zh-TW': '「只在本機」模式不會上傳語音；請改用鍵盤語音輸入，或在設定切換為雲端模式。',
    en: 'On-device mode does not upload audio. Use keyboard dictation or switch to cloud mode in Settings.',
  },

  /* ── 安心常買清單（我的收藏） ──────────────────────────────── */
  menuFavorites: {
    'zh-TW': '安心常買清單',
    en: 'Safe Grocery List',
  },
  menuFavoritesHint: {
    'zh-TW': '綠燈常買收藏，超市離線直接複查',
    en: 'Saved green-light foods for shopping',
  },
  favAddBtn: {
    'zh-TW': '加入安心常買清單',
    en: 'Save to Grocery List',
  },
  favAddedBtn: {
    'zh-TW': '已加入安心常買',
    en: 'Saved to List',
  },
  favAddedToast: {
    'zh-TW': '已加入安心常買清單',
    en: 'Added to Safe Grocery List',
  },
  favRemovedToast: {
    'zh-TW': '已移出安心常買清單',
    en: 'Removed from Safe Grocery List',
  },
  favViewList: {
    'zh-TW': '查看安心常買清單',
    en: 'Open Safe Grocery List',
  },
  favPageTitle: {
    'zh-TW': '安心常買清單',
    en: 'Safe Grocery List',
  },
  favPageSubtitle: {
    'zh-TW': '超市採買不用重新拍照，點開即可確認成分與營養數值。',
    en: 'Saved green-light products ready for quick offline review while shopping.',
  },
  favSearchPlaceholder: {
    'zh-TW': '搜尋食品名稱或病症…',
    en: 'Search food name or condition…',
  },
  favEmptyTitle: {
    'zh-TW': '尚未收藏安心食品',
    en: 'No saved foods yet',
  },
  favEmptyBody: {
    'zh-TW': '掃描食品後，只要結果為「綠燈／適合食用」，就能一鍵加入安心常買清單。',
    en: 'Scan any product — when it gets a Green verdict, tap Save to keep it here for future shopping.',
  },
  favEmptyCta: {
    'zh-TW': '去看營養標籤',
    en: 'Check a Label',
  },
  favCheckedWith: {
    'zh-TW': '當時把關病症',
    en: 'Checked for conditions',
  },
  favConditionChangedHint: {
    'zh-TW': '您後來新增了把關病症，建議下次購買時重掃包裝複核一次。',
    en: 'You added new health conditions since saving this — consider rescanning next time.',
  },
  favRemoveBtn: {
    'zh-TW': '移出清單',
    en: 'Remove',
  },
  favCopyBtn: {
    'zh-TW': '複製清單給家人',
    en: 'Copy List',
  },
  favCopiedToast: {
    'zh-TW': '已複製安心常買清單',
    en: 'Grocery list copied',
  },
  favClearBtn: {
    'zh-TW': '清空安心常買清單',
    en: 'Clear Saved List',
  },
  favClearConfirm: {
    'zh-TW': '確定要清空所有安心常買收藏嗎？清除後無法復原。',
    en: 'Clear all saved safe foods? This cannot be undone.',
  },
  favHomeCount: {
    'zh-TW': '{n} 項常買',
    en: '{n} saved',
  },
  favSortRecent: {
    'zh-TW': '最近收藏',
    en: 'Newest',
  },
  favSortName: {
    'zh-TW': '依名稱',
    en: 'Name',
  },
  favSortReview: {
    'zh-TW': '待重掃優先',
    en: 'Needs Review',
  },
  favCatAll: {
    'zh-TW': '全部',
    en: 'All',
  },
  favCatBeverage: {
    'zh-TW': '飲品乳品',
    en: 'Drinks & Dairy',
  },
  favCatGrain: {
    'zh-TW': '穀物麵食',
    en: 'Grains & Noodles',
  },
  favCatSnack: {
    'zh-TW': '零食點心',
    en: 'Snacks',
  },
  favCatSeasoning: {
    'zh-TW': '調味湯品',
    en: 'Sauces & Soup',
  },
  favCatOther: {
    'zh-TW': '其他食品',
    en: 'Other',
  },
  favConditionGeneral: {
    'zh-TW': '一般健康把關',
    en: 'General check',
  },
  favConditionMatchBadge: {
    'zh-TW': '符合目前設定',
    en: 'Matches current settings',
  },
  favConditionReviewBadge: {
    'zh-TW': '設定已變更・建議重掃',
    en: 'Settings changed · Rescan',
  },
  favEmptyFilter: {
    'zh-TW': '找不到符合條件的收藏食品，可切換「全部」分類或清除關鍵字。',
    en: 'No matching saved foods. Try clearing the search or choosing All.',
  },

  /* ── 通用 ─────────────────────────────────────────────────── */
  back: { 'zh-TW': '返回', en: 'Back' },
  done: { 'zh-TW': '完成', en: 'Done' },
  cancel: { 'zh-TW': '取消', en: 'Cancel' },
  confirm: { 'zh-TW': '確定', en: 'OK' },
} satisfies Record<string, Entry>;

export type LocalKey = keyof typeof DICT;

/**
 * 取一段小程序專屬文字。
 *
 * 找不到鍵時**回傳鍵名本身**（與上游 `t()` 的退路一致）——
 * 這樣漏字會在畫面上立刻看得出來，而不是悄悄變成空白。
 */
export function pick(language: Language, key: LocalKey): string {
  const entry = DICT[key];
  if (!entry) return String(key);
  return entry[language] ?? entry['zh-TW'];
}

/**
 * 病症頁「更多病症」折疊鈕的標籤。
 *
 * ⚠️ 上游把 `onboard.conditionsMore` 當成折疊鈕的文字，但那個鍵的內容是
 *    一句**說明**：「清單上沒有的病症，請選上面的「其他（自行填寫）」」——
 *    ① 它描述的是「其他」選項在哪，不是「點這裡展開」；
 *    ② 它說「上面」，但真正的「其他」chip 在折疊鈕**下面**；
 *    ③ 展開後上游改用 `common.close`（「關閉選單」），但這裡不是選單。
 *    三個問題加起來，使用者會在這一步找不到「其他」在哪。改用動作標籤。
 */
const CONDITIONS_TOGGLE = {
  // 收合鈕是「展開更多分類」，下面的 chip 才是「自行填寫其他」——
  // 兩者若同名（都叫「其他常見病症」），使用者會不知道哪一顆才要按。
  open: { 'zh-TW': '▼ 顯示更多病症分類', en: '▼ Show more condition groups' },
  close: { 'zh-TW': '▲ 收起分類', en: '▲ Collapse groups' },
} as const;

/**
 * 取折疊鈕文字。放在函式裡是因為它要跟著目前的展開狀態換字。
 */
export function conditionsToggleLabel(language: Language, expanded: boolean): string {
  const entry = expanded ? CONDITIONS_TOGGLE.close : CONDITIONS_TOGGLE.open;
  return entry[language] ?? entry['zh-TW'];
}

/**
 * 「其他病症」的自填提示。
 *
 * ⚠️ 上游 `onboard.conditionsOtherHint` 的值是「點一下展開」——
 *    那是給**折疊按鈕**用的提示，不是給輸入框用的。
 *    直接拿它當 Textarea 的 placeholder 會出現「點一下展開」寫在
 *    輸入框裡，使用者完全不知道要填什麼。這裡另給一個說清楚的版本。
 */
export function customConditionPlaceholder(language: Language): string {
  return language === 'en'
    ? 'e.g. gout, anemia, kidney stones…'
    : '例如：痛風、貧血、腎結石…';
}

/**
 * 身分卡片的說明文字。
 *
 * ⚠️ 為什麼要另外做一份、不直接用 `profile.focusSummary`：
 *    上游 `src/components/LearnerProfilePicker.tsx` 的卡片**只印名稱**，
 *    不印描述（`focusSummary` 只給後端提示詞用）。我們在卡片上多加了
 *    一行說明 —— 對第一次使用的人有幫助，但 `focusSummary` 是
 *    `learnerProfiles.ts` 裡的**純中文字面量**，切成英文後會變成
 *    「Teenager / 想知道手搖飲、泡麵、宵夜怎麼選…」這種中英夾雜。
 *    與其把說明拿掉（損失資訊），不如把八句翻成英文。
 */
const PROFILE_SUMMARY_EN: Record<string, string> = {
  senior: 'Eat with peace of mind - keep blood pressure and blood sugar steady, without drowning in numbers',
  child: 'Wondering whether this snack affects growth, how much sugar and additives it has, and if it is an everyday thing',
  teen: 'Wondering how to pick drinks, instant noodles and late-night snacks with less burden, without hurting focus or growth',
  fitness: 'Wondering whether this product has enough protein, and whether the sugar and calories will set back the physique',
  young: 'Wondering which convenience-store or delivery option is lighter, and how to put a balanced meal together',
  student: 'Wondering how to pick snacks and drinks on a budget, without hurting growth or concentration in class',
  middle: 'Wanting to adjust eating while the health-check numbers are still borderline, before the three highs set in',
  pregnant: 'During pregnancy, "eating safely" matters more than "eating nutritiously" - the worry is eating the wrong thing',
};

export function profileSummary(language: Language, id: string, fallback: string): string {
  if (language === 'en') return PROFILE_SUMMARY_EN[id] ?? fallback;
  return fallback;
}
