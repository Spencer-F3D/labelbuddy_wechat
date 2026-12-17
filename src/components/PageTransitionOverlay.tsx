import { View } from '@tarojs/components';
import { normalizeRoutePath, type PageTransitionKind } from '../platform/navigation';

interface PageTransitionOverlayProps {
  targetPath: string;
  kind?: PageTransitionKind;
}

/**
 * 單節點純色防閃底襯（僅於跨子頁 redirectTo 瞬間覆蓋底層主頁，零文字、零進度條）。
 */
export function PageTransitionOverlay({
  targetPath,
  kind,
}: PageTransitionOverlayProps) {
  const isDark =
    kind === 'camera' || normalizeRoutePath(targetPath) === '/pages/camera/index';

  return (
    <View
      className="fixed inset-0 z-[60] pointer-events-none"
      style={{
        backgroundColor: isDark ? '#000000' : '#F7F5F0',
      }}
    />
  );
}

export default PageTransitionOverlay;
