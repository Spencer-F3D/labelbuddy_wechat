/**
 * 每日營養建議的分派。
 *
 * 從上游 `src/App.tsx` 的 `getDailyNutritionAdvice()` 原樣搬過來，
 * 只把型別收斂好。放這裡的理由：原本它埋在 4760 行的 App.tsx 裡，
 * 是純函式卻無法單獨測試。搬出來後 `src/lib/server/localAnalysis.ts`
 * 與雲端結果可以共用同一套分派，不會出現「離線講一套、雲端講另一套」。
 */

import type { LabelAnalysisResult } from '../lib/src/types';
import type { TranslationKey } from '../lib/src/i18n/translations';

export interface DailyAdviceKeys {
  badgeKey: TranslationKey;
  adviceKey: TranslationKey;
  habitKey: TranslationKey;
}

/**
 * 依風險等級與內容關鍵字，挑出最貼近的一組建議。
 *
 * ⚠️ 判斷順序有意義：鈉 → 糖 → 腎 → 其他。
 *    泡麵同時高鈉又高糖，使用者最先該注意的是鈉（台灣／澳門成人
 *    平均鈉攝取普遍超標，且鈉對血壓的影響最直接）。把糖提到前面
 *    會讓最該講的那句話被蓋掉。
 *
 * ⚠️ 三段文字都要納入比對，不能只看 `warning_title`：
 *    雲端模型的 warning_title 有時只寫「⚠️ 鹽分含量偏高」不含「鈉」字，
 *    但 plain_summary 會寫「鈉含量達 2350 毫克」。只看標題會漏判。
 */
export function getDailyNutritionAdvice(result: LabelAnalysisResult): DailyAdviceKeys {
  const text = [result.warning_title, result.plain_summary, result.alternative_advice]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const hit = (...needles: string[]) => needles.some((n) => text.includes(n));

  if (result.risk_level === 'red') {
    if (hit('鈉', '鹽', '高血壓', 'sodium')) {
      return {
        badgeKey: 'advice.redSodium.badge',
        adviceKey: 'advice.redSodium.advice',
        habitKey: 'advice.redSodium.habit',
      };
    }
    if (hit('糖', '甜', '糖尿病', 'sugar')) {
      return {
        badgeKey: 'advice.redSugar.badge',
        adviceKey: 'advice.redSugar.advice',
        habitKey: 'advice.redSugar.habit',
      };
    }
    if (hit('腎', '磷', '鉀')) {
      return {
        badgeKey: 'advice.redKidney.badge',
        adviceKey: 'advice.redKidney.advice',
        habitKey: 'advice.redKidney.habit',
      };
    }
    return {
      badgeKey: 'advice.redOther.badge',
      adviceKey: 'advice.redOther.advice',
      habitKey: 'advice.redOther.habit',
    };
  }

  if (result.risk_level === 'yellow') {
    return {
      badgeKey: 'advice.yellow.badge',
      adviceKey: 'advice.yellow.advice',
      habitKey: 'advice.yellow.habit',
    };
  }

  return {
    badgeKey: 'advice.green.badge',
    adviceKey: 'advice.green.advice',
    habitKey: 'advice.green.habit',
  };
}
