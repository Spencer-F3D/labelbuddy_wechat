/**
 * 掃描上游所有 .tsx，抽出實際被 import 的 lucide 圖示名稱。
 *
 * 為什麼要「掃描」而不是抄一份清單：
 *   清單會過期。上游多 import 一個圖示、或改名，手抄的清單不會報錯，
 *   只會在畫面上留下一個空白方塊 —— 而且要等到有人剛好看到那一頁才會發現。
 *   直接解析 import 語句，缺哪個就建置失敗。
 *
 * 輸出：`src/iconfont/glyphs.json`（名稱 → glyph 索引），
 *       再由 `scripts/build-iconfont.mjs` 產生實際字型與 CSS。
 *
 * 執行：node scripts/extract-icons.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const UPSTREAM =
  process.env.LABELBUDDY_UPSTREAM ||
  'C:/Users/user/Desktop/Labelbuddy AI/labelbuddy-ai (2)/labelbuddy-ai';

/** 遞迴找 .tsx / .ts */
function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(abs, out);
    } else if (/\.(tsx|ts)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      out.push(abs);
    }
  }
  return out;
}

/**
 * 解析 `import { A, B as C } from 'lucide-react'`。
 * 只取「原始名稱」（A），因為 as 只是本地別名，字型裡存的是 A。
 *
 * ⚠️ 必須先剝註解，否則：
 *   1. `// 說明文字` 會被逗號切開當成圖示名稱；
 *   2. 用 `[\s\S]*?` 跨語句匹配時，前一個 `import { useState } from 'react'`
 *      會被一起吞進來（實際踩過：SettingsSection 被抓出 useId/useState）。
 * 剝完註解後用 `[^}]*` 就足夠且不會跨界。
 */
function parseLucideImports(source) {
  const cleaned = source
    // 區塊註解（非貪婪，含換行）
    .replace(/\/\*[\s\S]*?\*\//g, '')
    // 行註解：只在「前面不是冒號」時才算，避免吃掉 https://
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');

  const names = new Set();
  const re = /import\s*\{([^}]*)\}\s*from\s*['"]lucide-react['"]/g;
  let m;
  while ((m = re.exec(cleaned))) {
    for (const raw of m[1].split(',')) {
      const part = raw.trim();
      if (!part) continue;
      const aliased = part.match(/^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/);
      if (aliased) {
        names.add(aliased[1]);
      } else if (/^[A-Za-z_$][\w$]*$/.test(part)) {
        names.add(part);
      }
    }
  }
  return names;
}

const files = walk(path.join(UPSTREAM, 'src'));
const all = new Set();
const perFile = new Map();

for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  if (!src.includes('lucide-react')) continue;
  const names = parseLucideImports(src);
  if (names.size) {
    perFile.set(path.relative(UPSTREAM, f).replace(/\\/g, '/'), [...names].sort());
    for (const n of names) all.add(n);
  }
}

const sorted = [...all].sort();

const outDir = path.join(ROOT, 'src/iconfont');
fs.mkdirSync(outDir, { recursive: true });

/*
 * 碼位「不在這裡」配置 —— 由 scripts/subset-iconfont.py 從
 * lucide 官方字型（lucide-static，版本與 lucide-react 鎖死一致）解析出來寫回。
 *
 * 【為什麼不自己發碼位】
 *   原本的做法是從 U+E001 起照字母序發號碼，再用 svgtofont 把 SVG 輪廓化成字型。
 *   但 lucide 的 SVG 是 `fill="none" stroke="currentColor"` 的描邊圖形，
 *   svgtofont 不會把 stroke 轉成 fill —— 產出的每個 glyph 都是空白的。
 *   改用官方 lucide.ttf（已是填色化輪廓）再裁剪，視覺與網頁版逐像素一致，
 *   也不必信任任何 SVG→字型的轉換。
 *
 * 名稱 → lucide 字型 glyph 名稱的對照表。
 *   lucide 0.546 之後把一批圖示改名，但 lucide-react 仍保留舊別名
 *   （Home → 實際檔案 house、Trash2 → trash-2）。字型用的是「新名字」，
 *   所以這裡必須把舊別名翻回新名字，否則裁字型時找不到 glyph。
 */
const LUCIDE_RENAMES = {
  AlertCircle: 'circle-alert',
  AlertTriangle: 'triangle-alert',
  BarChart3: 'chart-column',
  CheckCircle2: 'circle-check-big',
  CheckSquare: 'square-check',
  Home: 'house',
  Loader2: 'loader-circle',
  MessageCircleQuestion: 'message-circle-question-mark',
  XCircle: 'circle-x',
};

/** PascalCase → kebab-case（lucide 的檔名／class 名規則） */
function toKebab(name) {
  return name
    .replace(/([a-zA-Z])([0-9])/g, '$1-$2')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .toLowerCase();
}

const FONT_FAMILY = 'labelbuddy-icons';

const glyphs = {};
for (const name of sorted) {
  glyphs[name] = {
    // 給人看的 kebab 名（class 用），例如 Trash2 → trash-2
    css: toKebab(name),
    // lucide 字型裡的 glyph 名，由 subset-iconfont.py 用來查碼位
    lucide: LUCIDE_RENAMES[name] ?? toKebab(name),
  };
}

const payload = {
  _comment:
    '由 scripts/extract-icons.mjs 產生，請勿手改。碼位由 scripts/subset-iconfont.py 補上。',
  fontFamily: FONT_FAMILY,
  total: sorted.length,
  glyphs,
  // 供人工核對：哪個檔案用了哪些圖示
  perFile: Object.fromEntries(perFile),
};

fs.writeFileSync(path.join(outDir, 'glyphs.json'), JSON.stringify(payload, null, 2) + '\n', 'utf8');

console.log(`[extract-icons] 掃到 ${files.length} 個檔案，其中 ${perFile.size} 個用到 lucide`);
console.log(`[extract-icons] 去重後 ${sorted.length} 個圖示 → src/iconfont/glyphs.json`);
for (const [file, names] of perFile) {
  console.log(`  ${file}: ${names.join(', ')}`);
}
