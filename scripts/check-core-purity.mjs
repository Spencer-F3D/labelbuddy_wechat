/**
 * 純度檢查：src/lib/** 不得出現任何平台依賴。
 *
 * ── 為什麼這條檢查是整個遷移的安全網 ────────────────────────────────
 *   `src/lib/` 是上游標籤解析與本地判斷引擎的**逐字鏡像**。
 *   它的價值完全建立在「同一份程式碼在網頁、Worker、小程序算出同一個答案」。
 *   一旦有人（包括我）在這裡偷偷加了 `wx.` 或 `localStorage`，
 *   那份能跑在小程序裡的核心就再也無法在 Node 裡跑單元測試，
 *   而「網頁版與小程序版結果一致」這個主張也就無從證明。
 *
 *   ⚠️ 這支腳本必須在 CI 與每次 build 前跑，不能只靠 code review。
 *
 * 檢查項目：
 *   1. `node:*` / `require('fs')` 之類的 Node 內建模組
 *   2. 瀏覽器全域：document / window / navigator / localStorage / sessionStorage
 *   3. 小程序全域：wx.
 *   4. 任何 `import ... from 'tesseract.js'`、`express`、`dotenv`、
 *      `@capacitor/*`、`lucide-react`、`react`
 *
 * 執行：node scripts/check-core-purity.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const LIB = path.join(ROOT, 'src/lib');

/** 逐條規則：名稱 + 正則 + 說明 */
const RULES = [
  {
    id: 'node-builtin',
    re: /\bfrom\s+['"]node:[a-z_/]+['"]|\brequire\(\s*['"]node:[a-z_/]+['"]\s*\)/g,
    why: 'Node 內建模組（node:*）無法在小程序執行',
  },
  {
    id: 'node-builtin-bare',
    re: /\bfrom\s+['"](fs|path|os|crypto|child_process|http|https|stream|util|buffer|url|zlib)['"]/g,
    why: 'Node 內建模組（裸名）無法在小程序執行',
  },
  {
    id: 'dom-document',
    re: /\bdocument\s*\./g,
    why: 'document 只存在於瀏覽器；小程序沒有 DOM',
  },
  {
    id: 'dom-window',
    re: /\bwindow\s*\./g,
    why: 'window 只存在於瀏覽器',
  },
  {
    id: 'dom-navigator',
    re: /\bnavigator\s*\./g,
    why: 'navigator 只存在於瀏覽器',
  },
  {
    id: 'storage-local',
    re: /\blocalStorage\s*\.|\bsessionStorage\s*\./g,
    why: 'localStorage/sessionStorage 在小程序不存在；請走 platform/storage',
  },
  {
    id: 'weapp-api',
    re: /\bwx\s*\.\s*[a-zA-Z]/g,
    why: 'wx.* 是平台 API；核心層必須與平台無關，才測得動、也才能跨端重用',
  },
  {
    id: 'third-party-heavy',
    re: /\bfrom\s+['"](tesseract\.js|express|dotenv|wrangler|react|react-dom|@capacitor[^'"]*|lucide-react|motion)['"]/g,
    why: '重量級／平台專屬套件不得進入核心層',
  },
  {
    id: 'taro-api',
    re: /\bfrom\s+['"]@tarojs\/(taro|components)['"]/g,
    why: '核心層不得依賴 Taro —— 否則就無法在 Node 裡跑測試',
  },
];

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) out.push(p);
  }
  return out;
}

if (!fs.existsSync(LIB)) {
  console.error('[core-purity] 找不到 src/lib/ —— 請先執行 npm run copy:core');
  process.exit(1);
}

const files = walk(LIB);
const violations = [];

for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  const lines = src.split('\n');

  // 先剝掉註解與字串裡的中文說明，避免「註解提到 localStorage」被誤判。
  // 做法：逐行只保留程式碼部分（粗略但足夠 —— 這裡的誤判成本是「多看一眼」，
  //      漏判成本是「核心層被污染卻不知道」，所以寧可寬鬆地剝、嚴格地查）。
  lines.forEach((line, i) => {
    const code = stripComment(line);
    if (!code.trim()) return;

    for (const rule of RULES) {
      rule.re.lastIndex = 0;
      const m = rule.re.exec(code);
      if (m) {
        violations.push({
          file: path.relative(ROOT, file),
          line: i + 1,
          match: m[0],
          rule: rule.id,
          why: rule.why,
          text: line.trim().slice(0, 120),
        });
      }
    }
  });
}

/** 粗略剝掉行內註解；字串內的 // 不處理（這裡沒有那種字串） */
function stripComment(line) {
  const t = line.trim();
  if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return '';
  const idx = line.indexOf('//');
  if (idx < 0) return line;
  // 只有 // 之前沒有引號時才視為註解
  const before = line.slice(0, idx);
  const quotes = (before.match(/['"`]/g) || []).length;
  return quotes % 2 === 0 ? before : line;
}

if (violations.length) {
  console.error(`[core-purity] ✗ 發現 ${violations.length} 處違規：\n`);
  for (const v of violations) {
    console.error(`  ${v.file}:${v.line}  [${v.rule}]  ${v.match}`);
    console.error(`      ${v.why}`);
    console.error(`      → ${v.text}`);
  }
  console.error('\n[core-purity] 核心層必須保持平台無關。請把平台呼叫移到 src/platform/。');
  process.exit(1);
}

console.log(`[core-purity] ✓ ${files.length} 個檔案，零違規。`);
console.log('[core-purity]   src/lib/ 可在 Node、Worker、小程序三端共用。');
