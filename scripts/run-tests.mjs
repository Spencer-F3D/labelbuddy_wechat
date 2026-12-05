/**
 * 以專案既有 esbuild 打包純邏輯測試後交由 Node 內建 `node:test` 執行。
 * 不需安裝 vitest / vite，避免與 Taro 4 的 vite peerOptional 衝突。
 *
 * 執行：npm test
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_FILE = path.join(ROOT, '.tmp', 'core-flows.test.mjs');

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });

await esbuild.build({
  entryPoints: [path.join(ROOT, 'tests', 'core-flows.test.ts')],
  outfile: OUT_FILE,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node18',
  external: ['node:*'],
});

const res = spawnSync(process.execPath, ['--test', OUT_FILE], {
  stdio: 'inherit',
  cwd: ROOT,
});

process.exit(res.status ?? 1);
