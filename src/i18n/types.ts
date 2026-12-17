export type AppLanguage = 'zh-TW' | 'en' | 'pt';
export type LibLanguage = 'zh-TW' | 'en';

export function isAppLanguage(v: unknown): v is AppLanguage {
  return v === 'zh-TW' || v === 'en' || v === 'pt';
}

export function toLibLanguage(lang: AppLanguage): LibLanguage {
  return lang === 'zh-TW' ? 'zh-TW' : 'en';
}
