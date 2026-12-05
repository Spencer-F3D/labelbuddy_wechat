/**
 * 從唯讀源碼複製「純邏輯」模組到本專案。
 *
 * ── 為什麼用「鏡像目錄」而不是攤平 + 改 import ──────────────────────
 *   源碼有兩個根：`src/` 與 `server/`，模組之間用 `../src/types`、
 *   `./labelParser` 這種相對路徑互相引用。
 *   如果把檔案攤平到 `src/core/engine/`，就必須逐條改寫 import
 *   specifier —— 每一次改寫都是一個可能改錯的地方，而且改完就不是
 *   「逐字複製」，未來要和源碼比對 diff 也失去意義。
 *
 *   鏡像的好處：目錄結構一模一樣 → **相對路徑原封不動就能解析**，
 *   檔案內容可以 byte-for-byte 相同。代價只是多一層 `src/lib/src/`，
 *   而那個怪異的層級本身就是在說明「這裡是上游的 src 根」。
 *
 *   `src/lib/src/`  ⊂ 上游 `src/`
 *   `src/lib/server/` ⊂ 上游 `server/`
 *
 * ── 為什麼只挑這幾個模組 ────────────────────────────────────────────
 *   下列每一個都已驗證：沒有 `node:*`、`document`、`window`、
 *   `localStorage` 參照。它們是「標籤文字 → 營養數字 → 紅黃綠結論」
 *   的完整純函式鏈，跑在 Web、Express、Workers、小程序都一樣。
 *
 *   刻意**不複製**（有平台依賴）：
 *     server/core.ts          → node:crypto、dotenv、node:http 型別
 *     server/handlers.ts      → 依賴 core.ts / quizBank
 *     server/ocrLabel.ts      → fs/os/path/tesseract.js
 *     server/fitnessReport.ts → 依賴 core.ts
 *     src/utils/fontScale.ts  → 直接 localStorage
 *     src/utils/ttsSettings.ts→ window.localStorage
 *     src/utils/apiBase.ts    → 相對路徑假設（小程序要絕對 URL）
 *
 *   `src/data/storage.ts` 是**刻意為移植而寫**的儲存抽象層
 *   （`configureStorage()` + 每次呼叫才讀 `globalThis.localStorage`），
 *   本身零硬依賴，所以連同走它的 `learningProgress.ts` 一起收錄。
 *   `src/data/quizBank.ts`（裝置端題庫）與 `server/quizBank.ts`
 *   （KV／檔案版線上題庫）是**兩個不同的東西**，只收前者。
 *
 * 執行：node scripts/copy-core.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const UPSTREAM =
  process.env.LABELBUDDY_UPSTREAM ||
  'C:/Users/user/Desktop/Labelbuddy AI/labelbuddy-ai (2)/labelbuddy-ai';
const DEST = path.join(ROOT, 'src/lib');

/** 相對路徑（對上游根）保持不變 —— 這就是鏡像的全部內容 */
const FILES = [
  // 上游 src/
  'src/types.ts',
  'src/theme.ts',
  'src/i18n/translations.ts',
  'src/data/bilingual.ts',
  'src/data/learnerProfiles.ts',
  'src/data/conditions.ts',
  'src/data/conditionNutrients.ts',
  'src/data/labelKeys.ts',
  'src/data/pickQuizQuestion.ts',
  'src/data/bilingualContent.ts',
  'src/data/analysisModes.ts',
  'src/data/fitnessContent.ts',
  'src/data/educationContent.ts',
  'src/data/educationContentEn.ts',
  // 儲存抽象層 + 走它的進度模組（可換 backend，非硬依賴）
  'src/data/storage.ts',
  'src/data/learningProgress.ts',
  'src/data/quizBank.ts',
  'src/utils/labelLanguage.ts',
  'src/utils/learnFromScan.ts',
  // 上游 server/（純函式引擎）
  'server/numericInput.ts',
  'server/inputLimits.ts',
  'server/conditionAdvice.ts',
  'server/conditionConstraint.ts',
  'server/smartHealthQA.ts',
  'server/localEngineEn.ts',
  'server/smartNutritionAnalyzer.ts',
  'server/labelParser.ts',
  'server/localAnalysis.ts',
  'server/smartIndicatorAnalyzer.ts',
  'server/quizPrompt.ts',
  'server/quizValidate.ts',
];

let copied = 0;
const missing = [];
const changed = [];

for (const rel of FILES) {
  const absFrom = path.join(UPSTREAM, rel);
  if (!fs.existsSync(absFrom)) {
    missing.push(rel);
    continue;
  }
  const raw = fs.readFileSync(absFrom, 'utf8');
  const absTo = path.join(DEST, rel);
  fs.mkdirSync(path.dirname(absTo), { recursive: true });

  // 若目標已存在且內容不同，記錄下來（提示有人動過）
  if (fs.existsSync(absTo)) {
    const prev = fs.readFileSync(absTo, 'utf8');
    if (prev !== raw) changed.push(rel);
  }

  fs.writeFileSync(absTo, raw, 'utf8');
  copied += 1;
}

fs.writeFileSync(
  path.join(DEST, 'README.md'),
  [
    '# src/lib — 上游純邏輯的鏡像副本',
    '',
    '這個目錄由 `scripts/copy-core.mjs` 產生，**請勿手改**。',
    '',
    '目錄結構刻意鏡像上游的兩個根：',
    '',
    '| 這裡 | 上游 |',
    '|---|---|',
    '| `src/lib/src/` | `labelbuddy-ai/src/` |',
    '| `src/lib/server/` | `labelbuddy-ai/server/` |',
    '',
    '因為結構一樣，模組之間的 `../src/types`、`./labelParser` 等相對',
    '路徑**原封不動就能解析**，所以檔案內容與上游 byte-for-byte 相同。',
    '要更新時重跑 `npm run copy:core`，別在這裡直接改 ——',
    '一旦改過就再也無法用 diff 證明「小程序算出來的跟網頁版一樣」。',
    '',
    '只收錄零平台依賴的模組；有 `node:`／DOM 依賴的一律不收（見腳本註解）。',
    '',
  ].join('\n'),
  'utf8'
);

console.log(`[copy-core] 已鏡像 ${copied}/${FILES.length} 個模組 → src/lib/`);
if (changed.length) {
  console.log('[copy-core] 注意：以下檔案在複製前已被修改過（已被上游版本覆蓋）：');
  for (const c of changed) console.log('  - ' + c);
}
if (missing.length) {
  console.error('[copy-core] 找不到上游檔案：');
  for (const m of missing) console.error('  - ' + m);
  process.exit(1);
}
