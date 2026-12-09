/**
 * 掃描頁非同步操作生命週期控制器（純 TS，不匯入 @tarojs/taro，可在 Node 測試）。
 *
 * 【解決什麼問題】
 *   在 OCR 辨識、條碼查詢或分析期間若發生「強制退出、切至背景、頁面卸載、重複觸發或手動取消」，
 *   非同步回呼可能永遠不會回來或延遲回來。透過單調遞增 `opId` 與 `AbortSignal`：
 *   - 任何中斷／背景／卸載／重啟恢復都能立即中止進行中請求與釋放資源，並將狀態重設為 `idle`；
 *   - 過期的 `opId` 回呼一律被忽略，絕不會再次覆寫畫面或卡死按鈕。
 */

export type ScanPhase = 'idle' | 'scanning_barcode' | 'recognizing' | 'analyzing' | 'error';

export type ScanCancelReason = 'user' | 'hide' | 'unload' | 'resume' | 'superseded';

export interface CompatibleAbortController {
  signal: AbortSignal;
  abort: () => void;
}

export function isBusyScanPhase(phase: ScanPhase): boolean {
  return phase === 'scanning_barcode' || phase === 'recognizing' || phase === 'analyzing';
}

export function isAbortLikeError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { name?: unknown; kind?: unknown; message?: unknown };
  if (anyErr.name === 'AbortError') return true;
  if (anyErr.kind === 'aborted') return true;
  if (anyErr.message === 'ABORTED') return true;
  return false;
}

export function createCompatibleAbortController(): CompatibleAbortController {
  if (typeof globalThis.AbortController === 'function') {
    return new globalThis.AbortController();
  }
  const listeners: Array<() => void> = [];
  const signal: any = {
    aborted: false,
    reason: undefined,
    onabort: null,
    throwIfAborted() {
      if (signal.aborted) {
        const e = new Error('Aborted');
        e.name = 'AbortError';
        throw e;
      }
    },
    addEventListener(_type: string, fn: () => void) {
      listeners.push(fn);
    },
    removeEventListener(_type: string, fn: () => void) {
      const idx = listeners.indexOf(fn);
      if (idx >= 0) listeners.splice(idx, 1);
    },
    dispatchEvent() {
      return true;
    },
  };

  return {
    signal: signal as AbortSignal,
    abort() {
      if (signal.aborted) return;
      signal.aborted = true;
      for (const fn of [...listeners]) {
        try {
          fn();
        } catch {
          /* 單一 listener 拋錯不影響其他清理 */
        }
      }
    },
  };
}

export interface ScanOperationController {
  getPhase: () => ScanPhase;
  isBusy: () => boolean;
  getOpId: () => number;
  isCurrent: (opId: number) => boolean;
  begin: (initialPhase: ScanPhase) => { opId: number; signal: AbortSignal };
  setPhase: (opId: number, nextPhase: ScanPhase) => boolean;
  complete: (opId: number, finalPhase?: 'idle' | 'error') => boolean;
  registerCleanup: (opId: number, fn: () => void) => () => void;
  cancel: (reason?: ScanCancelReason) => boolean;
  recoverOnShow: () => boolean;
}

export function createScanOperationController(
  onPhaseChange?: (phase: ScanPhase) => void,
): ScanOperationController {
  let phase: ScanPhase = 'idle';
  let activeOpId = 0;
  let activeController: CompatibleAbortController | null = null;
  let cleanups: Array<() => void> = [];

  const runCleanups = () => {
    const list = cleanups;
    cleanups = [];
    for (const fn of list) {
      try {
        fn();
      } catch {
        /* 清理失敗不阻斷恢復 */
      }
    }
  };

  const updatePhase = (next: ScanPhase) => {
    phase = next;
    onPhaseChange?.(next);
  };

  const abortCurrent = () => {
    if (activeController) {
      try {
        activeController.abort();
      } catch {
        /* 忽略重入 abort */
      }
      activeController = null;
    }
    runCleanups();
  };

  return {
    getPhase: () => phase,
    isBusy: () => isBusyScanPhase(phase),
    getOpId: () => activeOpId,
    isCurrent: (opId: number) => opId > 0 && opId === activeOpId,

    begin(initialPhase: ScanPhase) {
      if (activeController || isBusyScanPhase(phase)) {
        abortCurrent();
      }
      activeOpId += 1;
      const controller = createCompatibleAbortController();
      activeController = controller;
      updatePhase(initialPhase);
      return { opId: activeOpId, signal: controller.signal };
    },

    setPhase(opId: number, nextPhase: ScanPhase) {
      if (opId <= 0 || opId !== activeOpId) return false;
      if (!isBusyScanPhase(nextPhase)) {
        activeController = null;
        runCleanups();
      }
      updatePhase(nextPhase);
      return true;
    },

    complete(opId: number, finalPhase: 'idle' | 'error' = 'idle') {
      if (opId <= 0 || opId !== activeOpId) return false;
      activeController = null;
      runCleanups();
      updatePhase(finalPhase);
      return true;
    },

    registerCleanup(opId: number, fn: () => void) {
      if (opId <= 0 || opId !== activeOpId) {
        return () => {};
      }
      cleanups.push(fn);
      return () => {
        const idx = cleanups.indexOf(fn);
        if (idx >= 0) cleanups.splice(idx, 1);
      };
    },

    cancel(_reason: ScanCancelReason = 'user') {
      const wasActive = Boolean(activeController) || isBusyScanPhase(phase);
      activeOpId += 1;
      abortCurrent();
      if (phase !== 'idle') {
        updatePhase('idle');
      }
      return wasActive;
    },

    recoverOnShow() {
      if (Boolean(activeController) || isBusyScanPhase(phase)) {
        activeOpId += 1;
        abortCurrent();
        updatePhase('idle');
        return true;
      }
      return false;
    },
  };
}

/**
 * 將外部 `AbortSignal` 與客戶端逾時合併為單一 `AbortSignal`。
 * 用於保護雲端請求或圖片壓縮等非同步工作，確保強制退出或逾時皆可即時中止並釋放計時器。
 */
export function createLinkedAbortSignal(
  callerSignal?: AbortSignal,
  timeoutMs?: number,
): { signal: AbortSignal; didTimeout: () => boolean; cleanup: () => void } {
  const controller = createCompatibleAbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const onCallerAbort = () => {
    controller.abort();
  };

  if (callerSignal?.aborted) {
    controller.abort();
  } else if (callerSignal && typeof callerSignal.addEventListener === 'function') {
    callerSignal.addEventListener('abort', onCallerAbort);
  }

  if (typeof timeoutMs === 'number' && timeoutMs > 0 && !controller.signal.aborted) {
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  }

  const cleanup = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (callerSignal && typeof callerSignal.removeEventListener === 'function') {
      callerSignal.removeEventListener('abort', onCallerAbort);
    }
  };

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup,
  };
}
