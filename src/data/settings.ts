/**
 * 使用者設定儲存層 —— 對應上游 `App.tsx:275-375` 那一組 `STORAGE_*` 常數與讀取邏輯。
 *
 * 【為什麼要集中一處】
 *   上游把 9 個儲存鍵、它們的解析、舊版遷移、以及「預設值該是什麼」
 *   全部散在 App.tsx 的 `useState` 初始化器裡（行 275–400、700–800）。
 *   那在一個 4760 行的檔案裡是很難維護的，而且每一段都要自己 try/catch。
 *   搬到這裡之後，UI 只要 `loadSettings()` / `saveSettings()`。
 *
 * 【⚠️ 所有鍵都必須以 `labelbuddy` 開頭】
 *   「清除所有資料」是**前綴掃描**（`k.startsWith('labelbuddy')`），
 *   不是寫死清單。漏了前綴的鍵會被留下來，使用者會覺得「清不乾淨」。
 */

import type { AnalysisMode, LearnerProfileId } from '../lib/src/types';
import { getItem, setItem, removeItem } from '../lib/src/data/storage';

export const STORAGE_CONDITIONS_KEY = 'labelbuddy_selected_conditions';
export const STORAGE_CUSTOM_CONDITION_KEY = 'labelbuddy_custom_condition_v1';
export const STORAGE_PROFILE_KEY = 'labelbuddy_learner_profile_v1';
export const STORAGE_ANALYSIS_MODE_KEY = 'labelbuddy_analysis_mode_v1';
export const STORAGE_ONBOARDED_KEY = 'labelbuddy_onboarded_v1';
export const STORAGE_FONT_SIZE_KEY = 'labelbuddy_font_size_v1';
export const STORAGE_VOICE_VOLUME_KEY = 'labelbuddy_voice_volume_v1';
export const DEFAULT_VOICE_VOLUME = 100;
/** 舊版（只有雲端同意書時的）鍵，僅用於遷移，不再寫入 */
export const STORAGE_CLOUD_CONSENT_KEY = 'labelbuddy_cloud_consent_v1';

export type FontSizeOption = 'small' | 'normal' | 'large';

export interface AppSettings {
  selectedConditions: string[];
  customCondition: string;
  profileId: LearnerProfileId | null;
  analysisMode: AnalysisMode;
  onboarded: boolean;
  fontSize: FontSizeOption;
  voiceVolume: number;
}

/** 讀取分析模式，並處理舊版資料的遷移。 */
export function loadAnalysisMode(): AnalysisMode {
  try {
    const stored = getItem(STORAGE_ANALYSIS_MODE_KEY);
    if (stored === 'cloud_image' || stored === 'cloud_text' || stored === 'local_only') {
      return stored;
    }
    /**
     * 舊版遷移：有舊鍵就沿用當時的選擇。
     *
     * 【為什麼不能直接蓋成新預設】
     *   已經用過 App 的人，舊的 `labelbuddy_cloud_consent_v1` 記錄了
     *   他當時的選擇。直接蓋成 `cloud_image` 等於**偷偷把「不同意上傳」的人
     *   改成「照片會上傳」** —— 那是嚴重的隱私問題，不是方便問題。
     */
    const legacy = getItem(STORAGE_CLOUD_CONSENT_KEY);
    if (legacy !== null) {
      return legacy === 'true' ? 'cloud_text' : 'local_only';
    }
    /**
     * ⚠️ 這裡原本回 `cloud_image`，是一個**會直接失敗**的預設值。
     *    小程序的後端（`server/worker.ts:70`）對 `cloud_image` 一律回
     *    400 `OCR_NOT_AVAILABLE` —— 也就是說，只要走到這一行，
     *    使用者第一次按「開始分析」就必定拿到錯誤訊息，
     *    而且他從頭到尾沒做錯任何事。
     *
     *    引導頁的預設早就是 `cloud_text`（`onboarding/index.tsx:75`），
     *    設定頁的使用者也只能在 `cloud_text` / `local_only` 之間選，
     *    `cloud_image` 根本不存在任何介面入口。所以這裡回
     *    `cloud_text` 才是與實際可用功能一致的預設，也才是
     *    「使用者一路按預設值走完引導」時真正會得到的值。
     *
     *    什麼情況會走到這裡：使用者清過儲存、或儲存被系統回收，
     *    但 `onboarded` 旗標仍為 true（例如只清了部分鍵）。
     */
    return 'cloud_text';
  } catch {
    return 'local_only';
  }
}

/** 讀取慢性病勾選。預設**什麼也不勾** —— 見下方說明。 */
function loadSelectedConditions(): string[] {
  try {
    const saved = getItem(STORAGE_CONDITIONS_KEY);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    if (Array.isArray(parsed)) return parsed as string[];
    return [];
  } catch {
    return [];
  }
}

/**
 * 讀取身分。
 *
 * ⚠️ 回 `null` 代表「還沒選」——與「選了但選到預設值」不同。
 *    引導頁要依這個值判斷是否需要強制使用者選一次。
 */
function loadProfileId(): LearnerProfileId | null {
  try {
    const raw = getItem(STORAGE_PROFILE_KEY);
    return (raw as LearnerProfileId) || null;
  } catch {
    return null;
  }
}

export function defaultFontSizeForProfile(profileId?: string | null): FontSizeOption {
  return profileId === 'senior' ? 'large' : 'normal';
}

export function loadFontSize(profileId?: LearnerProfileId | null): FontSizeOption {
  try {
    const raw = getItem(STORAGE_FONT_SIZE_KEY);
    if (raw === 'small' || raw === 'normal' || raw === 'large') return raw;
    return defaultFontSizeForProfile(profileId ?? loadProfileId());
  } catch {
    return defaultFontSizeForProfile(profileId);
  }
}

export function clampVoiceVolume(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return DEFAULT_VOICE_VOLUME;
  return Math.min(100, Math.max(0, Math.round(n)));
}

export function loadVoiceVolume(): number {
  try {
    const raw = getItem(STORAGE_VOICE_VOLUME_KEY);
    if (raw === null || raw === '') return DEFAULT_VOICE_VOLUME;
    return clampVoiceVolume(Number(raw));
  } catch {
    return DEFAULT_VOICE_VOLUME;
  }
}

export function saveVoiceVolume(volume: number): void {
  setItem(STORAGE_VOICE_VOLUME_KEY, String(clampVoiceVolume(volume)));
}

export function loadSettings(): AppSettings {
  const profileId = loadProfileId();
  return {
    selectedConditions: loadSelectedConditions(),
    customCondition: getItem(STORAGE_CUSTOM_CONDITION_KEY) ?? '',
    profileId,
    analysisMode: loadAnalysisMode(),
    onboarded: getItem(STORAGE_ONBOARDED_KEY) === 'true',
    fontSize: loadFontSize(profileId),
    voiceVolume: loadVoiceVolume(),
  };
}

export function saveSelectedConditions(conditions: string[]): void {
  setItem(STORAGE_CONDITIONS_KEY, JSON.stringify(conditions));
}

export function saveCustomCondition(text: string): void {
  setItem(STORAGE_CUSTOM_CONDITION_KEY, text);
}

export function saveProfileId(id: LearnerProfileId): void {
  setItem(STORAGE_PROFILE_KEY, id);
}

export function saveAnalysisMode(mode: AnalysisMode): void {
  setItem(STORAGE_ANALYSIS_MODE_KEY, mode);
}

export function saveOnboarded(): void {
  setItem(STORAGE_ONBOARDED_KEY, 'true');
}

export function saveFontSize(size: FontSizeOption): void {
  setItem(STORAGE_FONT_SIZE_KEY, size);
}

/** 清除所有 `labelbuddy` 開頭的鍵 —— 對應「清除所有資料」。 */
export function clearAllAppData(keys: string[]): void {
  for (const k of keys) {
    if (k.startsWith('labelbuddy')) removeItem(k);
  }
}
