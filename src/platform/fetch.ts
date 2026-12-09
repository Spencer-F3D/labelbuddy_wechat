/**
 * `fetch` 的微信實作 —— 讓上游那些「直接用 fetch」的模組原封不動跑起來。
 *
 * 【為什麼需要這一支】
 *   小程序**沒有 `fetch`**，只有 `wx.request`。而上游有兩處程式碼是直接呼叫
 *   `fetch()` 的：
 *     ① `src/data/quizBank.ts` 的 `syncQuizBank()`
 *     ② 各個頁面元件（analyze-label / ask-health-question / fitness-report…）
 *   這些檔案都已經鏡像進 `src/lib/` 並通過純度檢查（它們沒有碰 DOM），
 *   唯一的障礙就是 `fetch` 這個名字。
 *
 * 【做法：補上 `fetch` 這個名字，而不是改寫每一個呼叫端】
 *   改寫呼叫端等於把上游 6 處 fetch 全部改成 Taro.request，
 *   而且每次上游更新都要再改一次；補一個 polyfill 則是一次性成本，
 *   且能保證行為與網頁版一致（連 `response.json()` 對 HTML 錯誤頁
 *   拋 SyntaxError 這個細節都一致 —— 上游正是靠那個拋錯來判斷
 *   「這不是 JSON，是平台的錯誤頁」）。
 *
 * 【為什麼 dataType 設 'text' 而不是 'json'】
 *   上游的錯誤處理長這樣：
 *     `const errJson = await response.json().catch(() => ({}))`
 *   它**依賴 `json()` 在拿到 HTML 時拋錯**。若我們讓 Taro 直接解析 JSON，
 *   遇到 HTML 時 Taro 會自己吞掉、回一個空物件，上游就分不出
 *   「後端回了錯誤訊息」與「反向代理回了 HTML」這兩種情況。
 *   → 一律拿原始字串，把解析留給 `json()` 自己做。
 */

import Taro from '@tarojs/taro';

/**
 * 取得微信全域的 `wx`（可能不存在）。
 *
 * 【為什麼不寫 `declare const wx: any`】
 *   TypeScript 的 `declare const` 只是型別宣告、不產生程式碼 ——
 *   但實測這個專案的 H5 建置鏈（Taro 的 babel + webpack 管線）
 *   會把那一行**編譯成裸表達式 `wx;`**，於是在瀏覽器裡
 *   模組求值階段直接拋 `ReferenceError: wx is not defined`，
 *   整份 bundle 中斷、畫面全白，而控制台只看得到一條 favicon 404。
 *   （單獨用 @babel/preset-typescript 或 esbuild 都不會重現，
 *    所以只能從產物反推；教訓是「不要用 declare const 宣告平台全域」。）
 *
 *   改從 `globalThis` 取：型別安全（`any` 明確標註）、
 *   執行期在非小程序環境回 `undefined`、不會有裸識別字。
 */
function getWx(): any {
  return (globalThis as any).wx;
}

/** 上游 `ApiResult` 的形狀：只要 ok / status / json / text 四個成員。 */
export interface FetchLikeResponse {
  ok: boolean;
  status: number;
  json: () => Promise<any>;
  text: () => Promise<string>;
}

function makeResponse(status: number, raw: string): FetchLikeResponse {
  return {
    ok: status >= 200 && status < 300,
    status,
    /**
     * 刻意不 catch：讓 JSON.parse 的 SyntaxError 往外丟。
     * 這正是上游 `.catch(() => ({}))` 要接住的東西。
     */
    json: async () => JSON.parse(raw),
    text: async () => raw,
  };
}

/**
 * 把 `fetch(url, {method, headers, body, signal})` 轉成 `Taro.request`。
 *
 * 只實作本專案實際用到的部分（GET / POST、JSON body、AbortSignal），
 * 不做 FormData、串流、重導向跟隨 —— 那些在小程序裡也不存在，
 * 假裝支援只會在真的用到時給出誤導性的錯誤。
 */
export function wxFetch(input: string, init: any = {}): Promise<FetchLikeResponse> {
  const { method = 'GET', headers = {}, body, signal } = init;

  return new Promise((resolve, reject) => {
    // 已經被 abort 的請求直接拒絕，不要白跑一趟（也避免燒額度）
    if (signal && signal.aborted) {
      reject(makeAbortError());
      return;
    }

    let settled = false;
    let task: any = null;

    const cleanup = () => {
      if (signal && typeof signal.removeEventListener === 'function') {
        signal.removeEventListener('abort', onAbort);
      }
    };

    const onAbort = () => {
      try {
        task?.abort?.();
      } catch {
        /* 已經結束的請求 abort 會拋錯，忽略 */
      }
      if (settled) return;
      settled = true;
      cleanup();
      reject(makeAbortError());
    };

    if (signal && typeof signal.addEventListener === 'function') {
      signal.addEventListener('abort', onAbort);
    }

    task = Taro.request({
      url: input,
      method: method as any,
      header: headers,
      data: body,
      // 拿原始字串，理由見檔頭
      dataType: 'text',
      responseType: 'text',
      timeout: 60_000,
      success(res: any) {
        if (settled) return;
        settled = true;
        cleanup();
        // Taro 在 dataType:'text' 下把內容放在 res.data
        const raw = typeof res.data === 'string' ? res.data : JSON.stringify(res.data ?? '');
        resolve(makeResponse(res.statusCode ?? 0, raw));
      },
      fail(err: any) {
        if (settled) return;
        settled = true;
        cleanup();
        // 被 abort 時 Taro 也會走 fail，這裡要轉成標準的 AbortError，
        // 否則上游的 `if (err.name === 'AbortError')` 判斷會失準
        if (signal && signal.aborted) {
          reject(makeAbortError());
          return;
        }
        reject(new Error(err?.errMsg || 'request:fail'));
      },
    });
  });
}

function makeAbortError(): Error {
  const e = new Error('Aborted');
  e.name = 'AbortError';
  return e;
}

/**
 * 極簡 `URLSearchParams`。
 *
 * 上游 `quizBank.ts` 用了 `new URLSearchParams({since, afterId})` +
 * `.set()` + `.toString()`。小程序的 JSCore **沒有**這個全域。
 * 只實作那三個方法，不追求完整 —— 完整版會讓人誤以為可以隨便用。
 */
class MiniURLSearchParams {
  private map: Record<string, string> = {};

  constructor(init?: string | Record<string, string>) {
    if (typeof init === 'string') {
      // `a=1&b=2` 形式（本專案目前沒用到，但保持對稱）
      for (const pair of init.replace(/^\?/, '').split('&')) {
        if (!pair) continue;
        const [k, v = ''] = pair.split('=');
        this.map[decodeURIComponent(k)] = decodeURIComponent(v);
      }
    } else if (init) {
      for (const [k, v] of Object.entries(init)) this.map[k] = String(v);
    }
  }

  set(key: string, value: string): void {
    this.map[key] = String(value);
  }

  get(key: string): string | null {
    return key in this.map ? this.map[key] : null;
  }

  toString(): string {
    return Object.entries(this.map)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&');
  }
}

/**
 * 啟動時呼叫一次。
 *
 * 只在「真的沒有」的時候補，不覆蓋平台既有實作 ——
 * 若某個基礎庫版本自帶 `fetch`，那個版本至少經過官方測試。
 */
export function installFetch(): void {
  const g = globalThis as any;

  if (typeof g.fetch !== 'function') {
    g.fetch = wxFetch;
  }
  if (typeof window !== 'undefined' && typeof (window as any).fetch !== 'function') {
    (window as any).fetch = wxFetch;
  }

  if (typeof g.URLSearchParams !== 'function') {
    g.URLSearchParams = MiniURLSearchParams;
  }

  /**
   * `AbortController`：小程序的基礎庫 2.x 之後有，但實測在某些
   * Android 機型上缺席。上游 3 處用 `new AbortController()`（取消
   * 已經發出去的 AI 請求），少了它會直接拋 `AbortController is not defined`
   * —— 那會讓整個「離開頁面就取消請求」的設計失效，並且白白燒掉額度。
   * → 補一個最小可用版本。
   */
  if (typeof g.AbortController !== 'function') {
    g.AbortController = class SimpleAbortController {
      signal: any;
      constructor() {
        const listeners: Array<() => void> = [];
        this.signal = {
          aborted: false,
          addEventListener: (_: string, fn: () => void) => listeners.push(fn),
          removeEventListener: (_: string, fn: () => void) => {
            const i = listeners.indexOf(fn);
            if (i >= 0) listeners.splice(i, 1);
          },
        };
        (this as any)._fire = () => {
          if (this.signal.aborted) return;
          this.signal.aborted = true;
          for (const fn of [...listeners]) {
            try {
              fn();
            } catch {
              /* 單一 listener 拋錯不該影響其他 */
            }
          }
        };
      }
      abort() {
        (this as any)._fire?.();
      }
    };
  }
}

/**
 * 安全的跨平台 fetch 入口：優先使用標準 fetch（瀏覽器/Node 測試），
 * 在微信小程序環境則直接走 `wxFetch`（`Taro.request`），避免全域 `fetch` 解析失敗。
 */
export function apiFetch(input: string, init?: any): Promise<FetchLikeResponse> {
  if (typeof fetch === 'function') {
    return fetch(input, init) as unknown as Promise<FetchLikeResponse>;
  }
  return wxFetch(input, init);
}
//    它被壓縮後會變成裸表達式 `wx;` —— 在非小程序的環境（H5/Node 測試）
//    於模組求值階段直接拋 `ReferenceError: wx is not defined`，
//    整份 bundle 中斷、頁面全白。**不要為了消 lint 警告去碰未宣告的全域**，
//    真的需要時用 `getWx()` 這類間接存取。
