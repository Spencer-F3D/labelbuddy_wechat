import { Text, View } from '@tarojs/components';
import { useDidHide, useDidShow } from '@tarojs/taro';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { TopBrandBar, getTopBrandBarMetrics } from './TopBrandBar';
import { PageTransitionOverlay, getPageTransitionMeta } from './PageTransitionOverlay';
import { useI18n } from '../platform/i18n';
import {
  HOME_ROUTE,
  clearActivePageTransition,
  completePageTransition,
  consumeNeedsSoftReveal,
  getActivePageTransition,
  getCurrentRoutePath,
  navigateFromDrawer,
  subscribePageTransition,
  type PageTransitionKind,
  type PageTransitionState,
} from '../platform/navigation';
import { useApp } from '../store/AppStore';
import { pick } from '../i18n/local';
import { getLearnerProfile } from '../lib/src/data/learnerProfiles';
import { profileDisplayName } from '../i18n/bilingual';

interface PageProps {
  children: ReactNode;
  /** 底部固定區（通常是主行動按鈕）；不傳則不預留底部空間 */
  footer?: ReactNode;
  /** 額外的內容 class */
  className?: string;
  /** 是否顯示頂部側邊選單按鈕（預設 true） */
  showMenu?: boolean;
}

interface DrawerItem {
  key: string;
  path: string;
  icon: IconName;
  label: string;
  hint: string;
}

export function Page({ children, footer, className, showMenu = true }: PageProps) {
  const { t, l, language } = useI18n();
  const { settings } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const [currentPath, setCurrentPath] = useState(() => getCurrentRoutePath());
  const normalizedCurrent = currentPath
    ? currentPath.startsWith('/')
      ? currentPath
      : `/${currentPath}`
    : HOME_ROUTE;
  const isHome = normalizedCurrent === HOME_ROUTE || normalizedCurrent === '/';

  const [initialTransition] = useState<PageTransitionState | null>(() => {
    const active = getActivePageTransition();
    if (!active || isHome) return null;
    return active.targetPath === normalizedCurrent ? active : null;
  });
  const [softReveal] = useState(() => (initialTransition ? false : consumeNeedsSoftReveal()));
  const [transitionState, setTransitionState] = useState<PageTransitionState | null>(() =>
    getActivePageTransition(),
  );
  const [arrivalCurtain, setArrivalCurtain] = useState<{
    id: number;
    targetPath: string;
    kind: PageTransitionKind;
    exiting: boolean;
  } | null>(() =>
    initialTransition && initialTransition.action !== 'navigateTo'
      ? {
          id: initialTransition.id,
          targetPath: initialTransition.targetPath,
          kind: initialTransition.kind,
          exiting: false,
        }
      : null,
  );
  const [showTopShimmer, setShowTopShimmer] = useState(() =>
    Boolean(initialTransition && initialTransition.action === 'navigateTo'),
  );
  const currentPathRef = useRef(currentPath);
  currentPathRef.current = currentPath;

  const profile = getLearnerProfile(settings.profileId);
  const profileName = profileDisplayName(profile.id, profile.name, language);
  const topMetrics = useMemo(() => getTopBrandBarMetrics(), []);

  useEffect(() => {
    return subscribePageTransition((nextState) => {
      setTransitionState(nextState);
    });
  }, []);

  useEffect(() => {
    if (!initialTransition) return;
    if (initialTransition.action === 'navigateTo') {
      completePageTransition(initialTransition.id);
      const shimmerTimer = setTimeout(() => {
        setShowTopShimmer(false);
      }, 290);
      return () => clearTimeout(shimmerTimer);
    }

    let exitTimer: ReturnType<typeof setTimeout> | null = null;
    const settleTimer = setTimeout(() => {
      completePageTransition(initialTransition.id);
      setArrivalCurtain((prev) => (prev ? { ...prev, exiting: true } : null));
      exitTimer = setTimeout(() => {
        setArrivalCurtain(null);
      }, 190);
    }, 110);

    return () => {
      clearTimeout(settleTimer);
      if (exitTimer !== null) clearTimeout(exitTimer);
    };
  }, [initialTransition]);

  useDidShow(() => {
    setMenuOpen((prev) => (prev ? false : prev));
    const nextPath = getCurrentRoutePath();
    if (nextPath && nextPath !== currentPathRef.current) {
      currentPathRef.current = nextPath;
      setCurrentPath(nextPath);
    }
    const resolvedNext = nextPath
      ? nextPath.startsWith('/')
        ? nextPath
        : `/${nextPath}`
      : HOME_ROUTE;
    if (resolvedNext === HOME_ROUTE || resolvedNext === '/') {
      clearActivePageTransition();
    }
  });

  useDidHide(() => {
    setMenuOpen((prev) => (prev ? false : prev));
  });

  const items: DrawerItem[] = useMemo(
    () => [
      {
        key: 'home',
        path: '/pages/index/index',
        icon: 'home',
        label: t('menu.home'),
        hint: t('menu.home.hint'),
      },
      {
        key: 'scan',
        path: '/pages/scan/index',
        icon: 'camera',
        label: l('menuScanLabel'),
        hint: l('menuScanHint'),
      },
      {
        key: 'history',
        path: '/pages/history/index',
        icon: 'clock',
        label: t('menu.history'),
        hint: t('menu.history.hint'),
      },
      {
        key: 'favorites',
        path: '/pages/favorites/index',
        icon: 'shield-check',
        label: pick(language, 'menuFavorites'),
        hint: pick(language, 'menuFavoritesHint'),
      },
      {
        key: 'health',
        path: '/subpackages/health/index',
        icon: 'heart-pulse',
        label: l('menuHealthLabel'),
        hint: l('menuHealthHint'),
      },
      ...(profile.id === 'fitness'
        ? [
            {
              key: 'fitness',
              path: '/subpackages/fitness/index',
              icon: 'dumbbell' as IconName,
              label: l('menuFitnessLabel'),
              hint: l('menuFitnessHint'),
            },
          ]
        : []),
      {
        key: 'classroom',
        path: '/subpackages/classroom/index',
        icon: 'graduation-cap',
        label: t('menu.classroom'),
        hint: t('menu.classroom.hint'),
      },
      {
        key: 'qa',
        path: '/pages/qa/index',
        icon: 'message-circle-question',
        label: t('menu.qa'),
        hint: t('menu.qa.hint'),
      },
      {
        key: 'conditions',
        path: '/pages/settings/index',
        icon: 'sliders-horizontal',
        label: t('menu.conditions'),
        hint: t('menu.conditions.hint'),
      },
    ],
    [t, l, language, profile.id],
  );

  const navigateTo = (targetPath: string) => {
    if (targetPath === normalizedCurrent) {
      setMenuOpen(false);
      return;
    }
    navigateFromDrawer(targetPath);
  };

  const entranceClass = initialTransition
    ? initialTransition.kind === 'result'
      ? 'lb-enter-result'
      : initialTransition.action === 'navigateTo'
        ? 'lb-enter-forward'
        : 'lb-enter-cross'
    : softReveal
      ? 'lb-page-soft-reveal'
      : '';

  const showHomeCoverOverlay = Boolean(isHome && transitionState?.coverHome);
  const showSubpageLeaveOverlay = Boolean(
    !isHome &&
      transitionState &&
      transitionState.action === 'redirectTo' &&
      transitionState.fromPath === normalizedCurrent,
  );
  const shimmerAccent = getPageTransitionMeta(normalizedCurrent).accent;

  const contentStyle: CSSProperties = footer
    ? { paddingBottom: 'calc(112px + env(safe-area-inset-bottom))' }
    : {};

  return (
    <View className={`min-h-screen w-full overflow-x-hidden bg-[#F7F5F0] flex flex-col lb-font-${settings.fontSize}`}>
      <TopBrandBar showBack={!isHome} />
      {showMenu ? (
        <>
          <View
            className="fixed left-0 right-0 z-30 w-full bg-white border-b border-[#E5E0D5] px-[16px] py-[10px]"
            style={{ top: `${topMetrics.totalHeight}px` }}
          >
            <View className="w-full max-w-[760px] mx-auto flex flex-row items-center justify-between gap-[10px]">
              <View
                className="min-h-[40px] px-[14px] rounded-full bg-[#EDF4FB] border border-[#BFD6EE] flex flex-row items-center gap-[8px] shrink-0"
                hoverClass="lb-press"
                hoverStayTime={100}
                onClick={() => setMenuOpen(true)}
              >
                <Icon name="menu" size={18} style={{ color: '#15528C' }} />
                <Text className="text-[15px] font-black text-[#15528C]">
                  {t('app.menuTitle')}
                </Text>
              </View>
              <View className="flex-1 min-w-0 max-w-[58%] flex justify-end">
                <View className="max-w-full px-[10px] py-[5px] rounded-full bg-[#F3F0E8]">
                  <Text className="block max-w-full text-[14px] font-bold text-[#3D4742] truncate">
                    {profile.emoji} {profileName}
                  </Text>
                </View>
              </View>
            </View>
          </View>
          <View className="w-full shrink-0" style={{ height: '61px' }} />
        </>
      ) : null}

      <View
        className={`relative z-10 w-full max-w-[760px] mx-auto flex-1 flex flex-col p-[16px] gap-[18px] ${entranceClass} ${className || ''}`}
        style={contentStyle}
      >
        {showTopShimmer ? (
          <View
            className="pointer-events-none fixed left-0 right-0 z-40 h-[3px] overflow-hidden"
            style={{ top: `${topMetrics.totalHeight}px` }}
          >
            <View
              className="w-[45%] h-full rounded-full lb-top-shimmer"
              style={{ backgroundColor: shimmerAccent }}
            />
          </View>
        ) : null}
        {children}
      </View>

      {footer ? (
        <View
          className="fixed bottom-0 left-0 right-0 z-30 w-full px-[16px] py-[10px] bg-white border-t border-[#E5E0D5]"
          style={{
            paddingBottom: 'calc(10px + env(safe-area-inset-bottom))',
            boxShadow: '0 -6px 20px rgba(28, 36, 33, 0.08)',
          }}
        >
          <View className="w-full max-w-[760px] mx-auto">{footer}</View>
        </View>
      ) : null}

      {/* ══ 側邊摺疊抽屜 ═════════════════════════════════════════ */}
      {showMenu && menuOpen ? (
        <View className="fixed inset-0 z-50 flex flex-row">
          {/* 左側選單面板 */}
          <View
            className="w-[80%] max-w-[300px] h-full bg-white flex flex-col shadow-2xl lb-drawer-panel"
            style={{ boxShadow: '4px 0 24px rgba(0,0,0,0.25)' }}
            onClick={(e) => e.stopPropagation?.()}
          >
            <View
              className="bg-[#15528C] px-[16px] pb-[18px] flex flex-row items-center justify-between"
              style={{ paddingTop: `${topMetrics.statusBarHeight + 14}px` }}
            >
              <View className="flex flex-row items-center gap-[10px]">
                <View className="w-[36px] h-[36px] rounded-[10px] bg-white/15 flex items-center justify-center">
                  <Icon name="sparkles" size={20} style={{ color: '#ffffff' }} />
                </View>
                <View className="flex flex-col">
                  <Text className="text-[18px] font-black text-white leading-tight">
                    LabelBuddy AI
                  </Text>
                  <Text className="text-[13px] font-bold text-blue-100 leading-tight">
                    {t('app.menuTitle')}
                  </Text>
                </View>
              </View>
              <View className="p-[6px]" hoverClass="lb-press" onClick={() => setMenuOpen(false)}>
                <Icon name="x" size={22} style={{ color: '#ffffff' }} />
              </View>
            </View>

            <View className="flex-1 overflow-y-auto p-[12px] flex flex-col gap-[8px]">
              {items.map((item) => {
                const normalizedCurrent = currentPath.startsWith('/')
                  ? currentPath
                  : `/${currentPath}`;
                const active = normalizedCurrent === item.path;
                return (
                  <View
                    key={item.key}
                    className={`w-full min-h-[54px] px-[12px] py-[10px] rounded-[14px] border flex flex-row items-center gap-[12px] ${
                      active
                        ? 'bg-[#15528C] border-[#15528C]'
                        : 'bg-[#F7F5F0] border-[#E5E0D5]'
                    }`}
                    hoverClass="lb-press"
                    hoverStayTime={100}
                    onClick={() => navigateTo(item.path)}
                  >
                    <View
                      className={`w-[36px] h-[36px] rounded-[10px] flex items-center justify-center shrink-0 ${
                        active ? 'bg-white/15' : 'bg-white border border-[#E5E0D5]'
                      }`}
                    >
                      <Icon
                        name={item.icon}
                        size={19}
                        style={{ color: active ? '#ffffff' : '#15528C' }}
                      />
                    </View>
                    <View className="flex flex-col flex-1 min-w-0 justify-center">
                      <Text
                        className={`text-[16px] font-black leading-tight break-words ${
                          active ? 'text-white' : 'text-[#1C2421]'
                        }`}
                      >
                        {item.label}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>

          {/* 右側半透明遮罩：點擊關閉 */}
          <View
            className="flex-1 h-full lb-drawer-backdrop"
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
            onClick={() => setMenuOpen(false)}
          />
        </View>
      ) : null}

      {/* ══ 雙面無縫轉場幕（消除跨頁 redirectTo 閃現主頁） ═════════ */}
      {showHomeCoverOverlay && transitionState ? (
        <PageTransitionOverlay
          targetPath={transitionState.targetPath}
          kind={transitionState.kind}
        />
      ) : showSubpageLeaveOverlay && transitionState ? (
        <PageTransitionOverlay
          targetPath={transitionState.targetPath}
          kind={transitionState.kind}
        />
      ) : arrivalCurtain ? (
        <PageTransitionOverlay
          targetPath={arrivalCurtain.targetPath}
          kind={arrivalCurtain.kind}
          exiting={arrivalCurtain.exiting}
        />
      ) : null}
    </View>
  );
}

export default Page;
