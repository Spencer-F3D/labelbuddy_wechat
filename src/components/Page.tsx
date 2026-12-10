import { Text, View } from '@tarojs/components';
import Taro, { useDidHide, useDidShow } from '@tarojs/taro';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { useI18n } from '../platform/i18n';
import {
  consumePageEnterDirection,
  getCurrentRoutePath,
  navigateFromDrawer,
  subscribePageTransition,
  type PageTransitionDirection,
} from '../platform/navigation';
import { useApp } from '../store/AppStore';
import { pick } from '../i18n/local';
import { getLearnerProfile } from '../lib/src/data/learnerProfiles';
import { profileDisplayName } from '../lib/src/data/bilingualContent';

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
  const [enterAnim, setEnterAnim] = useState<{ dir: PageTransitionDirection; seq: number }>(() => ({
    dir: consumePageEnterDirection('forward'),
    seq: 0,
  }));
  const [leaveDir, setLeaveDir] = useState<PageTransitionDirection | null>(null);
  const appliedTitleLangRef = useRef<string>('zh-TW');
  const currentPathRef = useRef(currentPath);
  currentPathRef.current = currentPath;
  const wasHiddenRef = useRef(false);
  const leaveResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const profile = getLearnerProfile(settings.profileId);
  const profileName = profileDisplayName(profile.id, profile.name, language);

  const clearLeaveResetTimer = () => {
    if (leaveResetTimerRef.current !== null) {
      clearTimeout(leaveResetTimerRef.current);
      leaveResetTimerRef.current = null;
    }
  };

  useEffect(() => {
    const unsubscribe = subscribePageTransition((ev) => {
      if (wasHiddenRef.current) return;
      if (ev.fromRoute && currentPathRef.current && ev.fromRoute !== currentPathRef.current) {
        return;
      }
      clearLeaveResetTimer();
      setLeaveDir(ev.direction);
      leaveResetTimerRef.current = setTimeout(() => {
        leaveResetTimerRef.current = null;
        setLeaveDir(null);
      }, 380);
    });
    return () => {
      unsubscribe();
      clearLeaveResetTimer();
    };
  }, []);

  useDidShow(() => {
    clearLeaveResetTimer();
    setLeaveDir(null);
    setMenuOpen(false);
    const nextPath = getCurrentRoutePath();
    if (nextPath && nextPath !== currentPathRef.current) {
      currentPathRef.current = nextPath;
      setCurrentPath(nextPath);
    }
    if (wasHiddenRef.current) {
      wasHiddenRef.current = false;
      const dir = consumePageEnterDirection('back');
      setEnterAnim((prev) => ({ dir, seq: prev.seq + 1 }));
    }
    if (language !== appliedTitleLangRef.current) {
      appliedTitleLangRef.current = language;
      try {
        Promise.resolve(
          Taro.setNavigationBarTitle({
            title: l('appBrandTitle'),
          }),
        ).catch(() => {});
      } catch {
        /* 忽略不支援的環境 */
      }
    }
  });

  useDidHide(() => {
    clearLeaveResetTimer();
    wasHiddenRef.current = true;
    setLeaveDir(null);
    setMenuOpen(false);
  });

  useEffect(() => {
    if (language === appliedTitleLangRef.current) return;
    appliedTitleLangRef.current = language;
    try {
      Promise.resolve(
        Taro.setNavigationBarTitle({
          title: l('appBrandTitle'),
        }),
      ).catch(() => {});
    } catch {
      /* 忽略不支援的環境 */
    }
  }, [language, l]);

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
    setMenuOpen(false);
    navigateFromDrawer(targetPath);
  };

  const animSlot = enterAnim.seq % 2 === 0 ? 'a' : 'b';
  const pageAnimClass = leaveDir
    ? leaveDir === 'back'
      ? 'lb-page-leave-back'
      : 'lb-page-leave-fwd'
    : enterAnim.dir === 'back'
      ? `lb-page-enter-back-${animSlot}`
      : `lb-page-enter-fwd-${animSlot}`;
  const footerAnimClass = leaveDir ? 'lb-footer-leave' : `lb-footer-enter-${animSlot}`;

  const contentStyle: CSSProperties = footer
    ? { paddingBottom: 'calc(112px + env(safe-area-inset-bottom))' }
    : {};

  return (
    <View className={`min-h-screen w-full overflow-x-hidden bg-[#F7F5F0] flex flex-col lb-font-${settings.fontSize}`}>
      {showMenu ? (
        <View className="relative z-20 w-full bg-white border-b border-[#E5E0D5] px-[16px] py-[10px]">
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
            <View className="px-[10px] py-[5px] rounded-full bg-[#F3F0E8] max-w-[55%]">
              <Text className="text-[14px] font-bold text-[#3D4742] truncate">
                {profile.emoji} {profileName}
              </Text>
            </View>
          </View>
        </View>
      ) : null}

      <View
        className={`relative z-10 w-full max-w-[760px] mx-auto flex-1 flex flex-col p-[16px] gap-[18px] ${pageAnimClass} ${className || ''}`}
        style={contentStyle}
      >
        {children}
      </View>

      {footer ? (
        <View
          className={`fixed bottom-0 left-0 right-0 z-30 w-full px-[16px] py-[10px] bg-white border-t border-[#E5E0D5] ${footerAnimClass}`}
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
            <View className="bg-[#15528C] px-[16px] py-[18px] flex flex-row items-center justify-between">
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
                        className={`text-[16px] font-black leading-tight ${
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
    </View>
  );
}

export default Page;
