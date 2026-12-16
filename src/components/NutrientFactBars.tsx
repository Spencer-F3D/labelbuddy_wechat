/**
 * 成分對照長條圖 —— 上游 `src/components/NutrientFactBars.tsx` 的小程序版。
 *
 * 【為什麼要保留這一塊】
 *   結果頁只寫「鈉 2,480 毫克」時，長者沒有「一天可以吃幾毫克」的基準，
 *   看到數字也無法判斷多不多。這裡把「佔每日上限幾 %」畫成長條，
 *   讓判斷變成看一眼就懂的事。
 *
 * 【與上游的四處差異，全部是平台限制而非設計變更】
 *   1. `<div>` → `<View>`、`<span>` → `<Text>`：小程序沒有 HTML 標籤。
 *      小程序的 `<Text>` 是**行內元素**，`onClick` 要放在 `<Text>` 上才吃得到。
 *   2. `key={fact.name}` 保留 —— 同名成分不會同時出現，上游已確認。
 *   3. `role="img"` / `aria-label` 改成小程序的 `aria-label`（`role` 小程序不支援，
 *      寫了會被忽略，但留著不會報錯，故移除避免誤導）。
 *   4. `<div>` 的 `style={{ width: barWidth(...) }}` 照舊，小程序的 inline style
 *      支援字串百分比。
 */

import { Text, View } from '@tarojs/components';
import type { NutrientFact } from '../lib/src/types';
import { TONES, percentTone, describePercent, barWidth } from '../lib/src/theme';
import type { ToneName } from '../lib/src/theme';
import { useI18n } from '../platform/i18n';
import { pick } from '../i18n/local';
import type { TranslationKey } from '../lib/src/i18n/translations';
import { basisNoteName, nutrientName, unitName } from '../lib/src/data/bilingual';

/**
 * 依「方向」決定這一列的色調。
 *
 * ⚠️ 「每日上限」與「每日目標」的判讀方向完全相反：
 *    鈉 120% 是壞事，蛋白質 120% 是好事。若共用同一套閾值，
 *    會把「蛋白質很夠」標成紅色，反而誤導使用者。
 */
function factTone(fact: NutrientFact): ToneName {
  if (fact.direction === 'target') {
    if (fact.percent >= 100) return 'safe';
    if (fact.percent >= 50) return 'caution';
    return 'neutral';
  }
  return percentTone(fact.percent);
}

/** 依方向產生白話的百分比說法 */
function factLabel(fact: NutrientFact, language: 'zh-TW' | 'en'): string {
  if (fact.direction === 'target') {
    return pick(language, 'nutrientDailyPercent', { p: fact.percent });
  }
  return describePercent(fact.percent, language);
}

/**
 * 依方向產生下方的數字說明。
 *
 * ⚠️ 單位一定要過 `unitName()`：`fact.unit` 是**後端給的中文單位**
 *    （毫克／公克／大卡）。直接插進英文字串會變成
 *    「This pack has 2350 毫克」—— 而且不會報錯，畫面看起來也正常。
 */
export function factDetail(
  fact: NutrientFact,
  language: 'zh-TW' | 'en',
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string,
): string {
  const unit = unitName(fact.unit, language);

  /**
   * 基準一定要顯示（上游 2026-10-02 使用者指定「完全不換算」）。
   * 數字是標籤上的原始值，所以「800 毫克」本身沒有意義 ——
   * 要配上「每 100 公克」還是「整包」才說得通。
   *
   * ⚠️ 沒有 `basis` 欄位 = 本機引擎產生的（它不解析基準）。
   *    不能說「標籤未標示基準」—— 那是對標籤的錯誤宣稱，
   *    我們只是沒去看。要說「基準未確認」。
   */
  const basisText = (() => {
    const key =
      fact.basis === 'per_100g'
        ? 'nutrient.basisPer100g'
        : fact.basis === 'per_serving'
          ? 'nutrient.basisPerServing'
          : fact.basis === 'whole_pack'
            ? 'nutrient.basisWholePack'
            : fact.basis === 'unknown'
              ? 'nutrient.basisUnknown'
              : 'nutrient.basisNotConfirmed';
    const base = t(key);
    /** `basisNote` 是模型照抄標籤的中文自由文字（「30 公克」），也要過 `basisNoteName()` */
    const note = fact.basisNote ? basisNoteName(fact.basisNote, language) : '';
    if (fact.basis !== 'per_serving' || !note) return base;
    /**
     * ⚠️ 括號寬度依語言而異。中文用全形「（）」是對的，
     *    但英文介面沿用全形會變成 `Per serving（30 g）` —— 混排且不會報錯。
     */
    const [open, close] = language === 'en' ? [' (', ')'] : ['（', '）'];
    return `${base}${open}${note}${close}`;
  })();

  const amount = t('nutrient.amount', { basis: basisText, value: fact.value, unit });
  return fact.direction === 'target'
    ? amount + t('nutrient.dailyMin', { limit: fact.dailyLimit, unit })
    : amount + t('nutrient.dailyMax', { limit: fact.dailyLimit, unit });
}

interface NutrientFactBarsProps {
  /** 後端回傳的成分對照表（已排序、最多 3 項） */
  facts?: NutrientFact[];
  /** 該身分的名稱，用於說明「上限是依誰的標準」 */
  profileName?: string;
}

export function NutrientFactBars({ facts, profileName }: NutrientFactBarsProps) {
  const { t, language } = useI18n();
  if (!facts || facts.length === 0) return null;

  return (
    <View className="flex flex-col gap-[12px]">
      {facts.map((fact) => {
        const tone = TONES[factTone(fact)];
        const name = nutrientName(fact.name, language);
        const label = factLabel(fact, language);
        const clampedPct = Math.max(0, Math.min(100, Math.round(fact.percent)));
        const deg = Math.round((clampedPct / 100) * 360);

        return (
          <View
            key={fact.name}
            className="w-full rounded-[14px] bg-[#F3F0E8] p-[12px] flex flex-row items-center gap-[14px]"
            aria-label={`${name} ${label}`}
          >
            {/* 圓形佔比環形圖表（滿圈 100%，超過上限時滿圈並以語意色提示） */}
            <View
              className="w-[74px] h-[74px] rounded-full p-[7px] flex items-center justify-center shrink-0"
              style={{
                backgroundColor: '#E2DDD2',
                backgroundImage: `conic-gradient(${tone.bar} ${deg}deg, #E2DDD2 ${deg}deg 360deg)`,
              }}
            >
              <View className="w-full h-full rounded-full bg-white flex items-center justify-center">
                <Text className="text-[13px] font-black leading-none" style={{ color: tone.text }}>
                  {Math.round(fact.percent)}%
                </Text>
              </View>
            </View>

            {/* 右側文字：名稱、白話判斷與數字明細 */}
            <View className="flex flex-col gap-[4px] flex-1 min-w-0">
              <View className="flex flex-row flex-wrap items-center justify-between gap-[6px]">
                <Text className="text-[18px] font-black text-[#1C2421] leading-tight">
                  {name}
                </Text>
                <Text
                  className="max-w-full text-[14px] font-black px-[8px] py-[2px] rounded-full leading-snug break-words"
                  style={{ backgroundColor: tone.bg, color: tone.text }}
                >
                  {label}
                </Text>
              </View>
              <Text className="text-[15px] font-bold text-[#4A5550] leading-snug">
                {factDetail(fact, language, t)}
              </Text>
            </View>
          </View>
        );
      })}

      {profileName ? (
        <Text className="text-[15px] font-bold text-[#5C6661] leading-snug pt-[4px] border-t border-[#E5E0D5] mt-[2px]">
          {t('nutrient.basis', { name: profileName })}
        </Text>
      ) : null}
    </View>
  );
}

export default NutrientFactBars;
