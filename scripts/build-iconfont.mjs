/**
 * 由已裁剪的字型產生 WXSS 與 React 元件。
 *
 * ── 為什麼一定要字型，不能用 SVG ────────────────────────────────
 *   微信小程序沒有 inline SVG。`<image src="...svg">` 雖然能吃 SVG，
 *   但它是「外部圖檔」——**無法繼承 currentColor**，
 *   每個顏色得各存一份。實測上游有 152 處圖示，其中 81 處靠
 *   class 的 `text-*` 決定顏色（含動態色票 TONES 的 5 種角色）。
 *   字型則天生吃 CSS `color`，一份字型就涵蓋所有顏色。
 *
 * ── 字型哪來的 ───────────────────────────────────────────────
 *   lucide-static@0.546.0 的官方 `font/lucide.ttf`（與 lucide-react
 *   0.546.0 版本鎖死一致），再由 scripts/subset-iconfont.py 裁成
 *   只有本專案用到的 61 個 glyph（733 KB → 21.9 KB）。
 *
 *   不用 svgtofont 自己輪廓化的原因：lucide 的 SVG 是
 *   `fill="none" stroke="currentColor"` 描邊圖形，svgtofont 不會把
 *   stroke 轉成 fill，產出的 glyph 全是空白。
 *
 * ── 產出 ─────────────────────────────────────────────────────
 *   src/iconfont/iconfont.wxss   @font-face（base64 內嵌）+ 每個圖示的 class
 *   src/components/Icon.tsx      對應 lucide 名稱的 React 元件
 *
 * 前置：
 *   node scripts/extract-icons.mjs                       (抽名稱)
 *   uv run --with fonttools --python 3.12 scripts/subset-iconfont.py  (裁字型+寫碼位)
 *
 * 執行：node scripts/build-iconfont.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const FONT_DIR = path.join(ROOT, 'src/iconfont');
const TTF_PATH = path.join(FONT_DIR, 'labelbuddy-icons.ttf');

const glyphsJson = JSON.parse(fs.readFileSync(path.join(FONT_DIR, 'glyphs.json'), 'utf8'));
const entries = Object.entries(glyphsJson.glyphs);

const unresolved = entries.filter(([, meta]) => typeof meta.codepoint !== 'number');
if (unresolved.length) {
  console.error('[build-iconfont] 以下圖示還沒有碼位，先跑 scripts/subset-iconfont.py：');
  for (const [name] of unresolved) console.error('  - ' + name);
  process.exit(1);
}

/* ────────────────────────────────────────────────────────────────
 * 一、WXSS
 *
 * 【為什麼內嵌 base64 而不是放 .ttf 檔案用相對路徑】
 *   小程序載入本地字型只能用 https 或 base64；
 *   `url('./x.ttf')` 在真機上不會生效（開發工具可能看起來正常，真機失敗）。
 *   21.9 KB 的 TTF base64 後約 29 KB，主包 2 MB 完全吃得下，
 *   而且零網路請求、離線可用。
 * ──────────────────────────────────────────────────────────────── */

const ttfBase64 = fs.readFileSync(TTF_PATH).toString('base64');

const lines = [];
lines.push('/* 由 scripts/build-iconfont.mjs 產生，請勿手改。 */');
lines.push('@font-face {');
lines.push("  font-family: 'labelbuddy-icons';");
lines.push(
  `  src: url('data:font/truetype;charset=utf-8;base64,${ttfBase64}') format('truetype');`,
);
lines.push('  font-weight: normal;');
lines.push('  font-style: normal;');
lines.push('  font-display: block;');
lines.push('}');
lines.push('');
lines.push('.lb-icon {');
lines.push("  font-family: 'labelbuddy-icons' !important;");
lines.push('  font-style: normal;');
lines.push('  font-weight: normal;');
lines.push('  line-height: 1;');
lines.push('  display: inline-block;');
lines.push('  vertical-align: middle;');
lines.push('  -webkit-font-smoothing: antialiased;');
lines.push('  -moz-osx-font-smoothing: grayscale;');
lines.push('}');
lines.push('');
for (const [, meta] of entries) {
  lines.push(`.lb-icon-${meta.css}::before { content: '\\${meta.hex}'; }`);
}

const wxss = lines.join('\n') + '\n';
fs.writeFileSync(path.join(FONT_DIR, 'iconfont.wxss'), wxss, 'utf8');
console.log(
  `[build-iconfont] src/iconfont/iconfont.wxss（${(Buffer.byteLength(wxss) / 1024).toFixed(1)} KB，` +
    `含 ${entries.length} 個圖示與 base64 字型）`,
);

/* ────────────────────────────────────────────────────────────────
 * 二、React 元件
 *
 * 介面刻意對齊 lucide：<Icon name="camera" className="w-6 h-6 text-slate-700" />
 * 這樣從 App.tsx 搬過來的 <Camera className="..." /> 只換標籤、class 原封不動，
 * 而 class 本來就是 Tailwind 尺寸/顏色的唯一來源。
 * ──────────────────────────────────────────────────────────────── */

const cssNames = entries.map(([, meta]) => meta.css).sort();
const union = cssNames.map((n) => `  | '${n}'`).join('\n');

const tsx = `/**
 * 圖示元件 —— lucide-react 在小程序上的替代品。
 *
 * ⚠️ 本檔由 scripts/build-iconfont.mjs 產生，請勿手改。
 *
 * 【為什麼是 <Text> 而不是 <Image>】
 *   小程序的 \`<Image src="x.svg">\` 把 SVG 當外部圖檔，無法繼承 currentColor，
 *   於是每個顏色都要各存一份；而字型用 CSS \`color\` 直接上色，
 *   連 theme.ts 的動態色票（TONES 的 solid/text）都能直接餵進來。
 *
 * 【為什麼是 size 而不是 w-6 h-6】
 *   ⚠️ 這是最容易踩的坑：**字型圖示的大小由 font-size 決定，不是 width/height**。
 *   <Text> 是行內方塊，給它 width:24px;height:24px 並不會讓裡面的字形變大，
 *   字形仍然用繼承來的字級渲染 —— 結果就是所有圖示看起來一樣大，
 *   上游精心區分的 22/24/26/28/40/44/48px 全部失效。
 *   所以這個元件把 size 直接寫進 font-size（並同步 width/height，
 *   讓 flex 佈局量到的盒子與字形一致，不會出現基線錯位）。
 *
 *   size 的單位是**上游的 CSS px**（與 designWidth:375 一致，1px = 2rpx），
 *   所以上游寫 \`w-[44px] h-[44px]\` 的地方，這裡就是 \`size={44}\`。
 *   Tailwind 的 \`w-6\` = 24px、\`w-5\` = 20px、\`w-4\` = 16px、\`w-7\` = 28px、\`w-3\` = 12px。
 *
 * 【className 現在只負責顏色與排版】
 *   顏色（text-slate-700 / text-white…）靠 CSS color 繼承，完全照舊；
 *   但尺寸請走 size —— 混在 className 裡的 w-xxx / h-xxx 會被忽略（不會報錯，但無效）。
 */

import { Text } from '@tarojs/components';
import type { CSSProperties } from 'react';

/** 所有可用圖示（kebab-case，與上游 lucide 名稱一一對應） */
export type IconName =
${union};

export interface IconProps {
  name: IconName;
  /** 邊長，單位是 CSS px（1px = 2rpx）。預設 24 —— lucide-react 的預設值。 */
  size?: number;
  /** 只放顏色與排版 class（text-slate-700、shrink-0…）；不要放 w-xxx 或 h-xxx */
  className?: string;
  /** 需要無障礙標籤時使用；純裝飾請留空 */
  label?: string;
  style?: CSSProperties;
}

export function Icon({ name, size = 24, className, label, style }: IconProps) {
  /**
   * 為什麼乘 2：本專案 designWidth 是 375，換算後 1 CSS px = 2rpx。
   * 這裡算的是「CSS px」，寫進 style 的字面值必須先轉成 rpx，
   * 否則在 375 寬的機器上圖示會只有一半大小。
   */
  const rpx = size * 2;
  const box: CSSProperties = {
    fontSize: \`\${rpx}rpx\`,
    width: \`\${rpx}rpx\`,
    height: \`\${rpx}rpx\`,
    ...style,
  };

  return (
    <Text
      className={\`lb-icon lb-icon-\${name}\${className ? ' ' + className : ''}\`}
      style={box}
      aria-hidden={label ? undefined : true}
      aria-label={label}
    />
  );
}

export default Icon;
`;

fs.mkdirSync(path.join(ROOT, 'src/components'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'src/components/Icon.tsx'), tsx, 'utf8');
console.log('[build-iconfont] src/components/Icon.tsx');
console.log(`[build-iconfont] 可用圖示 ${entries.length} 個`);
