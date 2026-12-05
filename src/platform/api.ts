/**
 * API 位址 —— `src/utils/apiBase.ts` 的小程序版。
 *
 * 【為什麼這一支不能照抄上游】
 *   上游的 `getApiBase()` 在「不是 Capacitor」時回**空字串**，
 *   靠相對路徑 `/api/...` 在同源下打到 Worker。
 *   小程序**沒有 origin 概念** —— `wx.request` 的 url 必須是完整 https 位址，
 *   寫 `/api/analyze-label` 會直接 fail 並回
 *   `request:fail url not in domain list`（或更早的 `invalid url`）。
 *
 *   所以這裡 `getApiBase()` **永遠回絕對網址**，沒有相對路徑分支。
 *
 * 【為什麼保留 `VITE_API_BASE` 這個逃生口】
 *   正式站與本機 mock 之間要能切換，但**不能靠改原始碼**（改了就忘記改回來）。
 *   上游已經有這個慣例，沿用可減少認知負擔。
 *
 * ⚠️ 微信公眾平台 → 開發管理 → 伺服器網域 必須把
 *    `app.labelbuddy-ai.workers.dev` 加進 request 合法網域，
 *    否則真機連線會被擋（開發者工具可勾「不校驗合法網域」繞過，但那只在工具內有效）。
 */

/** 部署好的 Worker 網址。改網域時只要改這一行。 */
export const PRODUCTION_API_ORIGIN = 'https://app.labelbuddy-ai.workers.dev';

/**
 * 目前應該用哪個 API 基底。
 *
 * 與上游的差異：**一律回絕對網址**。小程序沒有同源相對路徑可用。
 */
export function getApiBase(): string {
  // 建置時明確指定優先（例如本機測試指向別的 Worker）
  const fromEnv = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE;
  if (typeof fromEnv === 'string' && fromEnv.length > 0) {
    return fromEnv.replace(/\/$/, '');
  }
  return PRODUCTION_API_ORIGIN;
}

/**
 * 把 `/api/xxx` 轉成完整網址。
 *
 * ⚠️ 所有 API 呼叫都應該走這支，不要直接寫 `fetch('/api/...')`。
 */
export function apiUrl(path: string): string {
  const base = getApiBase();
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${base}${p}`;
}
