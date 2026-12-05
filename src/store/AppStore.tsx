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
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { AnalysisMode, DietRecord, LabelAnalysisResult } from '../lib/src/types';
import {
  STORAGE_ANALYSIS_MODE_KEY,
  STORAGE_CLOUD_CONSENT_KEY,
  STORAGE_CONDITIONS_KEY,
  STORAGE_CUSTOM_CONDITION_KEY,
  STORAGE_ONBOARDED_KEY,
  STORAGE_PROFILE_KEY,
  clearAllAppData,
  loadSettings,
  saveAnalysisMode,
  saveCustomCondition,
  saveOnboarded,
  saveProfileId,
  saveSelectedConditions,
  type AppSettings,
} from '../data/settings';
import { STORAGE_DIET_RECORDS_KEY, loadDietRecords, prependDietRecord } from '../data/dietRecords';

interface AppState {
  /** 是否已完成初始化（讀完存檔） */
  ready: boolean;
  settings: AppSettings;

  /** 最近一次分析結果，供結果頁使用（不持久化） */
  lastResult: LabelAnalysisResult | null;
  /** 最近一次分析所用的標籤原文（取品名、判定標籤語言要用） */
  lastOcrText: string;

  dietRecords: DietRecord[];

  setConditions: (ids: string[]) => void;
  setCustomCondition: (text: string) => void;
  setProfileId: (id: string) => void;
  setAnalysisMode: (mode: AnalysisMode) => void;
  completeOnboarding: (payload: {
    profileId: string;
    analysisMode: AnalysisMode;
    conditionIds: string[];
    customCondition: string;
  }) => void;

  setLastAnalysis: (result: LabelAnalysisResult, ocrText: string) => void;
  addDietRecord: (record: DietRecord) => void;
  reloadRecords: () => void;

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

export function AppProvider({ children }: { children: ReactNode }) {
  /**
   * 初始值先給一份「空設定」，實際值在 `useEffect` 讀取。
   *
   * ⚠️ 不在 `useState` 初始化器裡直接讀存檔 ——
   *    那會在 React 嚴格模式的二次渲染下重複讀寫，
   *    而且讀檔是同步 IO（wx.getStorageSync），在渲染期做會拖慢首屏。
   */
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<AppSettings>({
    selectedConditions: [],
    customCondition: '',
    profileId: null,
    analysisMode: 'cloud_text',
    onboarded: false,
  });
  const [dietRecords, setDietRecords] = useState<DietRecord[]>([]);
  const [lastResult, setLastResult] = useState<LabelAnalysisResult | null>(null);
  const [lastOcrText, setLastOcrText] = useState('');

  useEffect(() => {
    const loaded = loadSettings();
    setSettings(loaded);
    setDietRecords(loadDietRecords());
    setReady(true);
  }, []);

  const setConditions = useCallback((ids: string[]) => {
    setSettings((prev) => ({ ...prev, selectedConditions: ids }));
    saveSelectedConditions(ids);
  }, []);

  const setCustomCondition = useCallback((text: string) => {
    setSettings((prev) => ({ ...prev, customCondition: text }));
    saveCustomCondition(text);
  }, []);

  const setProfileId = useCallback((id: string) => {
    setSettings((prev) => ({ ...prev, profileId: id as AppSettings['profileId'] }));
    saveProfileId(id as AppSettings['profileId']);
  }, []);

  const setAnalysisMode = useCallback((mode: AnalysisMode) => {
    setSettings((prev) => ({ ...prev, analysisMode: mode }));
    saveAnalysisMode(mode);
  }, []);

  const completeOnboarding = useCallback(
    (payload: {
      profileId: string;
      analysisMode: AnalysisMode;
      conditionIds: string[];
      customCondition: string;
    }) => {
      saveProfileId(payload.profileId as AppSettings['profileId']);
      saveAnalysisMode(payload.analysisMode);
      saveSelectedConditions(payload.conditionIds);
      saveCustomCondition(payload.customCondition);
      saveOnboarded();
      setSettings({
        selectedConditions: payload.conditionIds,
        customCondition: payload.customCondition,
        profileId: payload.profileId as AppSettings['profileId'],
        analysisMode: payload.analysisMode,
        onboarded: true,
      });
    },
    [],
  );

  const setLastAnalysis = useCallback((result: LabelAnalysisResult, ocrText: string) => {
    setLastResult(result);
    setLastOcrText(ocrText);
  }, []);

  const addDietRecord = useCallback((record: DietRecord) => {
    setDietRecords((prev) => prependDietRecord(prev, record));
  }, []);

  const reloadRecords = useCallback(() => {
    setDietRecords(loadDietRecords());
  }, []);

  const clearAllData = useCallback(() => {
    clearAllAppData([
      STORAGE_CONDITIONS_KEY,
      STORAGE_CUSTOM_CONDITION_KEY,
      STORAGE_PROFILE_KEY,
      STORAGE_ANALYSIS_MODE_KEY,
      STORAGE_ONBOARDED_KEY,
      STORAGE_CLOUD_CONSENT_KEY,
      STORAGE_DIET_RECORDS_KEY,
    ]);
    setDietRecords([]);
    setLastResult(null);
    setLastOcrText('');
    setSettings({
      selectedConditions: [],
      customCondition: '',
      profileId: null,
      analysisMode: 'cloud_text',
      onboarded: false,
    });
  }, []);

  const value = useMemo<AppState>(
    () => ({
      ready,
      settings,
      lastResult,
      lastOcrText,
      dietRecords,
      setConditions,
      setCustomCondition,
      setProfileId,
      setAnalysisMode,
      completeOnboarding,
      setLastAnalysis,
      addDietRecord,
      reloadRecords,
      clearAllData,
    }),
    [
      ready,
      settings,
      lastResult,
      lastOcrText,
      dietRecords,
      setConditions,
      setCustomCondition,
      setProfileId,
      setAnalysisMode,
      completeOnboarding,
      setLastAnalysis,
      addDietRecord,
      reloadRecords,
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
