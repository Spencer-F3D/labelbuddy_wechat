import type { UserConfigExport } from '@tarojs/cli';

/**
 * 生產環境設定。
 *
 * `ignoreOrder: true` 是必要的：Tailwind 產出的 utility 順序與 Taro 的
 * 樣式注入順序不一致時，webpack 會對「衝突的排序」發出警告並可能改變
 * 最終優先級 —— 而這個專案的紅黃綠結論卡完全依賴 class 覆蓋順序。
 */
const prodConfig: UserConfigExport = {
  mini: {},
  h5: {
    /**
     * 如需分析 H5 包體，安裝 webpack-bundle-analyzer 後開這裡。
     * 小程序端不用這條路徑（包體用 scripts/check-bundle-size.mjs 檢查）。
     */
  },
};

module.exports = prodConfig;
