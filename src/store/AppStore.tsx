/**
 * 全域應用狀態 —— 設定、飲食紀錄、目前分析結果。
 *
 * 【為什麼要有這一層】
 *   上游把 32 個 `useState` 全放在 `App.tsx` 裡，因為整個 App 只有一個頁面
 *   （`activeTab` 切換只是條件渲染）。小程序是**多頁面**架構，
 *   每次 `navigateTo` 都是一個新頁面實例，`useState` 不會跟著走。
 *
 *   所以狀態必須提到 App 層的 Context，頁面只讀寫它。
 *   放在 `app.tsx` 的 Provider 在小程序裡是真正的全域單例 ——
 *   頁面 push/pop 都不會重建它。
 *
 * 【⚠️ 為什麼不用全域變數 + 事件匯流排】
 *   那樣做的話，狀態改變不會觸發重繪，得自己寫訂閱機制。
 *   Context 已經解決了，而且與上游的 i18n 寫法一致，維護成本最低。
 */

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { AnalysisMode, DietRecord, LabelAnalysisResult, LearnerProfileId } from '../lib/src/types';
import {
  DEFAULT_PROFILE_ID,
  isValidProfileId,
} from '../lib/src/data/learnerProfiles';
import {
  DEFAULT_VOICE_VOLUME,
  STORAGE_ANALYSIS_MODE_KEY,
  STORAGE_CLOUD_CONSENT_KEY,
  STORAGE_CONDITIONS_KEY,
  STORAGE_CUSTOM_CONDITION_KEY,
  STORAGE_FONT_SIZE_KEY,
  STORAGE_ONBOARDED_KEY,
  STORAGE_PROFILE_KEY,
  STORAGE_VOICE_VOLUME_KEY,
  clampVoiceVolume,
  clearAllAppData,
  defaultFontSizeForProfile,
  loadSettings,
  saveAnalysisMode,
  saveCustomCondition,
  saveFontSize,
  saveOnboarded,
  saveProfileId,
  saveSelectedConditions,
  saveVoiceVolume,
  type AppSettings,
  type FontSizeOption,
} from '../data/settings';
import { setActiveSpeechVolume } from '../services/tts';
import { getItem } from '../lib/src/data/storage';
import { STORAGE_DIET_RECORDS_KEY, loadDietRecords, prependDietRecord } from '../data/dietRecords';
import { LEARNING_PROGRESS_KEY } from '../lib/src/data/learningProgress';
import {
  clearHealthRecords,
  clearPairedBleDevices,
  STORAGE_HEALTH_RECORDS_KEY,
} from '../services/healthKit';
import {
  STORAGE_FAVORITES_KEY,
  loadFavorites,
  removeFavoriteItem,
  upsertFavorite,
  type FavoriteFood,
} from '../data/favorites';
import {
  STORAGE_LAST_ANALYSIS_KEY,
  clearLastAnalysis,
  createAnalysisId,
  loadLastAnalysis,
  markLastAnalysisRecorded as persistLastAnalysisRecorded,
  saveLastAnalysis,
} from '../data/lastAnalysis';

export const ALL_APP_STORAGE_KEYS: readonly string[] = [
  STORAGE_CONDITIONS_KEY,
  STORAGE_CUSTOM_CONDITION_KEY,
  STORAGE_PROFILE_KEY,
  STORAGE_ANALYSIS_MODE_KEY,
  STORAGE_ONBOARDED_KEY,
  STORAGE_CLOUD_CONSENT_KEY,
  STORAGE_DIET_RECORDS_KEY,
  STORAGE_FONT_SIZE_KEY,
  STORAGE_VOICE_VOLUME_KEY,
  STORAGE_HEALTH_RECORDS_KEY,
  // 保留清除舊版遺留條碼快取鍵，確保「清除所有資料」仍可清空歷史殘留
  'labelbuddy_barcode_cache_v1',
  STORAGE_FAVORITES_KEY,
  STORAGE_LAST_ANALYSIS_KEY,
  LEARNING_PROGRESS_KEY,
  'labelbuddy_fitness_v1',
];

export function clearAllStoredAppData(): void {
  clearAllAppData([...ALL_APP_STORAGE_KEYS]);
  clearHealthRecords();
  clearPairedBleDevices();
}

interface AppState {
  /** 是否已完成初始化（讀完存檔） */
  ready: boolean;
  settings: AppSettings;

  /** 最近一次分析結果，供結果頁使用（含 24 小時輕量快取恢復） */
  lastResult: LabelAnalysisResult | null;
  /** 最近一次分析所用的標籤原文（取品名、判定標籤語言要用） */
  lastOcrText: string;
  /** 最近一次分析識別碼（用於防止實例重用漏存與恢復重存） */
  lastAnalysisId: string | null;
  /** 本次分析是否已寫入飲食紀錄 */
  lastResultRecorded: boolean;

  dietRecords: DietRecord[];
  favorites: FavoriteFood[];

  setConditions: (ids: string[]) => void;
  setCustomCondition: (text: string) => void;
  setProfileId: (id: string) => void;
  setAnalysisMode: (mode: AnalysisMode) => void;
  setFontSize: (size: FontSizeOption) => void;
  setVoiceVolume: (volume: number) => void;
  completeOnboarding: (payload: {
    profileId: string;
    analysisMode: AnalysisMode;
    conditionIds: string[];
    customCondition: string;
  }) => void;

  setLastAnalysis: (result: LabelAnalysisResult, ocrText: string) => void;
  markLastResultRecorded: (analysisId: string) => void;
  addDietRecord: (record: DietRecord) => void;
  reloadRecords: () => void;
  /** 僅清空飲食紀錄，保留使用者身分、病症設定與引導狀態。 */
  clearDietRecords: () => void;
  addFavorite: (item: FavoriteFood) => void;
  removeFavorite: (idOrFingerprint: string) => void;
  clearFavorites: () => void;

  /**
   * 清空**所有** labelbuddy 資料（設定、紀錄、已勾病症、完成引導標記）。
   *
   * ⚠️ 清完之後 `onboarded` 會變回 false，下次啟動會重新走引導流程 ——
   *    這是刻意的：使用者按「清除所有資料」的意思是「把這個 App 當成
   *    從沒用過」，半清不清（留著病症設定但刪掉紀錄）反而更令人困惑。
   */
  clearAllData: () => void;
}

const AppContext = createContext<AppState | null>(null);

interface InitialStoreState {
  settings: AppSettings;
  dietRecords: DietRecord[];
  favorites: FavoriteFood[];
  lastResult: LabelAnalysisResult | null;
  lastOcrText: string;
  lastAnalysisId: string | null;
  lastResultRecorded: boolean;
}

function loadInitialStoreState(): InitialStoreState {
  const cached = loadLastAnalysis();
  return {
    settings: loadSettings(),
    dietRecords: loadDietRecords(),
    favorites: loadFavorites(),
    lastResult: cached ? cached.result : null,
    lastOcrText: cached ? cached.ocrText : '',
    lastAnalysisId: cached ? cached.analysisId : null,
    lastResultRecorded: cached ? Boolean(cached.recordedToDiet) : false,
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  /**
   * 一次性同步惰性初始化（配合 `storage.ts` 記憶體讀透快取）：
   * 避免 `ready = false` 造成首屏先渲染載入畫面再整棵樹二次重繪。
   */
  const [initial] = useState<InitialStoreState>(loadInitialStoreState);
  const ready = true;
  const [settings, setSettings] = useState<AppSettings>(initial.settings);
  const [dietRecords, setDietRecords] = useState<DietRecord[]>(initial.dietRecords);
  const [favorites, setFavorites] = useState<FavoriteFood[]>(initial.favorites);
  const [lastResult, setLastResult] = useState<LabelAnalysisResult | null>(initial.lastResult);
  const [lastOcrText, setLastOcrText] = useState(initial.lastOcrText);
  const [lastAnalysisId, setLastAnalysisId] = useState<string | null>(initial.lastAnalysisId);
  const [lastResultRecorded, setLastResultRecorded] = useState(initial.lastResultRecorded);
  const lastAnalysisIdRef = useRef<string | null>(initial.lastAnalysisId);

  const setConditions = useCallback((ids: string[]) => {
    setSettings((prev) => ({ ...prev, selectedConditions: ids }));
    saveSelectedConditions(ids);
  }, []);

  const setCustomCondition = useCallback((text: string) => {
    setSettings((prev) => ({ ...prev, customCondition: text }));
    saveCustomCondition(text);
  }, []);

  /**
   * ⚠️ 原本寫 `saveProfileId(id as AppSettings['profileId'])`，
   *    但 `AppSettings['profileId']` 是 `LearnerProfileId | null`，
   *    而 `saveProfileId()` 的參數是 `LearnerProfileId`（不接受 null）——
   *    `tsc` 報 TS2345。這裡用上游的 `isValidProfileId()` 守衛，
   *    驗不過就**不寫入**（而不是硬塞一個型別轉型把 null 存進儲存層）。
   */
  const setProfileId = useCallback((id: string) => {
    if (!isValidProfileId(id)) return;
    const hasExplicitFont = Boolean(getItem(STORAGE_FONT_SIZE_KEY));
    setSettings((prev) => ({
      ...prev,
      profileId: id,
      fontSize: hasExplicitFont ? prev.fontSize : defaultFontSizeForProfile(id),
    }));
    saveProfileId(id);
  }, []);

  const setAnalysisMode = useCallback((mode: AnalysisMode) => {
    setSettings((prev) => ({ ...prev, analysisMode: mode }));
    saveAnalysisMode(mode);
  }, []);

  const setFontSize = useCallback((size: FontSizeOption) => {
    setSettings((prev) => ({ ...prev, fontSize: size }));
    saveFontSize(size);
  }, []);

  const setVoiceVolume = useCallback((volume: number) => {
    const clamped = clampVoiceVolume(volume);
    setSettings((prev) => ({ ...prev, voiceVolume: clamped }));
    saveVoiceVolume(clamped);
    setActiveSpeechVolume(clamped);
  }, []);

  const completeOnboarding = useCallback(
    (payload: {
      profileId: string;
      analysisMode: AnalysisMode;
      conditionIds: string[];
      customCondition: string;
    }) => {
      /**
       * ⚠️ `payload.profileId` 是 `string`，但儲存層要 `LearnerProfileId`。
       *    原本靠 `as` 硬轉 —— 型別上過得去，執行期卻可能把一個**不存在**
       *    的身分寫進儲存層，之後 `getLearnerProfile()` 會默默退回預設值，
       *    使用者會覺得「我明明選了，怎麼又變回來」。
       *    這裡改成先驗證：不合法的值退回 `DEFAULT_PROFILE_ID`（與
       *    `getLearnerProfile()` 的退路一致），不寫入髒資料。
       */
      const safeProfileId: LearnerProfileId = isValidProfileId(payload.profileId)
        ? payload.profileId
        : DEFAULT_PROFILE_ID;
      saveProfileId(safeProfileId);
      saveAnalysisMode(payload.analysisMode);
      saveSelectedConditions(payload.conditionIds);
      saveCustomCondition(payload.customCondition);
      saveOnboarded();
      const hasExplicitFont = Boolean(getItem(STORAGE_FONT_SIZE_KEY));
      setSettings((prev) => ({
        ...prev,
        selectedConditions: payload.conditionIds,
        customCondition: payload.customCondition,
        profileId: safeProfileId,
        analysisMode: payload.analysisMode,
        onboarded: true,
        fontSize: hasExplicitFont ? prev.fontSize : defaultFontSizeForProfile(safeProfileId),
      }));
    },
    [],
  );

  const setLastAnalysis = useCallback((result: LabelAnalysisResult, ocrText: string) => {
    const analysisId = createAnalysisId();
    lastAnalysisIdRef.current = analysisId;
    setLastResult(result);
    setLastOcrText(ocrText);
    setLastAnalysisId(analysisId);
    setLastResultRecorded(false);
    if (result.ocr_failed || result.photo_issue) {
      clearLastAnalysis();
    } else {
      saveLastAnalysis({
        analysisId,
        result,
        ocrText,
        savedAt: Date.now(),
        recordedToDiet: false,
      });
    }
  }, []);

  const markLastResultRecorded = useCallback((analysisId: string) => {
    if (!analysisId) return;
    persistLastAnalysisRecorded(analysisId);
    if (lastAnalysisIdRef.current === analysisId) {
      setLastResultRecorded(true);
    }
  }, []);

  const addDietRecord = useCallback((record: DietRecord) => {
    setDietRecords((prev) => prependDietRecord(prev, record));
  }, []);

  const reloadRecords = useCallback(() => {
    setDietRecords(loadDietRecords());
  }, []);

  const clearDietRecords = useCallback(() => {
    clearAllAppData([STORAGE_DIET_RECORDS_KEY]);
    clearLastAnalysis();
    setDietRecords([]);
    setLastResult(null);
    setLastOcrText('');
    lastAnalysisIdRef.current = null;
    setLastAnalysisId(null);
    setLastResultRecorded(false);
  }, []);

  const addFavorite = useCallback((item: FavoriteFood) => {
    setFavorites((prev) => upsertFavorite(prev, item));
  }, []);

  const removeFavorite = useCallback((idOrFingerprint: string) => {
    setFavorites((prev) => removeFavoriteItem(prev, idOrFingerprint));
  }, []);

  const clearFavorites = useCallback(() => {
    clearAllAppData([STORAGE_FAVORITES_KEY]);
    setFavorites([]);
  }, []);

  const clearAllData = useCallback(() => {
    clearAllStoredAppData();
    setDietRecords([]);
    setFavorites([]);
    setLastResult(null);
    setLastOcrText('');
    lastAnalysisIdRef.current = null;
    setLastAnalysisId(null);
    setLastResultRecorded(false);
    setSettings({
      selectedConditions: [],
      customCondition: '',
      profileId: null,
      analysisMode: 'cloud_text',
      onboarded: false,
      fontSize: defaultFontSizeForProfile(null),
      voiceVolume: DEFAULT_VOICE_VOLUME,
    });
  }, []);

  const value = useMemo<AppState>(
    () => ({
      ready,
      settings,
      lastResult,
      lastOcrText,
      lastAnalysisId,
      lastResultRecorded,
      dietRecords,
      favorites,
      setConditions,
      setCustomCondition,
      setProfileId,
      setAnalysisMode,
      setFontSize,
      setVoiceVolume,
      completeOnboarding,
      setLastAnalysis,
      markLastResultRecorded,
      addDietRecord,
      reloadRecords,
      clearDietRecords,
      addFavorite,
      removeFavorite,
      clearFavorites,
      clearAllData,
    }),
    [
      ready,
      settings,
      lastResult,
      lastOcrText,
      lastAnalysisId,
      lastResultRecorded,
      dietRecords,
      favorites,
      setConditions,
      setCustomCondition,
      setProfileId,
      setAnalysisMode,
      setFontSize,
      setVoiceVolume,
      completeOnboarding,
      setLastAnalysis,
      markLastResultRecorded,
      addDietRecord,
      reloadRecords,
      clearDietRecords,
      addFavorite,
      removeFavorite,
      clearFavorites,
      clearAllData,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp 必須在 <AppProvider> 內使用');
  return ctx;
}
