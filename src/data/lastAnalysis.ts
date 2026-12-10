/**
 * 輕量「最近一次有效分析結果」快取（純資料層，不依賴 @tarojs/taro）。
 *
 * - 用於微信切至背景過久遭系統回收後，重開結果頁時自動恢復最近 24 小時內的分析結果。
 * - 透過 `analysisId` 與 `recordedToDiet` 追蹤存檔狀態，避免冷啟動恢復時重複寫入飲食紀錄。
 */

import type { LabelAnalysisResult } from '../lib/src/types';
import { getItem, removeItem, setItem } from '../lib/src/data/storage';

export const STORAGE_LAST_ANALYSIS_KEY = 'labelbuddy_last_analysis_v1';
export const LAST_ANALYSIS_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_CACHED_OCR_LEN = 4000;

export interface CachedLastAnalysis {
  analysisId: string;
  result: LabelAnalysisResult;
  ocrText: string;
  savedAt: number;
  recordedToDiet: boolean;
}

export function createAnalysisId(now = Date.now()): string {
  return `an-${now}-${Math.random().toString(36).slice(2, 8)}`;
}

export function clearLastAnalysis(): void {
  try {
    removeItem(STORAGE_LAST_ANALYSIS_KEY);
  } catch (e) {
    console.warn('[lastAnalysis] 清除失敗', e);
  }
}

export function loadLastAnalysis(
  now = Date.now(),
  maxAgeMs = LAST_ANALYSIS_MAX_AGE_MS,
): CachedLastAnalysis | null {
  try {
    const raw = getItem(STORAGE_LAST_ANALYSIS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedLastAnalysis> | null;
    if (
      !parsed ||
      typeof parsed.analysisId !== 'string' ||
      !parsed.analysisId.trim() ||
      !parsed.result ||
      typeof parsed.result !== 'object' ||
      typeof parsed.savedAt !== 'number' ||
      !Number.isFinite(parsed.savedAt)
    ) {
      return null;
    }

    if (parsed.result.ocr_failed || parsed.result.photo_issue) {
      return null;
    }

    if (now - parsed.savedAt > maxAgeMs || parsed.savedAt > now + 60_000) {
      clearLastAnalysis();
      return null;
    }

    return {
      analysisId: parsed.analysisId,
      result: parsed.result,
      ocrText: typeof parsed.ocrText === 'string' ? parsed.ocrText : '',
      savedAt: parsed.savedAt,
      recordedToDiet: Boolean(parsed.recordedToDiet),
    };
  } catch (e) {
    console.warn('[lastAnalysis] 讀取失敗', e);
    return null;
  }
}

export function saveLastAnalysis(entry: CachedLastAnalysis): void {
  if (!entry?.result || entry.result.ocr_failed || entry.result.photo_issue) {
    return;
  }
  try {
    const safeEntry: CachedLastAnalysis = {
      analysisId: entry.analysisId,
      result: entry.result,
      ocrText: String(entry.ocrText || '').slice(0, MAX_CACHED_OCR_LEN),
      savedAt: entry.savedAt,
      recordedToDiet: Boolean(entry.recordedToDiet),
    };
    setItem(STORAGE_LAST_ANALYSIS_KEY, JSON.stringify(safeEntry));
  } catch (e) {
    console.warn('[lastAnalysis] 儲存失敗', e);
  }
}

export function markLastAnalysisRecorded(analysisId: string): boolean {
  if (!analysisId) return false;
  const cached = loadLastAnalysis();
  if (!cached || cached.analysisId !== analysisId) return false;
  if (cached.recordedToDiet) return true;
  saveLastAnalysis({
    ...cached,
    recordedToDiet: true,
  });
  return true;
}
