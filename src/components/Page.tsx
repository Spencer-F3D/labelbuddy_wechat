import { Text, View } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { useI18n } from '../platform/i18n';
import { useApp } from '../store/AppStore';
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

function getCurrentRoutePath(): string {
  try {
    const pages = typeof Taro.getCurrentPages === 'function' ? Taro.getCurrentPages() : [];
    const last = pages[pages.length - 1] as { route?: string } | undefined;
    if (last?.route) return last.route;
    return Taro.getCurrentInstance()?.router?.path || '';
  } catch {
    return '';
  }
}

export function Page({ children, footer, className, showMenu = true }: PageProps) {
  const { t, language } = useI18n();
  const { settings } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);

  const profile = getLearnerProfile(settings.profileId);
  const profileName = profileDisplayName(profile.id, profile.name, language);
  const currentPath = getCurrentRoutePath();
  const en = language === 'en';

  useEffect(() => {
    try {
      Promise.resolve(
        Taro.setNavigationBarTitle({
          title: en ? 'LabelBuddy AI' : '營養放大鏡',
        }),
      ).catch(() => {});
    } catch {
      /* 忽略不支援的環境 */
    }
  }, [en]);

  const items: DrawerItem[] = [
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
      label: en ? 'Check Label' : '看營養標籤',
      hint: en ? 'Scan or paste nutrition label' : '拍照或貼上食品標籤',
    },
    {
      key: 'history',
      path: '/pages/history/index',
      icon: 'clock',
      label: t('menu.history'),
      hint: t('menu.history.hint'),
    },
    ...(profile.id === 'fitness'
      ? [
          {
            key: 'fitness',
            path: '/pages/fitness/index',
            icon: 'dumbbell' as IconName,
            label: en ? 'Fitness Zone' : '健身專區',
            hint: en ? 'Plan, workouts & macros' : '課表、訓練紀錄與熱量估算',
          },
        ]
      : []),
    {
      key: 'classroom',
      path: '/pages/classroom/index',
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
      key: 'health',
      path: '/pages/health/index',
      icon: 'heart-pulse',
      label: en ? 'Health Monitor' : '藍牙健康監測',
      hint: en ? 'Blood pressure, oximeter & thermometer' : '血壓計／血氧儀／體溫計連線',
    },
    {
      key: 'conditions',
      path: '/pages/settings/index',
      icon: 'sliders-horizontal',
      label: t('menu.conditions'),
      hint: t('menu.conditions.hint'),
    },
  ];

  const navigateTo = (targetPath: string) => {
    setMenuOpen(false);
    const normalizedCurrent = currentPath.startsWith('/') ? currentPath : `/${currentPath}`;
    if (normalizedCurrent === targetPath) return;

    const runNav = () => {
      if (targetPath === '/pages/index/index') {
        Taro.reLaunch({ url: targetPath });
        return;
      }
      // 從首頁進入子頁使用 navigateTo 保留返回鍵；子頁間互相切換改用 redirectTo，避免超過 10 層堆疊上限
      if (normalizedCurrent === '/pages/index/index' || normalizedCurrent === '/') {
        Taro.navigateTo({ url: targetPath });
      } else {
        Taro.redirectTo({ url: targetPath });
      }
    };

    if (typeof Taro.nextTick === 'function') {
      Taro.nextTick(runNav);
    } else {
      setTimeout(runNav, 0);
    }
  };

  const contentStyle: CSSProperties = footer
    ? { paddingBottom: 'calc(112px + env(safe-area-inset-bottom))' }
    : {};

  return (
    <View className={`min-h-screen w-full overflow-x-hidden bg-slate-100 flex flex-col lb-font-${settings.fontSize}`}>
      {showMenu ? (
        <View className="relative z-20 w-full bg-white border-b border-slate-200 px-[16px] py-[10px]">
          <View className="w-full max-w-[760px] mx-auto flex flex-row items-center justify-between gap-[10px]">
            <View
              className="min-h-[42px] px-[12px] rounded-[10px] bg-[#E6F1FB] border border-[#185FA5] flex flex-row items-center gap-[8px] shrink-0"
              hoverClass="opacity-80"
              hoverStayTime={100}
              onClick={() => setMenuOpen(true)}
            >
              <Icon name="menu" size={20} style={{ color: '#0C447C' }} />
              <Text className="text-[16px] font-black text-[#0C447C]">
                {t('app.menuTitle')}
              </Text>
            </View>
            <Text className="text-[15px] font-bold text-slate-500 min-w-0 text-right truncate">
              {profile.emoji} {profileName}
            </Text>
          </View>
        </View>
      ) : null}

      <View
        className={`relative z-10 w-full max-w-[760px] mx-auto flex-1 flex flex-col p-[16px] gap-[20px] ${className || ''}`}
        style={contentStyle}
      >
        {children}
      </View>

      {footer ? (
        <View
          className="fixed bottom-0 left-0 right-0 z-30 w-full p-[8px] bg-white border-t-4 border-blue-900"
          style={{
            paddingBottom: 'calc(8px + env(safe-area-inset-bottom))',
            boxShadow: '0 -8px 25px rgba(0,0,0,0.2)',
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
            className="w-[80%] max-w-[300px] h-full bg-white flex flex-col shadow-2xl"
            style={{ boxShadow: '4px 0 24px rgba(0,0,0,0.25)' }}
          >
            <View className="bg-[#185FA5] px-[16px] py-[16px] flex flex-row items-center justify-between">
              <View className="flex flex-row items-center gap-[10px]">
                <Icon name="sparkles" size={24} style={{ color: '#ffffff' }} />
                <View className="flex flex-col">
                  <Text className="text-[18px] font-black text-white leading-tight">
                    LabelBuddy AI
                  </Text>
                  <Text className="text-[14px] font-bold text-blue-100 leading-tight">
                    {t('app.menuTitle')}
                  </Text>
                </View>
              </View>
              <View className="p-[6px]" onClick={() => setMenuOpen(false)}>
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
                    className={`w-full min-h-[60px] px-[12px] py-[10px] rounded-[14px] border-[2px] flex flex-row items-center gap-[12px] ${
                      active
                        ? 'bg-[#185FA5] border-[#0C447C]'
                        : 'bg-slate-50 border-slate-300'
                    }`}
                    onClick={() => navigateTo(item.path)}
                  >
                    <View
                      className={`w-[38px] h-[38px] rounded-full flex items-center justify-center shrink-0 ${
                        active ? 'bg-blue-800' : 'bg-white border border-slate-300'
                      }`}
                    >
                      <Icon
                        name={item.icon}
                        size={20}
                        style={{ color: active ? '#ffffff' : '#185FA5' }}
                      />
                    </View>
                    <View className="flex flex-col flex-1 min-w-0">
                      <Text
                        className={`text-[17px] font-black leading-tight ${
                          active ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {item.label}
                      </Text>
                      <Text
                        className={`text-[13px] font-bold leading-snug ${
                          active ? 'text-blue-100' : 'text-slate-500'
                        }`}
                      >
                        {item.hint}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>

          {/* 右側半透明遮罩：點擊關閉 */}
          <View
            className="flex-1 h-full"
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
            onClick={() => setMenuOpen(false)}
          />
        </View>
      ) : null}
    </View>
  );
}

export default Page;
