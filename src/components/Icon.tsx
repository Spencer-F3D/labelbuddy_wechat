/**
 * 圖示元件 —— lucide-react 在小程序上的替代品。
 *
 * ⚠️ 本檔由 scripts/build-iconfont.mjs 產生，請勿手改。
 *
 * 【為什麼是 <Text> 而不是 <Image>】
 *   小程序的 `<Image src="x.svg">` 把 SVG 當外部圖檔，無法繼承 currentColor，
 *   於是每個顏色都要各存一份；而字型用 CSS `color` 直接上色，
 *   連 theme.ts 的動態色票（TONES 的 solid/text）都能直接餵進來。
 *
 * 【為什麼是 size 而不是 w-6 h-6】
 *   ⚠️ 這是最容易踩的坑：**字型圖示的大小由 font-size 決定，不是 width/height**。
 *   <Text> 是行內方塊，給它 width:24px;height:24px 並不會讓裡面的字形變大，
 *   字形仍然用繼承來的字級渲染 —— 結果就是所有圖示看起來一樣大，
 *   上游精心區分的 22/24/26/28/40/44/48px 全部失效。
 *   所以這個元件把 size 直接寫進 font-size（並同步 width/height，
 *   讓 flex 佈局量到的盒子與字形一致，不會出現基線錯位）。
 *
 *   size 的單位是**上游的 CSS px**（與 designWidth:375 一致，1px = 2rpx），
 *   所以上游寫 `w-[44px] h-[44px]` 的地方，這裡就是 `size={44}`。
 *   Tailwind 的 `w-6` = 24px、`w-5` = 20px、`w-4` = 16px、`w-7` = 28px、`w-3` = 12px。
 *
 * 【className 現在只負責顏色與排版】
 *   顏色（text-slate-700 / text-white…）靠 CSS color 繼承，完全照舊；
 *   但尺寸請走 size —— 混在 className 裡的 w-xxx / h-xxx 會被忽略（不會報錯，但無效）。
 */

import { Text } from '@tarojs/components';
import type { CSSProperties } from 'react';

/** 所有可用圖示（kebab-case，與上游 lucide 名稱一一對應） */
export type IconName =
  | 'activity'
  | 'alert-circle'
  | 'alert-triangle'
  | 'arrow-left'
  | 'arrow-right'
  | 'award'
  | 'bar-chart-3'
  | 'book-open'
  | 'calendar'
  | 'calendar-range'
  | 'camera'
  | 'check'
  | 'check-check'
  | 'check-circle-2'
  | 'check-square'
  | 'chevron-down'
  | 'chevron-left'
  | 'chevron-right'
  | 'chevron-up'
  | 'clock'
  | 'cloud'
  | 'copy'
  | 'cpu'
  | 'dumbbell'
  | 'file-image'
  | 'file-text'
  | 'flame'
  | 'globe'
  | 'graduation-cap'
  | 'heart-pulse'
  | 'home'
  | 'info'
  | 'languages'
  | 'layers'
  | 'lightbulb'
  | 'loader-2'
  | 'menu'
  | 'message-circle-question'
  | 'mic'
  | 'plus'
  | 'refresh-cw'
  | 'rotate-ccw'
  | 'server'
  | 'share-2'
  | 'shield-alert'
  | 'shield-check'
  | 'sliders-horizontal'
  | 'smartphone'
  | 'sparkles'
  | 'square'
  | 'target'
  | 'trash-2'
  | 'trending-up'
  | 'trophy'
  | 'type'
  | 'users'
  | 'volume-2'
  | 'volume-x'
  | 'wifi'
  | 'wifi-off'
  | 'x'
  | 'x-circle';

export interface IconProps {
  name: IconName;
  /** 邊長，單位是 CSS px（1px = 2rpx）。預設 24 —— lucide-react 的預設值。 */
  size?: number;
  /** 只放顏色與排版 class（text-slate-700、shrink-0…）；不要放 w-xxx 或 h-xxx */
  className?: string;
  /** 需要無障礙標籤時使用；純裝飾請留空 */
  label?: string;
  style?: CSSProperties;
}

export function Icon({ name, size = 24, className, label, style }: IconProps) {
  /**
   * 為什麼乘 2：本專案 designWidth 是 375，換算後 1 CSS px = 2rpx。
   * 這裡算的是「CSS px」，寫進 style 的字面值必須先轉成 rpx，
   * 否則在 375 寬的機器上圖示會只有一半大小。
   */
  const rpx = size * 2;
  const box: CSSProperties = {
    fontSize: `${rpx}rpx`,
    width: `${rpx}rpx`,
    height: `${rpx}rpx`,
    ...style,
  };

  return (
    <Text
      className={`lb-icon lb-icon-${name}${className ? ' ' + className : ''}`}
      style={box}
      aria-hidden={label ? undefined : true}
      aria-label={label}
    />
  );
}

export default Icon;
