/**
 * 示範標籤 —— 沒有實體包裝也能走完一次完整把關。
 *
 * 【為什麼是「文字」而不是「圖片」】
 *   上游 `src/data/samples.ts` 的 `generateSampleLabelDataUrl()` 用
 *   `document.createElement('canvas')` 把標籤**畫成圖片**，再丟給 OCR。
 *   小程序沒有 DOM canvas 的 `toDataURL`，而且我們本來就沒有 OCR。
 *
 *   但示範標籤真正的價值不在那張圖，而在**一段真實格式的標示文字**：
 *   它讓使用者第一次開啟就能看到完整結果（不用先打字），
 *   也讓驗收有一個固定的輸入樣本 —— 每次改動後重跑同樣的輸入，
 *   就能判斷結果有沒有退化。
 *
 * 【文字格式刻意照抄台灣/香港包裝的實際排版】
 *   包含「每一份量」「本包裝含 N 份」「飽和脂肪」的縮排層級與「成分：」段落，
 *   因為 `labelParser` 的基準判斷（per_serving / per_100g）就是靠這幾行。
 *   若為了好看把它精簡掉，解析出來的基準會變成「未確認」，
 *   示範資料就不再具有代表性。
 */

interface DemoLabel {
  /** 給按鈕用的短名稱（含 emoji，與上游 `scan.demoRamen` 一致） */
  button: string;
  /** 使用者看到的一行說明 */
  hint: string;
  /** 實際餵給分析引擎的文字 */
  text: string;
}

const ZH: Record<'ramen' | 'oat', DemoLabel> = {
  ramen: {
    button: '🍜 高鈉泡麵',
    hint: '紅燒牛肉口味，一碗就超過一天鈉上限',
    text: [
      '營養標示',
      '每一份量 100公克 (每包一份)',
      '本包裝含 1 份',
      '熱量 495 大卡',
      '蛋白質 9.5 公克',
      '脂肪 22.0 公克',
      '　飽和脂肪 11.0 公克',
      '　反式脂肪 0 公克',
      '碳水化合物 62.0 公克',
      '　糖 8.5 公克',
      '鈉 2350 毫克',
      '',
      '成分：油炸麵條、棕櫚油、精鹽、味精、醬油粉、辣椒粉、花生油香料、防腐劑。',
      '本產品含有小麥、大豆、花生油及牛肉成分。',
    ].join('\n'),
  },
  oat: {
    button: '🥣 純燕麥片',
    hint: '無添加糖，纖維高，適合天天吃',
    text: [
      '營養標示',
      '每一份量 50公克 (每包一份)',
      '本包裝含 1 份',
      '熱量 185 大卡',
      '蛋白質 6.5 公克',
      '脂肪 3.5 公克',
      '　飽和脂肪 0.6 公克',
      '　反式脂肪 0 公克',
      '碳水化合物 33.5 公克',
      '　糖 0.6 公克',
      '　膳食纖維 5.0 公克',
      '鈉 2 毫克',
      '',
      '成分：100% 純天然全粒大燕麥片。',
      '本產品含有燕麥。',
    ].join('\n'),
  },
};

const EN: Record<'ramen' | 'oat', DemoLabel> = {
  ramen: {
    button: '🍜 Instant noodles',
    hint: 'Braised beef flavour — one pack blows past the daily sodium limit',
    text: [
      'Nutrition Facts',
      'Serving size 100 g (1 serving per pack)',
      'Servings per pack: 1',
      'Calories 495 kcal',
      'Protein 9.5 g',
      'Total Fat 22.0 g',
      '  Saturated Fat 11.0 g',
      '  Trans Fat 0 g',
      'Carbohydrate 62.0 g',
      '  Sugar 8.5 g',
      'Sodium 2350 mg',
      '',
      'Ingredients: fried noodles, palm oil, refined salt, MSG, soy sauce powder, chilli powder, peanut oil flavouring, preservatives.',
      'Contains wheat, soy, peanut oil and beef.',
    ].join('\n'),
  },
  oat: {
    button: '🥣 Plain oats',
    hint: 'No added sugar, high fibre — fine every day',
    text: [
      'Nutrition Facts',
      'Serving size 50 g (1 serving per pack)',
      'Servings per pack: 1',
      'Calories 185 kcal',
      'Protein 6.5 g',
      'Total Fat 3.5 g',
      '  Saturated Fat 0.6 g',
      '  Trans Fat 0 g',
      'Carbohydrate 33.5 g',
      '  Sugar 0.6 g',
      '  Dietary fibre 5.0 g',
      'Sodium 2 mg',
      '',
      'Ingredients: 100% pure wholegrain oats.',
      'Contains oats.',
    ].join('\n'),
  },
};

export const DEMO_LABELS: Record<'zh-TW' | 'en', Record<'ramen' | 'oat', DemoLabel>> = {
  'zh-TW': ZH,
  en: EN,
};

/**
 * 取示範標籤；語言無效時退回中文。
 *
 * ⚠️ 退回中文而不是英文：本產品的主要使用者是澳門/台灣的長者，
 *    遇到非預期語言時給中文，錯誤訊息至少還讀得懂。
 */
export function getDemoLabel(
  language: 'zh-TW' | 'en',
  kind: 'ramen' | 'oat',
): DemoLabel {
  return (DEMO_LABELS[language] ?? DEMO_LABELS['zh-TW'])[kind];
}
