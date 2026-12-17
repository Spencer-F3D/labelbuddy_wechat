import type { LabelAnalysisResult, NutrientFact } from '../lib/src/types';

/**
 * 將營養標示或分析結果中的計量單位統一為國際簡稱符號制（g / mg / kcal / mL / µg / kg / L / mmol/L）。
 */
export function normalizeNutrientUnit(rawUnit: string): string {
  const s = String(rawUnit || '').trim();
  if (!s) return '';
  const low = s.toLowerCase().replace(/\s+/g, '');

  if (low === '毫克' || low === '毫克(mg)' || low === 'mg') return 'mg';
  if (low === '公克' || low === '公克(g)' || low === '克' || low === '克(g)' || low === 'g') return 'g';
  if (low === '公斤' || low === '千克' || low === 'kg') return 'kg';
  if (low === '微克' || low === 'mcg' || low === 'ug' || low === 'µg' || low === 'μg') return 'µg';
  if (low === '大卡' || low === '千卡' || low === '卡路里' || low === 'kcal' || low === 'cal') return 'kcal';
  if (low === '千焦' || low === '千焦耳' || low === 'kj') return 'kJ';
  if (low === '毫升' || low === 'ml' || low === 'cc') return 'mL';
  if (low === '公升' || low === '升' || low === 'l') return 'L';
  if (low === '度' || low === 'mmol/l') return 'mmol/L';

  return s;
}

/**
 * 將文字敘述中的中英文混用營養單位統一為國際簡稱符號，並將獨立千焦 (kJ) 換算成 kcal。
 */
export function normalizeUnitText(text: string): string {
  if (!text) return text;
  let out = text;

  // 若為「數字 千焦 / kJ」且附近未同時寫出大卡/kcal，換算成 kcal
  if (!/大卡|千卡|kcal/i.test(out)) {
    out = out.replace(/(\d[\d,]*(?:\.\d+)?)\s*(?:千焦耳|千焦|kJ)(?:\s*\(kJ\))?/gi, (_m, numRaw: string) => {
      const n = Number(numRaw.replace(/,/g, ''));
      if (!Number.isFinite(n)) return _m;
      return `${Math.round(n / 4.184)} kcal`;
    });
  } else {
    out = out.replace(/(\d[\d,]*(?:\.\d+)?)\s*千焦(?:\s*\(kJ\))?/gi, '$1 kJ');
  }

  out = out
    .replace(/(\d[\d,]*(?:\.\d+)?)\s*毫克(?:\s*\(mg\))?/gi, '$1 mg')
    .replace(/毫克(?:\s*\(mg\))?/gi, 'mg')
    .replace(/(\d[\d,]*(?:\.\d+)?)\s*公克(?:\s*\(g\))?/gi, '$1 g')
    .replace(/公克(?:\s*\(g\))?/gi, 'g')
    .replace(/(\d[\d,]*(?:\.\d+)?)\s*克(?:\s*\(g\))?/gi, '$1 g')
    .replace(/(\d[\d,]*(?:\.\d+)?)\s*(?:大卡|千卡)(?:\s*\(kcal\))?/gi, '$1 kcal')
    .replace(/(?:大卡|千卡)(?:\s*\(kcal\))?/gi, 'kcal')
    .replace(/(\d[\d,]*(?:\.\d+)?)\s*微克(?:\s*\((?:µg|μg|ug|mcg)\))?/gi, '$1 µg')
    .replace(/微克(?:\s*\((?:µg|μg|ug|mcg)\))?/gi, 'µg')
    .replace(/(\d[\d,]*(?:\.\d+)?)\s*毫升(?:\s*\(mL\))?/gi, '$1 mL')
    .replace(/毫升(?:\s*\(mL\))?/gi, 'mL')
    .replace(/(\d[\d,]*(?:\.\d+)?)\s*ml\b/gi, '$1 mL')
    .replace(/(\d[\d,]*(?:\.\d+)?)\s*(?:公斤|千克)(?:\s*\(kg\))?/gi, '$1 kg')
    .replace(/(?:公斤|千克)(?:\s*\(kg\))?/gi, 'kg')
    .replace(/(\d[\d,]*(?:\.\d+)?)\s*公升(?:\s*\(L\))?/gi, '$1 L')
    .replace(/(\d[\d,]*(?:\.\d+)?)(mg|kcal|µg|kg|mL|g)\b/g, '$1 $2');

  return out;
}

/**
 * 正規化單筆 `NutrientFact` 的單位與份量說明，遇到 `kJ` 時自動換算為 `kcal`。
 */
export function normalizeNutrientFact(fact: NutrientFact): NutrientFact {
  const unit = normalizeNutrientUnit(fact.unit);
  let value = fact.value;
  let dailyLimit = fact.dailyLimit;
  let percent = fact.percent;
  let finalUnit = unit;

  if (unit === 'kJ') {
    value = Math.round(value / 4.184);
    if (dailyLimit > 0) {
      dailyLimit = Math.round(dailyLimit / 4.184);
      percent = Math.round((value / dailyLimit) * 100);
    }
    finalUnit = 'kcal';
  }

  return {
    ...fact,
    value,
    dailyLimit,
    percent,
    unit: finalUnit || fact.unit,
    ...(fact.basisNote ? { basisNote: normalizeUnitText(fact.basisNote) } : {}),
  };
}

/**
 * 將分析結果的 `nutrient_facts` 與所有呈現說明文字統一為國際簡稱符號制。
 * 刻意不改動 `ingredients_detected`（保留食品成分原文）。
 */
export function normalizeResultUnits(result: LabelAnalysisResult): LabelAnalysisResult {
  return {
    ...result,
    warning_title: result.warning_title ? normalizeUnitText(result.warning_title) : result.warning_title,
    plain_summary: result.plain_summary ? normalizeUnitText(result.plain_summary) : result.plain_summary,
    alternative_advice: result.alternative_advice
      ? normalizeUnitText(result.alternative_advice)
      : result.alternative_advice,
    knowledge_point: result.knowledge_point ? normalizeUnitText(result.knowledge_point) : result.knowledge_point,
    label_reading_tip: result.label_reading_tip ? normalizeUnitText(result.label_reading_tip) : result.label_reading_tip,
    daily_limit_context: result.daily_limit_context
      ? normalizeUnitText(result.daily_limit_context)
      : result.daily_limit_context,
    nutrition_concerns: Array.isArray(result.nutrition_concerns)
      ? result.nutrition_concerns.map((c) => normalizeUnitText(c))
      : result.nutrition_concerns,
    condition_reminders: Array.isArray(result.condition_reminders)
      ? result.condition_reminders.map((r) => ({
          ...r,
          advice: r.advice ? normalizeUnitText(r.advice) : r.advice,
        }))
      : result.condition_reminders,
    nutrient_facts: Array.isArray(result.nutrient_facts)
      ? result.nutrient_facts.map(normalizeNutrientFact)
      : result.nutrient_facts,
  };
}
