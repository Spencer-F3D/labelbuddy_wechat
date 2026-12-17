/**
 * 統一防連點導覽層（零 `@tarojs/taro` 依賴，支援 Node 單元測試注入 adapter）。
 *
 * 【設計原則】
 *   1. 全程採用微信原生 60fps 滑動轉場（0ms JS 延遲直接觸發，絕不預先將頁面淡出至 opacity: 0）。
 *   2. 無論來自按鈕或側邊抽屜，只要目標已存在於目前頁面棧即直接 `navigateBack({ delta })`
 *      彈回已繪製實例（零新 WebView、零白屏）；新頁面使用原生 `navigateTo` 右滑進入，
 *      僅在接近 10 層棧上限或明確 `replace` 時降級 `redirectTo`。
 *   3. 使用 320ms 冷卻窗口（`NAV_COOLDOWN_MS`）覆蓋真機完整原生滑動期間，防止
 *      `wx.navigateTo` 的 `complete` 提早觸發而造成連點中斷動畫或重複推頁。
 *   4. 僅對無原生滑動動畫的 `redirectTo` / `reLaunch` 標記 `softReveal`，讓新頁面以極輕柔
 *      透明度過渡；`navigateTo` / `navigateBack` 不疊加額外 CSS 位移或透明度歸零。
 */

export const HOME_ROUTE = '/pages/index/index';
const ONBOARDING_ROUTE = '/pages/onboarding/index';
const DEFAULT_MAX_STACK_DEPTH = 9;
const NAV_COOLDOWN_MS = 320;
const SAFETY_UNLOCK_MS = 350;
const SOFT_REVEAL_TTL_MS = 1200;
const PENDING_SCROLL_TTL_MS = 8000;
export const CROSS_REDIRECT_DELAY_MS = 0;
const TRANSITION_SAFETY_MS = 600;

export type NavigationMode = 'push' | 'drawer' | 'replace' | 'relaunch';
export type PageTransitionKind = 'slide' | 'rise' | 'result' | 'camera';

export interface PageTransitionState {
  id: number;
  kind: PageTransitionKind;
  fromPath: string;
  targetPath: string;
  action: 'navigateTo' | 'redirectTo' | 'reLaunch';
  coverHome: boolean;
  startedAt: number;
}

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
let cooldownUntil = 0;
let unlockTimer: ReturnType<typeof setTimeout> | null = null;
let pendingSoftRevealAt = 0;
let pendingScanScrollSelector = '';
let pendingScanScrollAt = 0;
let activeTransition: PageTransitionState | null = null;
let transitionSeq = 0;
let transitionSafetyTimer: ReturnType<typeof setTimeout> | null = null;
let pendingRedirectTimer: ReturnType<typeof setTimeout> | null = null;
const transitionListeners = new Set<(state: PageTransitionState | null) => void>();

function clearTransitionTimers(): void {
  if (transitionSafetyTimer !== null) {
    clearTimeout(transitionSafetyTimer);
    transitionSafetyTimer = null;
  }
  if (pendingRedirectTimer !== null) {
    clearTimeout(pendingRedirectTimer);
    pendingRedirectTimer = null;
  }
}

function notifyTransitionListeners(): void {
  for (const listener of Array.from(transitionListeners)) {
    try {
      listener(activeTransition);
    } catch {
      /* 忽略個別訂閱端錯誤，避免阻斷導覽 */
    }
  }
}

export function resolvePageTransitionKind(
  targetPath: string,
  _action?: 'navigateTo' | 'redirectTo' | 'reLaunch',
): PageTransitionKind {
  const normalized = normalizeRoutePath(targetPath);
  if (normalized === '/pages/camera/index') return 'camera';
  if (normalized === '/pages/result/index') return 'result';
  if (
    normalized === '/pages/history/index' ||
    normalized === '/pages/favorites/index' ||
    normalized === '/pages/settings/index' ||
    normalized === '/subpackages/privacy/index'
  ) {
    return 'slide';
  }
  return 'rise';
}

export function getActivePageTransition(
  nowFn: () => number = () => Date.now(),
): PageTransitionState | null {
  if (!activeTransition) return null;
  const elapsed = nowFn() - activeTransition.startedAt;
  if (elapsed < 0 || elapsed > TRANSITION_SAFETY_MS) {
    clearActivePageTransition();
    return null;
  }
  return activeTransition;
}

export function subscribePageTransition(
  listener: (state: PageTransitionState | null) => void,
): () => void {
  transitionListeners.add(listener);
  return () => {
    transitionListeners.delete(listener);
  };
}

export function completePageTransition(id?: number): void {
  if (!activeTransition) return;
  if (id !== undefined && activeTransition.id !== id) return;
  if (transitionSafetyTimer !== null) {
    clearTimeout(transitionSafetyTimer);
    transitionSafetyTimer = null;
  }
  activeTransition = null;
  notifyTransitionListeners();
}

export function clearActivePageTransition(): void {
  clearTransitionTimers();
  if (!activeTransition) return;
  activeTransition = null;
  notifyTransitionListeners();
}

function startPageTransition(
  state: Omit<PageTransitionState, 'id'>,
): PageTransitionState {
  clearTransitionTimers();
  const next: PageTransitionState = {
    ...state,
    id: ++transitionSeq,
  };
  activeTransition = next;
  transitionSafetyTimer = setTimeout(() => {
    transitionSafetyTimer = null;
    if (activeTransition?.id === next.id) {
      activeTransition = null;
      notifyTransitionListeners();
    }
  }, TRANSITION_SAFETY_MS);
  notifyTransitionListeners();
  return next;
}

function clearUnlockTimer(): void {
  if (unlockTimer !== null) {
    clearTimeout(unlockTimer);
    unlockTimer = null;
  }
}

export function resetNavigationLock(): void {
  clearUnlockTimer();
  inFlight = false;
  cooldownUntil = 0;
}

export function resetPageTransitions(): void {
  pendingSoftRevealAt = 0;
  clearActivePageTransition();
}

export function requestPendingScanScrollTarget(
  selector: string,
  nowFn: () => number = () => Date.now(),
): void {
  const clean = (selector || '').trim();
  if (!clean) return;
  pendingScanScrollSelector = clean;
  pendingScanScrollAt = nowFn();
}

export function consumePendingScanScrollTarget(
  nowFn: () => number = () => Date.now(),
): string | null {
  const selector = pendingScanScrollSelector;
  const ts = pendingScanScrollAt;
  pendingScanScrollSelector = '';
  pendingScanScrollAt = 0;
  if (!selector || !ts) return null;
  const elapsed = nowFn() - ts;
  return elapsed >= 0 && elapsed <= PENDING_SCROLL_TTL_MS ? selector : null;
}

export function resetPendingScanScrollTarget(): void {
  pendingScanScrollSelector = '';
  pendingScanScrollAt = 0;
}

export function consumeNeedsSoftReveal(nowFn: () => number = () => Date.now()): boolean {
  const ts = pendingSoftRevealAt;
  pendingSoftRevealAt = 0;
  if (!ts) return false;
  const elapsed = nowFn() - ts;
  return elapsed >= 0 && elapsed <= SOFT_REVEAL_TTL_MS;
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

  const homeIdx = stack.indexOf(HOME_ROUTE);

  if (target === HOME_ROUTE) {
    if (homeIdx >= 0) {
      const delta = stack.length - 1 - homeIdx;
      return delta > 0 ? { action: 'navigateBack', delta } : { action: 'noop' };
    }
    return { action: 'reLaunch', url: HOME_ROUTE };
  }

  // 若主頁已在棧內：從主頁進子頁走 navigateTo，子頁之間切換走 redirectTo，維持 [HOME, target] 兩層堆疊，
  // 讓系統左上角返回鍵／側滑手勢在任何子頁按下都直接回到主頁。
  if (homeIdx >= 0) {
    if (current === HOME_ROUTE && mode !== 'replace') {
      const maxDepth = params.maxStackDepth ?? DEFAULT_MAX_STACK_DEPTH;
      if (stack.length >= maxDepth) {
        return { action: 'redirectTo', url: target };
      }
      return { action: 'navigateTo', url: target };
    }
    return { action: 'redirectTo', url: target };
  }

  // 棧內不含主頁時的保護例外：首次引導中開啟私隱條款，允許安全退回引導頁不丟失進度
  if (current === ONBOARDING_ROUTE && mode !== 'replace') {
    return { action: 'navigateTo', url: target };
  }

  const existingIdx = stack.lastIndexOf(target);
  if (existingIdx >= 0) {
    const delta = stack.length - 1 - existingIdx;
    if (delta > 0) {
      return { action: 'navigateBack', delta };
    }
    return { action: 'noop' };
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
    cooldownMs?: number;
    crossRedirectDelayMs?: number;
  },
): NavigationDispatchStatus {
  const adapter = options?.adapter ?? getDefaultAdapter();
  const nowFn = adapter.now ?? (() => Date.now());
  const now = nowFn();
  const normalizedTarget = normalizeRoutePath(targetPath);
  if (!normalizedTarget) return 'noop';

  const forceReLaunch = options?.mode === 'relaunch';
  if (!forceReLaunch && (inFlight || now < cooldownUntil)) {
    return 'locked';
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

  const cooldownMs = Math.max(0, options?.cooldownMs ?? NAV_COOLDOWN_MS);
  inFlight = true;
  cooldownUntil = now + cooldownMs;
  clearUnlockTimer();
  unlockTimer = setTimeout(() => {
    unlockTimer = null;
    inFlight = false;
  }, SAFETY_UNLOCK_MS);

  const releaseInFlight = () => {
    clearUnlockTimer();
    inFlight = false;
  };

  if (plan.action === 'redirectTo' || plan.action === 'reLaunch') {
    pendingSoftRevealAt = now;
  } else {
    pendingSoftRevealAt = 0;
  }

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
            releaseInFlight();
            opts.complete?.();
          },
        }),
      ).catch(() => {
        releaseInFlight();
      });
      return true;
    } catch {
      releaseInFlight();
      return false;
    }
  };

  if (plan.action === 'navigateBack') {
    clearActivePageTransition();
    const ok = invoke(adapter.navigateBack, {
      delta: plan.delta ?? 1,
      fail: () => {
        pendingSoftRevealAt = nowFn();
        invoke(adapter.reLaunch, { url: HOME_ROUTE });
      },
    });
    if (!ok) {
      releaseInFlight();
      cooldownUntil = 0;
      return 'unavailable';
    }
    return 'navigateBack';
  }

  const normalizedStack = stackRoutes.map(normalizeRoutePath).filter(Boolean);
  const fromPath = normalizedStack.length > 0 ? normalizedStack[normalizedStack.length - 1] : '';

  if (plan.action === 'navigateTo') {
    const url = plan.url ?? normalizedTarget;
    if (typeof adapter.navigateTo !== 'function') {
      releaseInFlight();
      cooldownUntil = 0;
      return 'unavailable';
    }
    startPageTransition({
      kind: resolvePageTransitionKind(url, 'navigateTo'),
      fromPath,
      targetPath: url,
      action: 'navigateTo',
      coverHome: false,
      startedAt: now,
    });
    const ok = invoke(adapter.navigateTo, {
      url,
      fail: () => {
        pendingSoftRevealAt = nowFn();
        invoke(adapter.redirectTo, { url });
      },
    });
    if (!ok) {
      clearActivePageTransition();
      releaseInFlight();
      cooldownUntil = 0;
      return 'unavailable';
    }
    return 'navigateTo';
  }

  if (plan.action === 'redirectTo') {
    const url = plan.url ?? normalizedTarget;
    if (typeof adapter.redirectTo !== 'function') {
      releaseInFlight();
      cooldownUntil = 0;
      return 'unavailable';
    }
    const coverHome = normalizedStack.includes(HOME_ROUTE);
    startPageTransition({
      kind: resolvePageTransitionKind(url, 'redirectTo'),
      fromPath,
      targetPath: url,
      action: 'redirectTo',
      coverHome,
      startedAt: now,
    });
    const delayMs = options?.crossRedirectDelayMs ?? CROSS_REDIRECT_DELAY_MS;
    if (delayMs > 0) {
      pendingRedirectTimer = setTimeout(() => {
        pendingRedirectTimer = null;
        const ok = invoke(adapter.redirectTo, { url });
        if (!ok) {
          clearActivePageTransition();
          releaseInFlight();
          cooldownUntil = 0;
        }
      }, delayMs);
      return 'redirectTo';
    }
    const ok = invoke(adapter.redirectTo, { url });
    if (!ok) {
      clearActivePageTransition();
      releaseInFlight();
      cooldownUntil = 0;
      return 'unavailable';
    }
    return 'redirectTo';
  }

  const url = plan.url ?? normalizedTarget;
  if (typeof adapter.reLaunch !== 'function') {
    releaseInFlight();
    cooldownUntil = 0;
    return 'unavailable';
  }
  startPageTransition({
    kind: resolvePageTransitionKind(url, 'reLaunch'),
    fromPath,
    targetPath: url,
    action: 'reLaunch',
    coverHome: false,
    startedAt: now,
  });
  const ok = invoke(adapter.reLaunch, { url });
  if (!ok) {
    clearActivePageTransition();
    releaseInFlight();
    cooldownUntil = 0;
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
  options?: { cooldownMs?: number },
): NavigationDispatchStatus {
  const resolved = adapter ?? getDefaultAdapter();
  const nowFn = resolved.now ?? (() => Date.now());
  const now = nowFn();
  const routes = getStackRoutes(resolved);
  const homeIdx = routes.indexOf(HOME_ROUTE);
  const current = routes.length > 0 ? routes[routes.length - 1] : '';

  if (homeIdx >= 0 && current === HOME_ROUTE) {
    return 'noop';
  }

  const canStepBackToHome = homeIdx >= 0 && typeof resolved.navigateBack === 'function';
  const canStepBackToOnboarding =
    homeIdx < 0 &&
    routes.length > 1 &&
    routes[0] === ONBOARDING_ROUTE &&
    typeof resolved.navigateBack === 'function';

  if (canStepBackToHome || canStepBackToOnboarding) {
    if (inFlight || now < cooldownUntil) return 'locked';
    const cooldownMs = Math.max(0, options?.cooldownMs ?? NAV_COOLDOWN_MS);
    const delta = canStepBackToHome ? Math.max(1, routes.length - 1 - homeIdx) : 1;
    inFlight = true;
    cooldownUntil = now + cooldownMs;
    pendingSoftRevealAt = 0;
    clearActivePageTransition();
    clearUnlockTimer();
    unlockTimer = setTimeout(() => {
      unlockTimer = null;
      inFlight = false;
    }, SAFETY_UNLOCK_MS);

    try {
      Promise.resolve(
        resolved.navigateBack?.({
          delta,
          fail: () => {
            resetNavigationLock();
            navigateSmooth(fallbackUrl, {
              mode: 'relaunch',
              adapter: resolved,
              cooldownMs,
            });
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
      cooldownUntil = 0;
      return 'unavailable';
    }
  }
  return navigateSmooth(fallbackUrl, {
    mode: 'relaunch',
    adapter: resolved,
    cooldownMs: options?.cooldownMs,
  });
}
