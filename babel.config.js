/**
 * babel-preset-taro 設定。
 *
 * `framework: 'react'` + 自動 runtime：源碼 277 個 div 等 JSX 不需要
 * `import React`（上游本來就沒 import），所以必須用 automatic runtime，
 * 否則每個檔都會炸 `React is not defined`。
 */
module.exports = {
  presets: [
    [
      'taro',
      {
        framework: 'react',
        ts: true,
        compiler: 'webpack5',
        reactJsxRuntime: 'automatic',
      },
    ],
  ],
};
