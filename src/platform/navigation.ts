/**
 * 統一防連點導覽層（零 `@tarojs/taro` 依賴，支援 Node 單元測試注入 adapter）。
 *
 * 【解決的問題】
 *   1. 抽屜或按鈕快速連續點擊時重複觸發 `navigateTo`，造成疊層或卡頓。
 *   2. 回到首頁原本一律 `reLaunch`，會銷毀整個頁面棧並重建首頁；改為優先
 *      `navigateBack({ delta })` 直接彈回已存活首頁，零重建。
 *   3. 接近微信 10 層頁面棧上限時自動降級為 `redirectTo`，避免靜默失敗。
 */

export const HOME_ROUTE = '/pages/index/index';
const DEFAULT_MAX_STACK_DEPTH = 9;
const SAME_TARGET_DEBOUNCE_MS = 220;
const SAFETY_UNLOCK_MS = 350;

export type NavigationMode = 'push' | 'drawer' | 'replace' | 'relaunch';

export interface NavCallbackOptions {
  url?: string;
  delta?: number;
  fail?: (err?: unknown) => void;
  complete?: () => void;
}

export interface NavigationRuntimeAdapter {
  getCurrentPages?: () => Array<{ route?: string }>;
  navigateTo?: (opts: NavCallbackOptions) => unknown;
  redirectTo?: (opts: NavCallbackOptions) => unknown;
  navigateBack?: (opts: NavCallbackOptions) => unknown;
  reLaunch?: (opts: NavCallbackOptions) => unknown;
  now?: () => number;
}

export interface PlannedNavigationAction {
  action: 'noop' | 'navigateTo' | 'redirectTo' | 'navigateBack' | 'reLaunch';
  url?: string;
  delta?: number;
}

export type NavigationDispatchStatus =
  | 'locked'
  | 'noop'
  | 'navigateTo'
  | 'redirectTo'
  | 'navigateBack'
  | 'reLaunch'
  | 'unavailable';

let inFlight = false;
let lastTarget = '';
let lastNavAt = 0;
let unlockTimer: ReturnType<typeof setTimeout> | null = null;

function clearUnlockTimer(): void {
  if (unlockTimer !== null) {
    clearTimeout(unlockTimer);
    unlockTimer = null;
  }
}

export function resetNavigationLock(): void {
  clearUnlockTimer();
  inFlight = false;
  lastTarget = '';
  lastNavAt = 0;
}

export function normalizeRoutePath(path: string): string {
  const clean = (path || '').split('?')[0].trim();
  if (!clean) return '';
  return clean.startsWith('/') ? clean : `/${clean}`;
}

function getDefaultAdapter(): NavigationRuntimeAdapter {
  const g = globalThis as any;
  const wxObj = g?.wx;
  return {
    getCurrentPages:
      typeof g?.getCurrentPages === 'function' ? g.getCurrentPages : undefined,
    navigateTo:
      typeof wxObj?.navigateTo === 'function' ? wxObj.navigateTo.bind(wxObj) : undefined,
    redirectTo:
      typeof wxObj?.redirectTo === 'function' ? wxObj.redirectTo.bind(wxObj) : undefined,
    navigateBack:
      typeof wxObj?.navigateBack === 'function' ? wxObj.navigateBack.bind(wxObj) : undefined,
    reLaunch:
      typeof wxObj?.reLaunch === 'function' ? wxObj.reLaunch.bind(wxObj) : undefined,
    now: () => Date.now(),
  };
}

function getStackRoutes(adapter: NavigationRuntimeAdapter): string[] {
  try {
    const pages = typeof adapter.getCurrentPages === 'function' ? adapter.getCurrentPages() : [];
    if (!Array.isArray(pages)) return [];
    return pages
      .map((p) => normalizeRoutePath(p?.route || ''))
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function getCurrentRoutePath(adapter?: NavigationRuntimeAdapter): string {
  const resolved = adapter ?? getDefaultAdapter();
  const routes = getStackRoutes(resolved);
  return routes.length > 0 ? routes[routes.length - 1] : '';
}

export function planNavigationAction(params: {
  targetPath: string;
  stackRoutes: string[];
  mode?: NavigationMode;
  maxStackDepth?: number;
}): PlannedNavigationAction {
  const target = normalizeRoutePath(params.targetPath);
  if (!target) return { action: 'noop' };

  const mode = params.mode ?? 'push';
  if (mode === 'relaunch') {
    return { action: 'reLaunch', url: target };
  }

  const stack = params.stackRoutes.map(normalizeRoutePath).filter(Boolean);
  const current = stack.length > 0 ? stack[stack.length - 1] : '';
  if (current && current === target) {
    return { action: 'noop' };
  }

  if (target === HOME_ROUTE) {
    const homeIdx = stack.lastIndexOf(HOME_ROUTE);
    if (homeIdx >= 0) {
      const delta = stack.length - 1 - homeIdx;
      if (delta > 0) {
        return { action: 'navigateBack', delta };
      }
      return { action: 'noop' };
    }
    return { action: 'reLaunch', url: HOME_ROUTE };
  }

  if (mode === 'drawer') {
    if (!current || current === HOME_ROUTE) {
      return { action: 'navigateTo', url: target };
    }
    return { action: 'redirectTo', url: target };
  }

  if (mode === 'replace') {
    return { action: 'redirectTo', url: target };
  }

  const maxDepth = params.maxStackDepth ?? DEFAULT_MAX_STACK_DEPTH;
  if (stack.length >= maxDepth) {
    return { action: 'redirectTo', url: target };
  }
  return { action: 'navigateTo', url: target };
}

export function navigateSmooth(
  targetPath: string,
  options?: {
    mode?: NavigationMode;
    adapter?: NavigationRuntimeAdapter;
  },
): NavigationDispatchStatus {
  const adapter = options?.adapter ?? getDefaultAdapter();
  const nowFn = adapter.now ?? (() => Date.now());
  const now = nowFn();
  const normalizedTarget = normalizeRoutePath(targetPath);
  if (!normalizedTarget) return 'noop';

  const forceReLaunch = options?.mode === 'relaunch';
  if (!forceReLaunch) {
    if (inFlight) return 'locked';
    if (normalizedTarget === lastTarget && now - lastNavAt < SAME_TARGET_DEBOUNCE_MS) {
      return 'locked';
    }
  }

  const stackRoutes = getStackRoutes(adapter);
  const plan = planNavigationAction({
    targetPath: normalizedTarget,
    stackRoutes,
    mode: options?.mode,
  });

  if (plan.action === 'noop') {
    return 'noop';
  }

  const releaseLock = () => {
    clearUnlockTimer();
    inFlight = false;
  };

  inFlight = true;
  lastTarget = normalizedTarget;
  lastNavAt = now;
  clearUnlockTimer();
  unlockTimer = setTimeout(() => {
    unlockTimer = null;
    inFlight = false;
  }, SAFETY_UNLOCK_MS);

  const invoke = (
    fn: ((opts: NavCallbackOptions) => unknown) | undefined,
    opts: NavCallbackOptions,
  ): boolean => {
    if (typeof fn !== 'function') {
      return false;
    }
    try {
      Promise.resolve(
        fn({
          ...opts,
          complete: () => {
            releaseLock();
            opts.complete?.();
          },
        }),
      ).catch(() => {
        releaseLock();
      });
      return true;
    } catch {
      releaseLock();
      return false;
    }
  };

  if (plan.action === 'navigateBack') {
    const ok = invoke(adapter.navigateBack, {
      delta: plan.delta ?? 1,
      fail: () => {
        invoke(adapter.reLaunch, { url: HOME_ROUTE });
      },
    });
    if (!ok) {
      releaseLock();
      return 'unavailable';
    }
    return 'navigateBack';
  }

  if (plan.action === 'navigateTo') {
    const url = plan.url ?? normalizedTarget;
    const ok = invoke(adapter.navigateTo, {
      url,
      fail: () => {
        invoke(adapter.redirectTo, { url });
      },
    });
    if (!ok) {
      releaseLock();
      return 'unavailable';
    }
    return 'navigateTo';
  }

  if (plan.action === 'redirectTo') {
    const url = plan.url ?? normalizedTarget;
    const ok = invoke(adapter.redirectTo, { url });
    if (!ok) {
      releaseLock();
      return 'unavailable';
    }
    return 'redirectTo';
  }

  const url = plan.url ?? normalizedTarget;
  const ok = invoke(adapter.reLaunch, { url });
  if (!ok) {
    releaseLock();
    return 'unavailable';
  }
  return 'reLaunch';
}

export function navigateToPage(
  url: string,
  adapter?: NavigationRuntimeAdapter,
): NavigationDispatchStatus {
  return navigateSmooth(url, { mode: 'push', adapter });
}

export function navigateFromDrawer(
  url: string,
  adapter?: NavigationRuntimeAdapter,
): NavigationDispatchStatus {
  return navigateSmooth(url, { mode: 'drawer', adapter });
}

export function navigateToHome(options?: {
  forceReLaunch?: boolean;
  adapter?: NavigationRuntimeAdapter;
}): NavigationDispatchStatus {
  return navigateSmooth(HOME_ROUTE, {
    mode: options?.forceReLaunch ? 'relaunch' : 'push',
    adapter: options?.adapter,
  });
}

export function navigateBackSafe(
  fallbackUrl = HOME_ROUTE,
  adapter?: NavigationRuntimeAdapter,
): NavigationDispatchStatus {
  const resolved = adapter ?? getDefaultAdapter();
  const routes = getStackRoutes(resolved);
  if (routes.length > 1 && typeof resolved.navigateBack === 'function') {
    if (inFlight) return 'locked';
    inFlight = true;
    clearUnlockTimer();
    unlockTimer = setTimeout(() => {
      unlockTimer = null;
      inFlight = false;
    }, SAFETY_UNLOCK_MS);

    try {
      Promise.resolve(
        resolved.navigateBack({
          delta: 1,
          fail: () => {
            resetNavigationLock();
            navigateSmooth(fallbackUrl, { mode: 'relaunch', adapter: resolved });
          },
          complete: () => {
            clearUnlockTimer();
            inFlight = false;
          },
        }),
      ).catch(() => {
        clearUnlockTimer();
        inFlight = false;
      });
      return 'navigateBack';
    } catch {
      clearUnlockTimer();
      inFlight = false;
    }
  }
  return navigateSmooth(fallbackUrl, { mode: 'relaunch', adapter: resolved });
}
