/**
 * 語言 Context —— `src/i18n/I18nContext.tsx` 的小程序版。
 *
 * 【與上游的差異，只有三處】
 *   1. 儲存層改走 `src/lib/src/data/storage.ts`（已由 `installWxStorage()` 接到 wx），
 *      不直接碰 localStorage —— 小程序根本沒有 localStorage。
 *   2. `document.documentElement.lang` 與 `document.title` 拿掉，改成
 *      `Taro.setNavigationBarTitle`（小程序的「分頁標題」對應物是導覽列標題）。
 *   3. `String.prototype.replaceAll` 換成 split/join ——
 *      微信的 JSCore 在部分舊機型（iOS 12 及更早）沒有 replaceAll，
 *      而這個專案的目標使用者正是大量使用舊機的長者。
 *
 * 【其餘刻意逐字照抄上游】
 *   翻譯鍵、預設語言、`isLanguage` 的白名單、`t()` 的 fallback 鏈
 *   （`dict[key] ?? 預設字典[key] ?? key`）都保持一致。
 *   這樣日後 translations.ts 更新時，兩邊行為不會分岔。
 */

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import Taro from '@tarojs/taro';
import { TRANSLATIONS, type TranslationKey } from '../lib/src/i18n/translations';
import { getItem, setItem } from '../lib/src/data/storage';
import { pick, type LocalKey } from '../i18n/local';
import { PT_TRANSLATIONS } from '../i18n/ptTranslations';
import { isAppLanguage, type AppLanguage } from '../i18n/types';
import { stopSpeech } from '../services/tts';

const STORAGE_KEY = 'labelbuddy-language';

/** 預設語言：繁體中文。主要使用者是長者，不該因為要符合規範而改變他們的體驗。 */
const DEFAULT_LANGUAGE: AppLanguage = 'zh-TW';

/** 讀取已儲存的語言。任何異常都安全退回預設值，不讓 App 因讀取失敗而白畫面。 */
function readStoredLanguage(): AppLanguage {
  try {
    const raw = getItem(STORAGE_KEY);
    return isAppLanguage(raw) ? raw : DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

/**
 * 取代字串中的 `{name}` 佔位符。
 * 用 split/join 而非 replaceAll —— 舊 JSCore 沒有 replaceAll。
 */
function interpolate(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text;
  let out = text;
  for (const k of Object.keys(vars)) {
    out = out.split(`{${k}}`).join(String(vars[k]));
  }
  return out;
}

export interface I18nValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  /**
   * 取翻譯字串。
   *
   * @param key  翻譯鍵（來自 translations.ts，有型別保護，打錯字會編譯失敗）
   * @param vars 取代字串中的 `{name}` 佔位符，例如 t('x.count', { n: 5 })
   */
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  /** 取用統一收斂在 `src/i18n/local.ts` 的小程序三語文案，支援 `{name}` 佔位符插值。 */
  l: (key: LocalKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(readStoredLanguage);

  const setLanguage = useCallback((lang: AppLanguage) => {
    stopSpeech();
    setLanguageState(lang);
    try {
      setItem(STORAGE_KEY, lang);
    } catch {
      /* 寫不進去時，語言在這一次啟動仍然有效，不影響使用 */
    }
    // 固定頂部品牌標題為 LabelBuddy AI
    Taro.setNavigationBarTitle({ title: 'LabelBuddy AI' }).catch(() => {});
  }, []);

  const t = useCallback<I18nValue['t']>(
    (key, vars) => {
      if (language === 'pt') {
        const text = PT_TRANSLATIONS[key] ?? TRANSLATIONS.en[key] ?? key;
        return interpolate(text, vars);
      }
      const dict = TRANSLATIONS[language === 'en' ? 'en' : 'zh-TW'];
      // 理論上不會缺鍵（型別已強制），但字典若被手動改壞也要有安全網
      const text = dict[key] ?? TRANSLATIONS['zh-TW'][key] ?? key;
      return interpolate(text, vars);
    },
    [language],
  );

  const l = useCallback<I18nValue['l']>(
    (key, vars) => pick(language, key, vars),
    [language],
  );

  const value = useMemo<I18nValue>(
    () => ({ language, setLanguage, t, l }),
    [language, setLanguage, t, l],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** 取用翻譯。必須放在 `<I18nProvider>` 之內。 */
export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n 必須在 <I18nProvider> 內使用（請檢查 App 的最外層）');
  }
  return ctx;
}
