/**
 * 統計上游圖示的「著色方式」分布 —— 用來決定小程序的圖示渲染策略。
 *
 * 決策背景：lucide 是 inline SVG，每個圖示用 `stroke="currentColor"`
 * 繼承文字顏色。微信小程序**沒有 inline SVG**，只有三條路：
 *   (A) iconfont 字型    → 顏色靠 {@code color}，天生支援 currentColor 語意
 *   (B) <image> + data URI → 每個顏色要一張圖，無法繼承
 *   (C) canvas 現畫       → 太重
 * 所以要先知道「有多少圖示靠 class 傳顏色」，才能判斷 (A) 是否夠用。
 *
 * 執行：node scripts/analyze-icon-colors.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPSTREAM = 'C:/Users/user/Desktop/Labelbuddy AI/labelbuddy-ai (2)/labelbuddy-ai';

const ICONS = [
  'Activity', 'AlertCircle', 'AlertTriangle', 'ArrowLeft', 'ArrowRight', 'Award',
  'BarChart3', 'BookOpen', 'Calendar', 'CalendarRange', 'Camera', 'Check',
  'CheckCheck', 'CheckCircle2', 'CheckSquare', 'ChevronDown', 'ChevronLeft',
  'ChevronRight', 'Clock', 'Cloud', 'Copy', 'Cpu', 'Dumbbell', 'FileImage',
  'FileText', 'Flame', 'Globe', 'GraduationCap', 'HeartPulse', 'Home', 'Info',
  'Languages', 'Layers', 'Lightbulb', 'Loader2', 'Menu', 'MessageCircleQuestion',
  'Mic', 'Plus', 'RefreshCw', 'RotateCcw', 'Server', 'Share2', 'ShieldAlert',
  'ShieldCheck', 'SlidersHorizontal', 'Smartphone', 'Sparkles', 'Square',
  'Target', 'Trash2', 'TrendingUp', 'Trophy', 'Type', 'Users', 'Volume2',
  'VolumeX', 'Wifi', 'WifiOff', 'X', 'XCircle',
];

const files = execSync('find src -name "*.tsx"', { cwd: UPSTREAM })
  .toString()
  .trim()
  .split('\n');

// <Camera ... className="..." />  —— 也吃 <CameraIcon>（App.tsx 用 as 別名）
const tag = new RegExp(
  `<(${ICONS.join('|')})(?:Icon)?\\b[^>]*?className=(?:"([^"]*)"|'([^']*)'|\\{([^}]*)\\})`,
  'g'
);

const colorTally = new Map();
const sizeTally = new Map();
let total = 0;

for (const f of files) {
  const src = fs.readFileSync(path.join(UPSTREAM, f), 'utf8');
  let m;
  while ((m = tag.exec(src))) {
    total += 1;
    const cls = m[2] ?? m[3] ?? m[4] ?? '';
    const colors = (cls.match(/\btext-[^\s"'}]+/g) || []).join(' ') || '(inherits currentColor)';
    const sizes = (cls.match(/\bw-\d+/g) || []).join(' ') || '(no w-*)';
    colorTally.set(colors, (colorTally.get(colors) || 0) + 1);
    sizeTally.set(sizes, (sizeTally.get(sizes) || 0) + 1);
  }
}

console.log(`掃到 ${total} 處圖示使用\n`);
console.log('── 著色（text-* class）分布 ──');
for (const [k, v] of [...colorTally].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${String(v).padStart(3)}  ${k}`);
}
console.log('\n── 尺寸（w-*）分布 ──');
for (const [k, v] of [...sizeTally].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${String(v).padStart(3)}  ${k}`);
}
