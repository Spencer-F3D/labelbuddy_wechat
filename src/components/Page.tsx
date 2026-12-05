/**
 * 頁面外框 —— 小程序的「頁面」必須自己畫出可滾動區與固定底部按鈕。
 *
 * 【為什麼需要這一支，以及它跟上游差在哪】
 *   上游是單頁應用：`<main>` 與 `<footer>` 都由 `App.tsx` 一次畫好，
 *   切分頁只是條件渲染，瀏覽器負責滾動。
 *
 *   小程序每個頁面是獨立的視窗，**沒有共用的佈局層**。
 *   若不統一處理，七個頁面會各寫一份「頂部留白 + 底部安全區」，
 *   而且底部固定按鈕會蓋住最後一段內容（真機上很常見）。
 *
 *   這支元件把三件事收斂到一處：
 *     1. 內容區可滾動、底部預留 `footer` 高度（`pb-[112px]`）。
 *     2. 底部按鈕用 `position: fixed` 釘住，並加 `env(safe-area-inset-bottom)`
 *        避開 iPhone 的 home indicator。
 *     3. 頁面底色與最大寬度（平板/折疊機上不要拉到整螢幕寬）。
 *
 * 【⚠️ 為什麼不用小程序的 tabBar】
 *   上游有 7 個分頁，但其中 5 個在本階段只是骨架。
 *   小程序原生 tabBar 最多 5 項、且圖示必須是**本地圖片檔**（不能用字型圖示），
 *   那會逼我們另外產 7×2 張 PNG。本階段先用頁內導航，
 *   等 7 個分頁都做完再評估是否換成原生 tabBar。
 */

import { View } from '@tarojs/components';
import type { CSSProperties, ReactNode } from 'react';

interface PageProps {
  children: ReactNode;
  /** 底部固定區（通常是主行動按鈕）；不傳則不預留底部空間 */
  footer?: ReactNode;
  /** 額外的內容 class（例如首頁的桌機雙欄 —— 小程序不需要，通常留空） */
  className?: string;
}

export function Page({ children, footer, className }: PageProps) {
  /**
   * ⚠️ 這裡必須給 `{}` 而不是 `undefined`。
   *    `CSSProperties` 不接受 `undefined`（TS2322），而原本的寫法
   *    `footer ? {...} : undefined` 正是型別錯誤的來源。
   *    `null` 也不行 —— 小程序的 style 綁定遇到 null 會直接跳過設定。
   */
  const contentStyle: CSSProperties = footer
    ? { paddingBottom: 'calc(112px + env(safe-area-inset-bottom))' }
    : {};

  return (
    <View className="min-h-screen bg-slate-100 flex flex-col">
      <View
        className={`flex-1 flex flex-col p-[16px] gap-[20px] ${className || ''}`}
        style={contentStyle}
      >
        {children}
      </View>

      {footer ? (
        <View
          className="fixed bottom-0 left-0 right-0 z-30 w-full p-[8px] bg-white border-t-4 border-blue-900"
          style={{
            paddingBottom: 'calc(8px + env(safe-area-inset-bottom))',
            boxShadow: '0 -8px 25px rgba(0,0,0,0.2)',
          }}
        >
          {footer}
        </View>
      ) : null}
    </View>
  );
}

export default Page;
