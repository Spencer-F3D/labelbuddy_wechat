/**
 * 飲食紀錄儲存層 —— 對應上游 `App.tsx:292` 的 `STORAGE_DIET_RECORDS_KEY`
 * 與 `App.tsx:934` 的讀取邏輯。
 *
 * 【為什麼要抽出來】
 *   上游把這兩段寫在 App.tsx 的 `useState` 初始化器與 `setDietRecords` 回呼裡，
 *   兩處都直接呼叫 `localStorage`。小程序沒有 localStorage，
 *   而且把「讀寫 + JSON 解析 + 失敗處理」散在元件裡，
 *   每次要動紀錄格式都得改 UI 檔案。抽成模組後，
 *   `StorageAdapter` 已由 `installWxStorage()` 接到 wx，這裡不需要任何平台分支。
 *
 * 【⚠️ 空陣列是有效資料，不是「沒存過」】
 *   上游有一段很長的註解（App.tsx:941-955）記錄這個 bug：
 *   原本寫 `parsed.length > 0` 判斷「有沒有存過」，
 *   於是使用者按「清除所有資料」→ 存進 `"[]"` → 重新載入判定「沒存過」
 *   → **重新種入 6 筆假紀錄**。使用者回報「清除後再進入仍存在」。
 *   這裡用 `Array.isArray(parsed)` 判斷，空陣列照用。
 *   同時把「首筆示範資料」整個移除 —— 使用者明確要求不要假資料。
 */

import type { DietRecord } from '../lib/src/types';
import { getItem, setItem } from '../lib/src/data/storage';

export const STORAGE_DIET_RECORDS_KEY = 'labelbuddy_diet_records_v1';
export const DEFAULT_RECORD_DEDUPE_WINDOW_MS = 60_000;

/**
 * 判斷新紀錄是否與最新一筆紀錄為短時間內的重複寫入。
 */
export function isDuplicateRecentRecord(
  latest: DietRecord | undefined,
  incoming: DietRecord,
  dedupeWindowMs = DEFAULT_RECORD_DEDUPE_WINDOW_MS,
): boolean {
  if (!latest || dedupeWindowMs <= 0) return false;
  if (latest.foodName.trim() !== incoming.foodName.trim()) return false;
  if (latest.risk_level !== incoming.risk_level) return false;
  if ((latest.warning_title || '').trim() !== (incoming.warning_title || '').trim()) return false;
  return Math.abs(incoming.timestamp - latest.timestamp) <= dedupeWindowMs;
}

/**
 * 讀取全部紀錄（新到舊）。
 *
 * 任何異常都回空陣列 —— 寧可少顯示歷史，也不要讓首頁因為一筆壞資料而白畫面。
 */
export function loadDietRecords(): DietRecord[] {
  try {
    const saved = getItem(STORAGE_DIET_RECORDS_KEY);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    // ⚠️ 不是 `parsed.length > 0` —— 見檔頭說明
    if (Array.isArray(parsed)) return parsed as DietRecord[];
    return [];
  } catch (e) {
    console.warn('[dietRecords] 讀取失敗', e);
    return [];
  }
}

/**
 * 覆寫全部紀錄。
 *
 * 呼叫端負責決定內容（例如新增時自己把新紀錄放到最前面）。
 * 這裡只做序列化與寫入 —— 寫入失敗時仍然回傳成功，
 * 因為 UI 已經先把結果放到 state 了，寫檔失敗只是「重啟後消失」，
 * 不該讓使用者當下看到錯誤（上游也是靜默處理）。
 */
export function saveDietRecords(records: DietRecord[]): void {
  try {
    setItem(STORAGE_DIET_RECORDS_KEY, JSON.stringify(records));
  } catch (e) {
    console.warn('[dietRecords] 儲存失敗', e);
  }
}

/** 新增一筆到最前面並寫檔（含短時內容去重），回傳新陣列。 */
export function prependDietRecord(
  records: DietRecord[],
  record: DietRecord,
  dedupeWindowMs = DEFAULT_RECORD_DEDUPE_WINDOW_MS,
): DietRecord[] {
  if (isDuplicateRecentRecord(records[0], record, dedupeWindowMs)) {
    return records;
  }
  const updated = [record, ...records];
  saveDietRecords(updated);
  return updated;
}
