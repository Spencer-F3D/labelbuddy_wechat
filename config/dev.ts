import type { UserConfigExport } from '@tarojs/cli';

/**
 * 開發環境設定。
 *
 * ⚠️ 這裡刻意**不開** `mini.hot`（HMR）以外的東西：
 *    小程序的熱更新只推 WXML/WXSS/JS，樣式變更偶爾不會即時反映。
 *    開發時若看到「改了 class 但畫面沒變」，先關掉開發者工具的
 *    「代碼自動熱重載」再預覽 —— 這是 weapp-tailwindcss 文檔列的頭號陷阱。
 */
const devConfig: UserConfigExport = {
  logger: {
    quiet: false,
    stats: true,
  },
  mini: {},
  h5: {},
};

module.exports = devConfig;
