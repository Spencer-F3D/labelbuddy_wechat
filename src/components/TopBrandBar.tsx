import { Text, View } from '@tarojs/components';
import { useMemo } from 'react';
import { Icon } from './Icon';
import { navigateBackSafe } from '../platform/navigation';

export interface TopBrandBarMetrics {
  statusBarHeight: number;
  rowTop: number;
  rowHeight: number;
  totalHeight: number;
  rightReserve: number;
}

let cachedMetrics: TopBrandBarMetrics | null = null;
let cachedWxRef: unknown = null;

export function resetTopBrandBarMetricsCache(): void {
  cachedMetrics = null;
  cachedWxRef = null;
}

export function getTopBrandBarMetrics(): TopBrandBarMetrics {
  const wxApi = (globalThis as any).wx;
  if (cachedMetrics !== null && cachedWxRef === wxApi) {
    return cachedMetrics;
  }
  let statusBarHeight = 20;
  let windowWidth = 375;

  try {
    const winInfo = wxApi?.getWindowInfo?.() ?? wxApi?.getSystemInfoSync?.();
    if (typeof winInfo?.statusBarHeight === 'number' && winInfo.statusBarHeight >= 0) {
      statusBarHeight = winInfo.statusBarHeight;
    }
    if (typeof winInfo?.windowWidth === 'number' && winInfo.windowWidth > 0) {
      windowWidth = winInfo.windowWidth;
    }
  } catch {
    /* 使用安全預設值 */
  }

  let rowTop = statusBarHeight + 6;
  let rowHeight = 40;
  let rightReserve = 104;

  try {
    const rect = wxApi?.getMenuButtonBoundingClientRect?.();
    if (rect && typeof rect.top === 'number' && typeof rect.height === 'number' && rect.height > 0) {
      rowTop = Math.max(statusBarHeight, rect.top - 4);
      rowHeight = Math.max(38, rect.height + 8);
      if (typeof rect.left === 'number' && rect.left > 0) {
        rightReserve = Math.max(96, Math.round(windowWidth - rect.left + 12));
      }
    }
  } catch {
    /* 非小程序或無膠囊資訊時維持預設值 */
  }

  const resolved: TopBrandBarMetrics = {
    statusBarHeight,
    rowTop,
    rowHeight,
    totalHeight: rowTop + rowHeight + 6,
    rightReserve,
  };
  cachedMetrics = resolved;
  cachedWxRef = wxApi;
  return resolved;
}

interface TopBrandBarProps {
  showBack?: boolean;
  onBack?: () => void;
  variant?: 'primary' | 'camera';
}

export function TopBrandBar({
  showBack = false,
  onBack,
  variant = 'primary',
}: TopBrandBarProps) {
  const metrics = useMemo(() => getTopBrandBarMetrics(), []);
  const isCamera = variant === 'camera';

  return (
    <>
      <View
        className={`fixed top-0 left-0 right-0 z-40 w-full ${isCamera ? '' : 'bg-[#185FA5]'}`}
        style={{
          height: `${metrics.totalHeight}px`,
          paddingTop: `${metrics.rowTop}px`,
          paddingLeft: showBack ? '8px' : '16px',
          paddingRight: `${metrics.rightReserve}px`,
          backgroundColor: isCamera ? 'rgba(0, 0, 0, 0.62)' : '#185FA5',
          boxShadow: isCamera ? 'none' : '0 2px 10px rgba(24, 95, 165, 0.2)',
        }}
      >
        <View
          className="w-full flex flex-row items-center gap-[6px]"
          style={{ height: `${metrics.rowHeight}px` }}
        >
          {showBack ? (
            <View
              className="w-[36px] h-[36px] rounded-full flex items-center justify-center shrink-0"
              hoverClass="lb-press"
              onClick={() => {
                if (onBack) {
                  onBack();
                } else {
                  navigateBackSafe();
                }
              }}
            >
              <Icon name="arrow-left" size={22} style={{ color: '#ffffff' }} />
            </View>
          ) : null}
          <Text
            className="font-black text-white whitespace-nowrap truncate"
            style={{
              fontSize: '22px',
              lineHeight: '1.15',
              letterSpacing: '0.2px',
              color: '#ffffff',
            }}
          >
            LabelBuddy AI
          </Text>
        </View>
      </View>
      {!isCamera ? (
        <View className="w-full shrink-0" style={{ height: `${metrics.totalHeight}px` }} />
      ) : null}
    </>
  );
}

export default TopBrandBar;
