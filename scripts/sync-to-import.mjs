/**
 * 安全同步編譯產物：將 `dist/` 同步至 `微信導入/`，同時保留 IDE 設定與手工文件。
 *
 * 【為什麼不能直接整包覆蓋】
 *   `微信導入/project.config.json` 已由微信開發者工具改寫為真 AppID（`wx083798eff994c9ec`）
 *   與 `./` 根目錄設定，且存在 `project.private.config.json` 與 `導入說明.txt`。
 *   直接覆蓋會把 AppID 洗回 `touristappid` 並破壞 IDE 狀態。
 *
 * 執行：node scripts/sync-to-import.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const IMPORT_DIR = path.join(ROOT, '微信導入');
const BACKUP_ROOT = path.join(ROOT, '.backup');

/** 永遠不可被 `dist/` 覆蓋或刪除的根目錄檔案 */
const PRESERVED_FILES = new Set([
  'project.config.json',
  'project.private.config.json',
  '導入說明.txt',
  'debug.log',
]);

function walkFiles(baseDir, currentDir = baseDir, out = []) {
  if (!fs.existsSync(currentDir)) return out;
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const abs = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(baseDir, abs, out);
    } else if (entry.isFile()) {
      out.push(path.relative(baseDir, abs).replace(/\\/g, '/'));
    }
  }
  return out;
}

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function formatTimestamp(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-` +
    `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
  );
}

if (!fs.existsSync(DIST_DIR)) {
  console.error('[sync-to-import] 找不到 dist/，請先執行 npx taro build --type weapp');
  process.exit(1);
}

fs.mkdirSync(IMPORT_DIR, { recursive: true });

const existingImportFiles = walkFiles(IMPORT_DIR);
if (existingImportFiles.length > 0) {
  const backupDir = path.join(BACKUP_ROOT, `sync-${formatTimestamp()}`);
  copyDirRecursive(IMPORT_DIR, backupDir);
  console.log(`[sync-to-import] 已備份既有 微信導入/ 至 ${path.relative(ROOT, backupDir)}`);
}

const distFiles = walkFiles(DIST_DIR);
const distSet = new Set(distFiles);

const skipped = [];
const copied = [];
const unchanged = [];
const removed = [];

for (const rel of distFiles) {
  if (PRESERVED_FILES.has(rel)) {
    skipped.push(rel);
    continue;
  }
  const src = path.join(DIST_DIR, rel);
  const dest = path.join(IMPORT_DIR, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });

  const srcBuf = fs.readFileSync(src);
  if (fs.existsSync(dest)) {
    const destBuf = fs.readFileSync(dest);
    if (srcBuf.equals(destBuf)) {
      unchanged.push(rel);
      continue;
    }
  }
  fs.writeFileSync(dest, srcBuf);
  copied.push(rel);
}

for (const rel of existingImportFiles) {
  if (PRESERVED_FILES.has(rel)) continue;
  if (!distSet.has(rel)) {
    const target = path.join(IMPORT_DIR, rel);
    fs.unlinkSync(target);
    removed.push(rel);
  }
}

console.log(`[sync-to-import] 完成：更新/新增 ${copied.length} 檔，未變更 ${unchanged.length} 檔，刪除過時 ${removed.length} 檔，跳過保留 ${skipped.length} 檔`);
if (skipped.length > 0) {
  console.log(`[sync-to-import] 已跳過（保留 IDE/手工檔）：${skipped.join(', ')}`);
}
if (copied.length > 0) {
  console.log(`[sync-to-import] 已寫入：\n  - ${copied.join('\n  - ')}`);
}
if (removed.length > 0) {
  console.log(`[sync-to-import] 已移除：\n  - ${removed.join('\n  - ')}`);
}

const importProjectConfig = path.join(IMPORT_DIR, 'project.config.json');
if (fs.existsSync(importProjectConfig)) {
  try {
    const cfg = JSON.parse(fs.readFileSync(importProjectConfig, 'utf8'));
    console.log(`[sync-to-import] 驗證 微信導入/project.config.json appid = ${cfg.appid}`);
  } catch {
    console.warn('[sync-to-import] ⚠️ 無法解析 微信導入/project.config.json');
  }
}
