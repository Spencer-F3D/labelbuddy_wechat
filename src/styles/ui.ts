import type { CSSProperties } from 'react';

/**
 * 統一的頁面與元件視覺語彙（溫潤、高對比、長輩友善）
 * 取代過去全站大量 border-[3px] 與重複卡片堆疊。
 */
export const UI = {
  /** 主要內容卡片：純白底、細緻暖灰邊框與輕柔陰影 */
  card: 'w-full overflow-hidden bg-white rounded-[18px] border border-[#E5E0D5] p-[18px] flex flex-col gap-[12px]',
  /** 內嵌次級區塊：無邊框暖沙底，減少視覺線條雜訊 */
  inset: 'w-full bg-[#F3F0E8] rounded-[14px] p-[14px]',
  /** 主行動按鈕：深海藍底 + 圓潤大點擊區 */
  btnPrimary:
    'w-full min-h-[54px] py-[10px] min-w-0 rounded-[16px] bg-[#15528C] px-[16px] flex flex-row items-center justify-center gap-[8px]',
  /** 次要行動按鈕：淡藍底 + 細邊框 */
  btnSecondary:
    'min-h-[46px] py-[10px] min-w-0 rounded-[14px] bg-[#EDF4FB] border border-[#BFD6EE] px-[14px] flex flex-row items-center justify-center gap-[6px]',
  /** 危險／清除按鈕 */
  btnDangerSoft:
    'min-h-[46px] py-[10px] min-w-0 rounded-[14px] bg-[#FDF1F1] border border-[#EABDBD] px-[14px] flex flex-row items-center justify-center gap-[6px]',
  /** 分段膠囊外框 */
  tabGroup: 'w-full bg-[#EAE6DC] rounded-[14px] p-[4px] flex flex-row gap-[4px]',
  /** 分段膠囊選項 */
  tabItem: 'flex-1 min-w-0 min-h-[42px] rounded-[11px] px-[6px] py-[6px] flex flex-row items-center justify-center gap-[6px]',
  tabItemActive: 'bg-white',
  tabItemIdle: 'bg-transparent',
} as const;

export const CARD_SHADOW: CSSProperties = {
  boxShadow: '0 2px 12px rgba(28, 36, 33, 0.045)',
};

export const HERO_SHADOW: CSSProperties = {
  boxShadow: '0 8px 24px rgba(21, 82, 140, 0.22)',
};
