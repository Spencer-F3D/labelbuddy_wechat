/**
 * 統一表單驗證與錯誤提示的可視捲動／視覺回饋工具。
 *
 * 【解決的問題】
 *   在需要向下捲動的頁面中，防呆錯誤提示或第一個錯誤欄位常落在可視區之外
 *   （或被底部固定操作列遮擋），導致使用者點擊提交後誤以為按鈕沒有反應。
 *
 * 【實作策略】
 *   1. 等 React/Taro 剛渲染出的錯誤橫幅掛載後（預設延遲 60ms），呼叫
 *      `wx.pageScrollTo({ selector, offsetTop, duration })` 將目標平滑捲入可視區。
 *   2. 可選同步彈出輕量 `wx.showToast({ icon: 'none' })`，即使目標已在畫面內，
 *      使用者也能立即獲得明確反饋。
 *   3. 透過 globalThis.wx 存取原生能力，不直接匯入 `@tarojs/taro`，確保可在
 *      Node 單元測試環境安全匯入與驗證。
 */

export interface FeedbackRuntimeAdapter {
  pageScrollTo?: (options: {
    selector?: string;
    scrollTop?: number;
    offsetTop?: number;
    duration?: number;
    fail?: () => void;
  }) => unknown;
  showToast?: (options: {
    title: string;
    icon?: 'none' | 'success' | 'error' | 'loading';
    duration?: number;
  }) => unknown;
}

export interface RevealValidationOptions {
  /** 捲動目標的節點 ID 或 CSS 選擇器（如 `onboard-profile-error` 或 `#onboard-profile-error`） */
  selector: string;
  /** 選填：同步顯示的輕量提示文字（搭配 showToast） */
  message?: string;
  /** 捲動偏移量（px），預設 -96 以避開頂部導覽與留出閱讀空間 */
  offsetTop?: number;
  /** 捲動動畫時間（ms），預設 260 */
  duration?: number;
  /** 等待節點掛載的延遲（ms），預設 60；設為 0 可同步執行 */
  delayMs?: number;
  /** 是否同步顯示輕量 toast（預設 true，當 message 有值時生效） */
  showToast?: boolean;
  /** 測試或特殊環境可注入自訂 runtime adapter */
  adapter?: FeedbackRuntimeAdapter;
}

let pendingScrollTimer: ReturnType<typeof setTimeout> | null = null;

export function normalizeScrollSelector(selector: string): string {
  const trimmed = selector.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('#') || trimmed.startsWith('.')) return trimmed;
  return `#${trimmed}`;
}

export function truncateToastMessage(message: string, maxLen = 42): string {
  const clean = message.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

function getDefaultAdapter(): FeedbackRuntimeAdapter {
  const wxObj = (globalThis as any).wx;
  return {
    pageScrollTo: typeof wxObj?.pageScrollTo === 'function' ? wxObj.pageScrollTo.bind(wxObj) : undefined,
    showToast: typeof wxObj?.showToast === 'function' ? wxObj.showToast.bind(wxObj) : undefined,
  };
}

function scrollSelectorIntoView(
  selector: string,
  offsetTop: number,
  duration: number,
  adapter: FeedbackRuntimeAdapter,
): void {
  if (!selector) return;

  const fallbackWithSelectorQuery = () => {
    try {
      const wxObj = (globalThis as any).wx;
      if (typeof wxObj?.createSelectorQuery !== 'function' || typeof adapter.pageScrollTo !== 'function') {
        return;
      }
      const query = wxObj.createSelectorQuery();
      query.select(selector).boundingClientRect();
      query.selectViewport().scrollOffset();
      query.exec((res: any[]) => {
        const rect = res?.[0];
        const viewport = res?.[1];
        if (!rect || typeof rect.top !== 'number') return;
        const currentTop = typeof viewport?.scrollTop === 'number' ? viewport.scrollTop : 0;
        const targetTop = Math.max(0, Math.round(rect.top + currentTop + offsetTop));
        Promise.resolve(
          adapter.pageScrollTo?.({
            scrollTop: targetTop,
            duration,
          }),
        ).catch(() => {});
      });
    } catch {
      /* 忽略不支援環境 */
    }
  };

  if (typeof adapter.pageScrollTo === 'function') {
    try {
      Promise.resolve(
        adapter.pageScrollTo({
          selector,
          offsetTop,
          duration,
          fail: fallbackWithSelectorQuery,
        }),
      ).catch(() => {
        fallbackWithSelectorQuery();
      });
      return;
    } catch {
      fallbackWithSelectorQuery();
    }
  }

  // H5 退路
  try {
    const doc = (globalThis as any).document;
    const el = doc?.querySelector?.(selector);
    if (typeof el?.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  } catch {
    /* 忽略不支援環境 */
  }
}

export function cancelPendingValidationScroll(): void {
  if (pendingScrollTimer !== null) {
    clearTimeout(pendingScrollTimer);
    pendingScrollTimer = null;
  }
}

/**
 * 將驗證錯誤提示或第一個錯誤欄位移入可視範圍，並提供即時視覺回饋。
 */
export function revealValidationTarget(options: RevealValidationOptions): void {
  const selector = normalizeScrollSelector(options.selector);
  const offsetTop = options.offsetTop ?? -96;
  const duration = options.duration ?? 260;
  const delayMs = options.delayMs ?? 60;
  const shouldToast = options.showToast !== false;
  const adapter = options.adapter ?? getDefaultAdapter();

  if (shouldToast && options.message && options.message.trim() && typeof adapter.showToast === 'function') {
    try {
      Promise.resolve(
        adapter.showToast({
          title: truncateToastMessage(options.message),
          icon: 'none',
          duration: 2200,
        }),
      ).catch(() => {});
    } catch {
      /* 忽略不支援環境 */
    }
  }

  cancelPendingValidationScroll();

  if (!selector) return;

  if (delayMs <= 0) {
    scrollSelectorIntoView(selector, offsetTop, duration, adapter);
    return;
  }

  pendingScrollTimer = setTimeout(() => {
    pendingScrollTimer = null;
    scrollSelectorIntoView(selector, offsetTop, duration, adapter);
  }, delayMs);
}
