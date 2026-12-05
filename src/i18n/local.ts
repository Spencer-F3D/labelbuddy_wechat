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

const DICT: Record<string, Entry> = {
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
  feat2Body: {
    'zh-TW': '用簡單的話告訴您為什麼，看不懂的字也講給您聽',
    en: 'Why it is fine, or why not — hard words explained',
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

  /* ── 掃描：OCR 未上線期間的文字輸入 ───────────────────────── */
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
  demoTitle: { 'zh-TW': '沒有食品？用示範標籤', en: 'No product? Try a demo label' },
  demoRamen: { 'zh-TW': '🍜 高鈉泡麵', en: '🍜 High-sodium instant noodles' },
  demoRamenTag: { 'zh-TW': '高鈉警示', en: 'High sodium' },
  demoOat: { 'zh-TW': '🥣 純燕麥片', en: '🥣 Plain oats' },
  demoOatTag: { 'zh-TW': '安全適合', en: 'Safe choice' },

  /* ── 分析模式：小程序實際可用的只有兩種 ───────────────────── */
  modeUnavailable: {
    'zh-TW': '這個版本不支援「雲端辨識照片」，請改用「只送文字」或「只在本機」。',
    en: 'This version does not support cloud photo reading. Use “text only” or “on this device”.',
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
  how2Body: {
    'zh-TW':
      '綠色可以買。黃色少吃一點。紅色先放回去。我會用白話講為什麼，也可以唸給您聽。',
    en:
      'Green means it is fine to buy. Yellow means go easy on it. Red means put it back. I explain why in plain words, and can read it aloud.',
  },
  how3Title: { 'zh-TW': '第三步：沒網路的時候', en: 'Step 3: When offline' },
  how3Body: {
    'zh-TW':
      '收訊不好也不怕。選「只在本機」時，全部計算都在這台手機上完成，斷網也能用，只是講得比較簡單。',
    en:
      'Bad signal is fine. With "On this device only", every calculation runs on this phone - it works offline, in simpler words.',
  },

  /* ── 通用 ─────────────────────────────────────────────────── */
  back: { 'zh-TW': '返回', en: 'Back' },
  done: { 'zh-TW': '完成', en: 'Done' },
  cancel: { 'zh-TW': '取消', en: 'Cancel' },
  confirm: { 'zh-TW': '確定', en: 'OK' },
};

/**
 * 取一段小程序專屬文字。
 *
 * 找不到鍵時**回傳鍵名本身**（與上游 `t()` 的退路一致）——
 * 這樣漏字會在畫面上立刻看得出來，而不是悄悄變成空白。
 */
export function pick(language: Language, key: keyof typeof DICT): string {
  const entry = DICT[key];
  if (!entry) return String(key);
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
