import fs from 'node:fs';
import path from 'node:path';
import type { UserConfigExport } from '@tarojs/cli';

/**
 * Taro 建置設定（webpack5）
 *
 * ── 為什麼是 webpack5 而不是 Vite ────────────────────────────────
 *   weapp-tailwindcss 官方文檔明確寫：Taro Vite「整體穩定性差、已知問題多、
 *   存在樣式連結 bug，不建議新專案使用」。這個專案的整個設計語言都靠
 *   Tailwind class 承載，樣式連結若不可靠，連「紅色警示卡長什麼樣」都無法保證。
 *
 * ── 為什麼 prebundle 關掉 ───────────────────────────────────────
 *   官方文檔同一頁警告：Taro 的 prebundle 容易干擾排錯。這個專案是遷移專案，
 *   一定會遇到「樣式沒生效」的問題，把 prebundle 留著等於多一層雜訊。
 *
 * ── designWidth 375 的意義（不是 750）────────────────────────────
 *   小程序的 rpx 以 750 = 螢幕寬 為基準，而手機螢幕的「CSS 寬度」
 *   剛好是 375。所以 **1 個 CSS px = 2rpx**。
 *
 *   本專案的樣式全部來自源碼的 Tailwind 任意值（`text-[16px]`、
 *   `min-h-[72px]`、`rounded-[12px]`…），那些 px 就是「設計稿 CSS px」。
 *   設 designWidth: 375 → Taro 的 pxtransform 把 1px 轉成 2rpx
 *   → 16px 變成 32rpx → 在 375 寬的螢幕上正好渲染成 16 CSS px。
 *
 *   ⚠️ 設成 750 會讓 1px → 1rpx，於是 16px 只剩 8 CSS px ——
 *      整份設計會縮成一半，而且「看起來只是字小了一點」，很容易漏掉。
 *
 *   這樣做的好處：**不需要 codemod 去改寫任何 px 值**，
 *   源碼的 class 字串可以逐字照搬，視覺比例與網頁版完全相同。
 */
const projectRoot = path.resolve(__dirname, '..');

/** 讀取 .env.local 中的環境變數（不依賴 dotenv），供本機測試注入 DeepSeek API Key。 */
function loadEnvLocal(rootDir: string): Record<string, string> {
  const envPath = path.join(rootDir, '.env.local');
  const out: Record<string, string> = {};
  if (!fs.existsSync(envPath)) return out;
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    out[k] = v;
  }
  return out;
}

const envLocal = loadEnvLocal(projectRoot);
const deepseekApiKey =
  process.env.TARO_APP_DEEPSEEK_API_KEY || envLocal.TARO_APP_DEEPSEEK_API_KEY || '';
const DEFAULT_OCR_PROXY_URL = 'https://labelbuddy-ocr-proxy.labelbuddy-ai.workers.dev';
const ocrProxyUrl =
  process.env.TARO_APP_OCR_PROXY_URL ||
  envLocal.TARO_APP_OCR_PROXY_URL ||
  DEFAULT_OCR_PROXY_URL;
const proxySharedSecret =
  process.env.TARO_APP_PROXY_SECRET || envLocal.TARO_APP_PROXY_SECRET || '';

const config: UserConfigExport = {
  projectName: 'labelbuddy-weapp',
  date: '2026-12-3',
  designWidth: 375,
  deviceRatio: {
    640: 2.34 / 2,
    750: 1,
    375: 2,
    828: 1.81 / 2,
  },
  sourceRoot: 'src',
  outputRoot: process.env.TARO_ENV === 'h5' ? 'dist-h5' : 'dist',
  plugins: [
    // 讓 <div> <span> <p> <h1> 等 HTML 標籤自動映射成 <view>/<text>。
    // 源碼有 277 個 div、219 個 span、153 個 p —— 少了這個 plugin
    // 就得手動改寫每一個，而且改寫過程很容易漏掉 nested 結構。
    '@tarojs/plugin-html',
  ],
  defineConstants: {
    __DEEPSEEK_API_KEY__: JSON.stringify(deepseekApiKey),
    __OCR_PROXY_URL__: JSON.stringify(ocrProxyUrl),
    __PROXY_SHARED_SECRET__: JSON.stringify(proxySharedSecret),
  },
  copy: {
    patterns: [
      { from: 'src/ired/healthkit.wasm', to: 'dist/ired/healthkit.wasm' },
    ],
    options: {},
  },
  framework: 'react',
  compiler: {
    type: 'webpack5',
    prebundle: {
      enable: false,
    },
  },
  cache: {
    enable: false,
  },
  mini: {
    optimizeMainPackage: {
      enable: true,
    },
    postcss: {
      pxtransform: {
        enable: true,
        config: {},
      },
      cssModules: {
        enable: false,
        config: {
          namingPattern: 'module',
          generateScopedName: '[name]__[local]___[hash:base64:5]',
        },
      },
    },
    webpackChain(chain) {
      // weapp-tailwindcss：把 Tailwind 產出的 class 轉成小程序可用的形式
      // （class 名稱轉義、rem→rpx、移除 :active/:hover/:focus 等）
      const { WeappTailwindcss } = require('weapp-tailwindcss/webpack');
      chain.merge({
        plugin: {
          install: {
            plugin: new WeappTailwindcss({
              appType: 'taro',
              cssOptions: {
                // rem → rpx：Tailwind 的間距/圓角全部以 rem 為單位，
                // 而 :root{font-size:20px} 在源碼裡是刻意放大 1.25 倍的
                rem2rpx: true,
              },
              tailwindcssBasedir: projectRoot,
              cssEntries: [path.resolve(projectRoot, 'src/app.css')],
            }),
            args: [],
          },
        },
      });
    },
  },
  h5: {
    publicPath: '/',
    staticDirectory: 'static',
    miniCssExtractPluginOption: {
      ignoreOrder: true,
    },
    /**
     * 關掉 H5 的 pxtransform。
     *
     * 【為什麼】
     *   Taro 在 H5 目標會把 CSS 裡的 px 換成 rem（rootValue 由 designWidth 推得，
     *   這裡是 20），然後靠 `html { font-size }` 把 rem 還原成 px。
     *   問題是它會把我自己寫的 `html { font-size: 20px }` 也一起換成
     *   `html { font-size: 1rem }` —— 自我指涉、等於沒設，於是所有字級
     *   都退回瀏覽器預設的 16px 基準，整份設計會縮成 0.8 倍。
     *
     *   關掉之後 px 就是 px，而這正好是我們要的：
     *   小程序端 16px 設計值 → 32rpx → 375pt 寬螢幕上 = 16 CSS px。
     *   H5 也渲染成 16px，**兩邊像素級一致**，
     *   H5 截圖因此可以當作小程序外觀的可信預覽。
     */
    postcss: {
      pxtransform: {
        enable: false,
        config: {},
      },
    },
    /**
     * H5 也要接同一套 Tailwind 管線。
     *
     * 【為什麼】
     *   `@import 'tailwindcss'` 本身不會展開成 utility 規則 ——
     *   需要有人去掃描 `@source` 指定的檔案並生成對應 CSS。
     *   在小程序目標，這件事由 `weapp-tailwindcss` 的 webpack 外掛做，
     *   但它只掛在 `mini.webpackChain` 上，H5 目標完全沒掛，
     *   於是 H5 產出的 app.css 只有 `@theme` 的變數宣告、
     *   **一條 utility 都沒有**，畫面就是「有結構、沒樣式」的一坨純文字。
     *
     *   把同一支外掛也掛到 H5：一來 H5 才有樣式，
     *   二來 **H5 驗證到的就是小程序實際會用的那份 CSS**，
     *   而不是另一條「看起來像但其實不同」的管線。
     *   （關掉 rem2rpx —— H5 沒有 rpx 單位。）
     */
    webpackChain(chain) {
      const { WeappTailwindcss } = require('weapp-tailwindcss/webpack');
      chain.merge({
        plugin: {
          install: {
            plugin: new WeappTailwindcss({
              appType: 'taro',
              cssOptions: {
                rem2rpx: false,
              },
              tailwindcssBasedir: projectRoot,
              cssEntries: [path.resolve(projectRoot, 'src/app.css')],
            }),
            args: [],
          },
        },
      });
    },
  },
};

module.exports = function (merge: (...args: unknown[]) => UserConfigExport) {
  if (process.env.NODE_ENV === 'development') {
    return merge({}, config, require('./dev'));
  }
  return merge({}, config, require('./prod'));
};
