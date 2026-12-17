import { Text, View } from '@tarojs/components';
import { Icon, type IconName } from './Icon';
import { useI18n } from '../platform/i18n';
import {
  normalizeRoutePath,
  type PageTransitionKind,
} from '../platform/navigation';

export interface PageTransitionMeta {
  icon: IconName;
  accent: string;
  softBg: string;
  dark?: boolean;
  labelKey:
    | 'camera'
    | 'scan'
    | 'result'
    | 'history'
    | 'favorites'
    | 'health'
    | 'fitness'
    | 'classroom'
    | 'qa'
    | 'settings'
    | 'privacy'
    | 'default';
}

const ROUTE_META: Record<string, PageTransitionMeta> = {
  '/pages/camera/index': {
    icon: 'camera',
    accent: '#60A5FA',
    softBg: 'rgba(24, 95, 165, 0.28)',
    dark: true,
    labelKey: 'camera',
  },
  '/pages/scan/index': {
    icon: 'camera',
    accent: '#185FA5',
    softBg: '#E6F0FA',
    labelKey: 'scan',
  },
  '/pages/result/index': {
    icon: 'sparkles',
    accent: '#15803D',
    softBg: '#E6F6EC',
    labelKey: 'result',
  },
  '/pages/history/index': {
    icon: 'clock',
    accent: '#0F766E',
    softBg: '#E6F5F3',
    labelKey: 'history',
  },
  '/pages/favorites/index': {
    icon: 'shield-check',
    accent: '#047857',
    softBg: '#E5F5EE',
    labelKey: 'favorites',
  },
  '/subpackages/health/index': {
    icon: 'heart-pulse',
    accent: '#B91C1C',
    softBg: '#FCEBEB',
    labelKey: 'health',
  },
  '/subpackages/fitness/index': {
    icon: 'dumbbell',
    accent: '#4338CA',
    softBg: '#EEF0FF',
    labelKey: 'fitness',
  },
  '/subpackages/classroom/index': {
    icon: 'graduation-cap',
    accent: '#B45309',
    softBg: '#FEF3E2',
    labelKey: 'classroom',
  },
  '/pages/qa/index': {
    icon: 'message-circle-question',
    accent: '#0369A1',
    softBg: '#E6F3FA',
    labelKey: 'qa',
  },
  '/pages/settings/index': {
    icon: 'sliders-horizontal',
    accent: '#475569',
    softBg: '#EEF2F6',
    labelKey: 'settings',
  },
  '/subpackages/privacy/index': {
    icon: 'shield-check',
    accent: '#334155',
    softBg: '#EEF2F6',
    labelKey: 'privacy',
  },
};

const FALLBACK_META: PageTransitionMeta = {
  icon: 'sparkles',
  accent: '#185FA5',
  softBg: '#E6F0FA',
  labelKey: 'default',
};

export function getPageTransitionMeta(routePath: string): PageTransitionMeta {
  const normalized = normalizeRoutePath(routePath);
  return ROUTE_META[normalized] ?? FALLBACK_META;
}

interface PageTransitionOverlayProps {
  targetPath: string;
  exiting?: boolean;
  kind?: PageTransitionKind;
}

export function PageTransitionOverlay({
  targetPath,
  exiting = false,
  kind,
}: PageTransitionOverlayProps) {
  const { t, l } = useI18n();
  const meta = getPageTransitionMeta(targetPath);
  const isDark = Boolean(meta.dark || kind === 'camera');

  const title = (() => {
    switch (meta.labelKey) {
      case 'camera':
        return l('homeScanCta');
      case 'scan':
        return l('menuScanLabel');
      case 'result':
        return l('transitionResultTitle');
      case 'history':
        return t('menu.history');
      case 'favorites':
        return l('menuFavorites');
      case 'health':
        return l('menuHealthLabel');
      case 'fitness':
        return l('menuFitnessLabel');
      case 'classroom':
        return t('menu.classroom');
      case 'qa':
        return t('menu.qa');
      case 'settings':
        return t('menu.conditions');
      case 'privacy':
        return l('settingsPrivacyTitle');
      default:
        return 'LabelBuddy AI';
    }
  })();

  const subtitle = isDark
    ? l('transitionOpeningCamera')
    : l('transitionLoadingPage');

  return (
    <View
      className={`fixed inset-0 z-[60] flex flex-col items-center justify-center px-[28px] lb-transition-curtain ${
        exiting ? 'lb-transition-curtain-exit' : ''
      }`}
      style={{
        backgroundColor: isDark ? '#0B1117' : '#F7F5F0',
      }}
    >
      <View className="flex flex-col items-center gap-[14px] max-w-[280px] w-full">
        <View
          className="w-[72px] h-[72px] rounded-[22px] flex items-center justify-center"
          style={{
            backgroundColor: meta.softBg,
            boxShadow: isDark
              ? '0 8px 24px rgba(0, 0, 0, 0.35)'
              : '0 8px 24px rgba(28, 36, 33, 0.08)',
          }}
        >
          <Icon name={meta.icon} size={34} style={{ color: meta.accent }} />
        </View>

        <Text
          className={`text-[20px] font-black text-center leading-snug ${
            isDark ? 'text-white' : 'text-[#1C2421]'
          }`}
        >
          {title}
        </Text>

        <Text
          className={`text-[14px] font-medium text-center ${
            isDark ? 'text-slate-300' : 'text-[#5C6661]'
          }`}
        >
          {subtitle}
        </Text>

        <View
          className="w-[140px] h-[4px] mt-[4px] lb-transition-bar-track"
          style={{
            backgroundColor: isDark ? 'rgba(255,255,255,0.16)' : '#E5E0D5',
          }}
        >
          <View
            className="lb-transition-bar-fill"
            style={{ backgroundColor: meta.accent }}
          />
        </View>
      </View>
    </View>
  );
}

export default PageTransitionOverlay;
