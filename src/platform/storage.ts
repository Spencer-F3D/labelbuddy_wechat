/**
 * 微信儲存後端 —— 接上 `configureStorage()`。
 *
 * 【為什麼要有這一支】
 *   上游的 `src/data/storage.ts` 已經把儲存層抽象成 `StorageAdapter`，
 *   註解裡甚至直接給了 wx 版的範例。這一支就是那個範例的完整實作，
 *   在 `app.tsx` 啟動時呼叫一次，之後 `learningProgress.ts`、`quizBank.ts`
 *   等模組就完全不需要改動。
 *
 * 【為什麼要包 try/catch】
 *   `wx.getStorageSync` 在極少數情況（儲存被使用者清除、系統空間不足）
 *   會拋錯。上游 `getItem / setItem` 本身也有 try/catch，但那是「二次防護」；
 *   真正的防護要在這裡做，因為 adapter 是直接被呼叫的。
 */

import { configureStorage, type StorageAdapter } from '../lib/src/data/storage';

/**
 * 透過 globalThis 取得微信全域物件，避免使用 `declare const wx`
 * 在 H5 建置管線中產生裸識別字 `wx;` 導致 ReferenceError。
 */
function getWx(): any {
  return (globalThis as any).wx;
}

/**
 * 把 wx 的 storage API 包成 StorageAdapter。
 *
 * ⚠️ `wx.getStorageSync` 對「不存在的鍵」回**空字串**，不是 null。
 *    這與 Web Storage 的語意不同：Web 回 null。
 *    上游的 `getItem()` 合約是「沒有就回 null」，
 *    所以這裡必須把 '' 轉成 null，否則 `learningProgress` 之類的模組
 *    會拿到 '' 然後 `JSON.parse('')` 拋錯（它們有 try/catch，但會退成預設值，
 *    等於每次啟動都讀不到存檔）。
 */
function wxStorageAdapter(wxApi: any): StorageAdapter {
  const cache = new Map<string, string | null>();
  return {
    getItem(key: string): string | null {
      if (cache.has(key)) {
        return cache.get(key) ?? null;
      }
      try {
        const v = wxApi.getStorageSync(key);
        // 空字串 / undefined / null 一律視為「沒有這個鍵」
        if (v === '' || v === undefined || v === null) {
          cache.set(key, null);
          return null;
        }
        // wx 會原樣回傳當初存進去的型別；本專案一律存字串，
        // 但保險起見仍然轉成字串（物件會被轉成 [object Object]，寧可留下痕跡）
        const normalized = typeof v === 'string' ? v : String(v);
        cache.set(key, normalized);
        return normalized;
      } catch {
        return null;
      }
    },

    setItem(key: string, value: string): void {
      cache.set(key, value);
      try {
        wxApi.setStorageSync(key, value);
      } catch (err) {
        // 容量上限（單一 key 1MB、總量 10MB）：印出來，不要靜默吞掉
        console.warn('[storage] 寫入失敗', key, err);
      }
    },

    removeItem(key: string): void {
      cache.set(key, null);
      try {
        wxApi.removeStorageSync(key);
      } catch {
        /* 刪除失敗不影響流程 */
      }
    },

    keys(): string[] {
      try {
        return wxApi.getStorageInfoSync().keys;
      } catch {
        return [];
      }
    },
  };
}

/**
 * 啟動時呼叫一次。重複呼叫是安全的（只是換掉同一個 adapter）。
 *
 * 【為什麼要先檢查 `typeof wx`】
 *   這支在 `app.tsx` 的**模組頂層**被呼叫（不是元件內），
 *   所以在非小程序環境（H5 建置、Node 測試）求值時若直接碰 `wx`，
 *   會拋 `ReferenceError: wx is not defined` ——
 *   那個錯誤發生在模組求值階段，React 根本還沒開始渲染，
 *   整份 bundle 就中斷了，畫面是全白而且**控制台只有一條 favicon 404**
 *   （錯誤被 webpack 的 defer script 吞掉），極難診斷。實際踩過。
 *
 *   沒有 wx 時退回 web 的 localStorage（存在就用），
 *   兩者都沒有就維持上游預設的記憶體 adapter，功能仍可運作、只是不持久。
 */
export function installWxStorage(): void {
  const wxApi = getWx();
  if (!wxApi || typeof wxApi.getStorageSync !== 'function') {
    return;
  }
  configureStorage(wxStorageAdapter(wxApi));
}
