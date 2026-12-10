/**
 * 共用表單驗證與防呆錯誤提示橫幅。
 *
 * - 外層固定承載 `id` 作為 `pageScrollTo` 捲動錨點，避免動畫重播時遺失節點。
 * - 內層卡片綁定 `pulseKey`，重複點擊錯誤提交時重播 `.lb-attention` 輕量微動，
 *   讓使用者明確感知系統已回應。
 */

import { Text, View } from '@tarojs/components';
import { Icon } from './Icon';
import { TONES, TYPE, WEIGHT } from '../lib/src/theme';

export interface ValidationBannerProps {
  /** 捲動定位用節點 ID（搭配 revealValidationTarget 使用） */
  id?: string;
  /** 提示文字（空字串時不渲染） */
  message: string;
  /** 視覺層級：danger（錯誤阻擋）或 caution（溫和提醒） */
  tone?: 'danger' | 'caution';
  /** 每次重新觸發驗證時遞增，用以重播輕量視覺提醒動畫 */
  pulseKey?: number;
  /** 額外外層容器樣式 */
  className?: string;
}

export function ValidationBanner({
  id,
  message,
  tone = 'danger',
  pulseKey = 0,
  className = '',
}: ValidationBannerProps) {
  if (!message) return null;

  const palette = tone === 'caution' ? TONES.caution : TONES.danger;
  const iconName = tone === 'caution' ? 'info' : 'alert-circle';

  return (
    <View id={id} className={`w-full ${className}`}>
      <View
        key={pulseKey}
        className="w-full rounded-[14px] border-[2px] px-[14px] py-[12px] flex flex-row items-start gap-[10px] lb-attention"
        style={{
          backgroundColor: palette.bg,
          borderColor: palette.border,
        }}
      >
        <Icon name={iconName} size={22} style={{ color: palette.solid }} />
        <Text
          className={`${TYPE.body} ${WEIGHT.strong} leading-snug flex-1`}
          style={{ color: palette.text }}
        >
          {message}
        </Text>
      </View>
    </View>
  );
}

export default ValidationBanner;
