/**
 * 應用根元件。
 *
 * 【這裡只做三件事】
 *   1. 掛平台 polyfill（儲存、fetch）—— 必須在任何模組用到它們**之前**完成。
 *      這也是為什麼安裝放在檔案頂層（import 之後、元件之前）而不是 `useEffect`：
 *      `AppProvider` 的初始化器會立刻讀存檔，那時 polyfill 必須已經就位。
 *   2. 包上 `AppProvider`（全域狀態）與 `I18nProvider`（語言）。
 *   3. 渲染頁面。
 *
 * 【⚠️ 順序：i18n 在內、App 在外】
 *   `AppProvider` 不依賴翻譯，`I18nProvider` 也不依賴 App 狀態，
 *   但 App 的存檔讀取要先完成，頁面才知道該不該顯示引導頁。
 *   兩者互不依賴，這裡把 App 放外層只是為了讓「ready」先成立。
 */

import { PropsWithChildren } from 'react';
import { installWxStorage } from './platform/storage';
import { installFetch } from './platform/fetch';
import { AppProvider } from './store/AppStore';
import { I18nProvider } from './platform/i18n';
import './iconfont/iconfont.wxss';
import './app.css';

// ⚠️ 必須在元件渲染之前執行。放在檔案頂層即可（import 會先於 render）。
installWxStorage();
installFetch();

function App({ children }: PropsWithChildren) {
  return (
    <AppProvider>
      <I18nProvider>{children}</I18nProvider>
    </AppProvider>
  );
}

export default App;
