/**
 * 分析服務 —— 統一調度三種分析模式與本機防誤判／增強規則：
 *   ① `cloud_text`（預設）：僅送出標籤文字至 Worker `/api/analyze-label`
 *   ② `cloud_image`：先送圖片至 Worker `/api/ocr` 取得文字，再執行雲端文字分析
 *   ③ `local_only`：純離線規則引擎（含簡體／kJ 正規化與額外成分規則）
 */

import type {
  AnalysisMode,
  DietRecord,
  LabelAnalysisResult,
  RiskLevel,
} from '../lib/src/types';
/**
 * `Language` 來自鏡像的 translations.ts，不是 types.ts ——
 * 從 types 匯入會編不過（TS2305），而且會讓 `TRANSLATIONS[lang]` 變成
 * 隱式 any 索引（TS7053）。兩個錯誤是同一個根因。
 */
import type { AppLanguage as Language } from '../i18n/types';
import { toLibLanguage } from '../i18n/types';
import { PT_TRANSLATIONS } from '../i18n/ptTranslations';
import { localizeLocalAnalysisToPt } from '../i18n/ptLocalEngine';
import { conditionName as localizedConditionName } from '../i18n/bilingual';
import { analyzeLabelLocally } from '../lib/server/localAnalysis';
import { buildConditionReminders } from '../lib/server/conditionAdvice';
import { buildRecognitionResult } from '../lib/server/labelParser';
import { PHYSICAL_INDICATORS } from '../lib/src/data/conditions';
import { apiUrl } from '../platform/api';
import { TRANSLATIONS } from '../lib/src/i18n/translations';
import { OcrError, getOcrProxyUrl, recognizeLabelWithDeepSeek } from './ocr';
import { createLinkedAbortSignal } from './scanSession';
import { buildWorkerAuthHeaders } from './workerAuth';
import { normalizeResultUnits } from '../utils/units';

function resolveFetch(): (input: string, init?: any) => Promise<any> {
  const g = globalThis as any;
  if (typeof g?.fetch === 'function') return g.fetch;
  if (typeof fetch === 'function') return fetch as any;
  throw new Error('fetch is not available');
}

/** 自填病症的前綴，與上游 `App.tsx` 的 `CUSTOM_CONDITION_PREFIX` 一致 */
const CUSTOM_CONDITION_PREFIX = '其他：';

export interface AnalyzeRequest {
  /** OCR 讀到的（或使用者手動輸入的）標籤文字 */
  ocrText: string;
  /** `cloud_image` 模式傳入的壓縮圖片 Data URL */
  imageDataUrl?: string;
  /** 勾選的慢性病 id 清單 */
  conditionIds: string[];
  /** 「其他」的自填文字 */
  customCondition: string;
  profileId: string;
  language: Language;
  mode: AnalysisMode;
  /** 可選取消訊號，用於強制退出／離開頁面時中止進行中的雲端請求 */
  signal?: AbortSignal;
}

/** 把勾選的 id 轉成後端要的中文病名（`other` 特別處理）。 */
export function buildConditionNames(conditionIds: string[], customCondition: string): string[] {
  /**
   * ⚠️ 「其他」沒填字就**整個項目不送出**。
   *    送一個空的「其他」給模型，它只會自己編一個病症出來 ——
   *    那正是本專案最想避免的幻覺。
   */
  return conditionIds.flatMap((id) => {
    if (id === 'other') {
      const typed = customCondition.trim();
      return typed ? [`${CUSTOM_CONDITION_PREFIX}${typed}`] : [];
    }
    const item = PHYSICAL_INDICATORS.find((c) => c.id === id);
    return item ? [localizedConditionName(id, item.name, 'zh-TW')] : [];
  });
}

/**
 * 分析錯誤。帶 `kind` 讓呼叫端能分辨「該重試」還是「該改做法」。
 *
 * ⚠️ 上游的教訓（App.tsx:1730 的註解）：原本靠字串比對猜錯誤類型，
 *    於是任何「不是 OK、又沒有 message」的回應（500、502、反向代理的 HTML
 *    錯誤頁）都被歸類成「網絡繁忙，請稍後再試」——
 *    使用者會對著一個其實壞掉的服務一直重試。
 */
export type AnalyzeErrorKind =
  | 'rate_limited'
  | 'server'
  | 'input'
  | 'no_result'
  | 'network'
  | 'mode_unavailable'
  | 'aborted'
  | 'ocr_required';

export class AnalyzeError extends Error {
  kind: AnalyzeErrorKind;
  constructor(message: string, kind: AnalyzeErrorKind) {
    super(message);
    this.name = 'AnalyzeError';
    this.kind = kind;
  }
}

const RISK_SEVERITY: Record<RiskLevel, number> = {
  green: 0,
  yellow: 1,
  red: 2,
};

function mergeUniqueStrings(primary?: string[], secondary?: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of [primary, secondary]) {
    if (!Array.isArray(list)) continue;
    for (const raw of list) {
      const s = typeof raw === 'string' ? raw.trim() : '';
      if (!s || seen.has(s)) continue;
      seen.add(s);
      out.push(s);
    }
  }
  return out;
}

/**
 * 雲端結果＋本機規則引擎確定性交叉覆核（只升不降，寧嚴勿漏）。
 *
 * - 若雲端已標記 `ocr_failed` 或 `photo_issue`，或本機因欄位不足回傳 `ocr_failed`，不介入覆蓋。
 * - 若本機風險等級 <= 雲端風險等級，保留雲端 AI 較自然的文字與建議。
 * - 若本機風險等級嚴格高於雲端（例如雲端幻覺誤判綠燈，但本機檢出高鈉／高糖／過敏原），
 *   強制提升 `risk_level` 並同步覆寫結論標題與說明，避免「綠燈結論＋紅燈文字」矛盾及誤存常買清單。
 */
export function crossVerifyCloudWithLocal(
  cloudResult: LabelAnalysisResult,
  localResult: LabelAnalysisResult,
  language: Language,
): LabelAnalysisResult {
  if (cloudResult.ocr_failed || cloudResult.photo_issue) return cloudResult;
  if (localResult.ocr_failed) return cloudResult;

  if (RISK_SEVERITY[localResult.risk_level] <= RISK_SEVERITY[cloudResult.risk_level]) {
    return cloudResult;
  }

  const prefix =
    language === 'en'
      ? '[Safety Cross-Check] Local deterministic rules detected a higher risk and upgraded this verdict: '
      : language === 'pt'
        ? '[Verificação de Segurança] As regras locais detectaram um risco mais elevado e actualizaram a conclusão: '
        : '【安全覆核提醒】本機規則引擎檢出較高風險，已依較嚴格標準把關：';

  const mergedIngredients = mergeUniqueStrings(
    localResult.ingredients_detected,
    cloudResult.ingredients_detected,
  );

  return {
    ...cloudResult,
    risk_level: localResult.risk_level,
    warning_title: localResult.warning_title || cloudResult.warning_title,
    plain_summary: localResult.plain_summary
      ? `${prefix}${localResult.plain_summary}`
      : `${prefix}${cloudResult.plain_summary || ''}`.trim(),
    alternative_advice: localResult.alternative_advice || cloudResult.alternative_advice,
    nutrition_concerns: mergeUniqueStrings(
      localResult.nutrition_concerns,
      cloudResult.nutrition_concerns,
    ),
    matched_conditions: mergeUniqueStrings(
      localResult.matched_conditions,
      cloudResult.matched_conditions,
    ),
    nutrient_facts:
      localResult.nutrient_facts && localResult.nutrient_facts.length > 0
        ? localResult.nutrient_facts
        : cloudResult.nutrient_facts,
    ingredients_detected:
      mergedIngredients.length > 0 ? mergedIngredients : cloudResult.ingredients_detected,
  };
}

/** 送一次雲端文字分析。 */
async function analyzeByCloudText(req: AnalyzeRequest): Promise<LabelAnalysisResult> {
  if (req.signal?.aborted) {
    throw new AnalyzeError('ABORTED', 'aborted');
  }

  const lang = req.language;
  const msg = (zh: string, enText: string, pt: string) =>
    lang === 'en' ? enText : lang === 'pt' ? pt : zh;
  const proxyUrl = getOcrProxyUrl();
  const endpoint = proxyUrl ? `${proxyUrl}/api/analyze-label` : apiUrl('/api/analyze-label');
  const conditions = buildConditionNames(req.conditionIds, req.customCondition);

  const linked = createLinkedAbortSignal(req.signal, 32000);
  let response: any;
  try {
    response = await resolveFetch()(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(proxyUrl ? buildWorkerAuthHeaders('POST', '/api/analyze-label') : {}),
      },
      body: JSON.stringify({
        ocrText: req.ocrText,
        conditions,
        profileId: req.profileId,
        language: req.language,
        // ⚠️ 只送文字，照片留在裝置上 —— 這正是 `cloud_text` 的定義
        localOnly: false,
      }),
      signal: linked.signal,
    });
  } catch (e) {
    if (req.signal?.aborted || ((e as any)?.name === 'AbortError' && !linked.didTimeout())) {
      throw new AnalyzeError('ABORTED', 'aborted');
    }
    // fetch 本身失敗 = 網路層問題（斷網、DNS、憑證），與伺服器回應無關
    throw new AnalyzeError(
      msg(
        '網路連線或雲端分析逾時，請檢查網路後重試，或切換為「只在本機」模式。',
        'Network error or timeout. Check your connection and retry, or switch to On-device mode.',
        'Erro de rede ou tempo limite excedido. Verifique a ligação e tente novamente, ou mude para o modo «Apenas no dispositivo».',
      ),
      'network',
    );
  } finally {
    linked.cleanup();
  }

  if (!response.ok) {
    // 後端所有錯誤都是 `{error, message}`；但反向代理可能回整份 HTML，
    // 所以 json() 的失敗要吞掉（小程序的 json() 會拋 SyntaxError）
    const errJson: any = await response.json().catch(() => ({}));
    const serverMessage: string =
      typeof errJson?.message === 'string' && errJson.message.trim() ? errJson.message : '';

    if (response.status === 429 || errJson?.error === 'RATE_LIMITED') {
      throw new AnalyzeError(
        serverMessage ||
          msg(
            '分析請求過於頻繁，請稍候再試。',
            'Too many requests. Please wait a moment and try again.',
            'Demasiados pedidos. Aguarde um momento e tente novamente.',
          ),
        'rate_limited',
      );
    }
    if (response.status === 400) {
      if (errJson?.error === 'OCR_NOT_AVAILABLE') {
        throw new AnalyzeError(
          serverMessage ||
            msg(
              '目前無法使用此分析模式，請於設定切換分析方式或改用「只在本機」。',
              'This analysis mode is unavailable right now. Please switch mode in Settings.',
              'Este modo de análise não está disponível de momento. Altere o modo nas Definições.',
            ),
          'mode_unavailable',
        );
      }
      throw new AnalyzeError(
        serverMessage ||
          msg(
            '標籤內容格式有誤，請檢查後重試。',
            'Invalid label input. Please check and try again.',
            'Formato de rótulo inválido. Verifique e tente novamente.',
          ),
        'input',
      );
    }
    throw new AnalyzeError(
      serverMessage ||
        msg(
          '雲端分析服務暫時異常，請稍後再試或改用「只在本機」模式。',
          'Cloud analysis is temporarily unavailable. Please retry or use On-device mode.',
          'O serviço de análise na nuvem está temporariamente indisponível. Tente novamente ou use o modo «Apenas no dispositivo».',
        ),
      'server',
    );
  }

  const resultJson: any = await response.json().catch(() => ({}));
  if (!resultJson?.success || !resultJson?.data) {
    throw new AnalyzeError(
      msg(
        '未能取得有效分析結果，請重新拍攝或整理標示文字後再試。',
        'No valid analysis result returned. Please retake the photo or edit the label text.',
        'Não foi possível obter um resultado válido. Fotografe novamente ou edite o texto do rótulo.',
      ),
      'no_result',
    );
  }
  const data = resultJson.data as LabelAnalysisResult;

  // 若標籤文字明確包含營養標示數字，但雲端模型誤判成「不是食物標籤」，改用本機規則引擎接手
  if (data.photo_issue === 'not_food_label') {
    const normalized = normalizeNutritionText(req.ocrText);
    const parsed = buildRecognitionResult(normalized);
    if (parsed.ok && parsed.profile) {
      return normalizeResultUnits(analyzeByLocal({ ...req, ocrText: normalized }));
    }
  }

  let finalData = data;
  if (!finalData.ocr_failed && !finalData.photo_issue) {
    try {
      const localCheck = analyzeByLocal(req);
      finalData = crossVerifyCloudWithLocal(finalData, localCheck, req.language);
    } catch (e) {
      console.warn('[analyze] 本機安全覆核失敗，保留雲端結果', e);
    }
  }

  if (
    (!finalData.condition_reminders || finalData.condition_reminders.length === 0) &&
    conditions.length > 0
  ) {
    finalData = {
      ...finalData,
      condition_reminders: buildConditionReminders(conditions, toLibLanguage(req.language)),
    };
  }
  return normalizeResultUnits(finalData);
}

/** 將常見簡體字、括號單位、每份標記與千焦 (kJ) 正規化，讓本機規則引擎也能解析大陸／澳門簡體包裝標籤 */
export function normalizeNutritionText(text: string): string {
  let out = text
    .replace(/营养成分表/g, '營養標示')
    .replace(/配料表\s*[:：]?/g, '成分：')
    .replace(/蛋白质/g, '蛋白質')
    .replace(/膳食纤维/g, '膳食纖維')
    .replace(/饱和脂肪/g, '飽和脂肪')
    .replace(/反式脂肪/g, '反式脂肪')
    .replace(/碳水化合物/g, '碳水化合物')
    .replace(/热量|能量/g, '熱量')
    .replace(/钠/g, '鈉')
    .replace(/糖类/g, '糖')
    // 葡文營養標籤欄位正規化（讓本機規則引擎可直接解析）
    .replace(/Declaração\s+nutricional|Informação\s+nutricional/gi, 'Nutrition Facts')
    .replace(/Ingredientes\s*[:：]?/gi, 'Ingredients: ')
    .replace(/Valor\s+energético|Energia/gi, 'Calories')
    .replace(/Proteínas?/gi, 'Protein')
    .replace(/(?:Ácidos\s+gordos\s+saturados|Gorduras?\s+saturadas?)/gi, 'Saturated Fat')
    .replace(/(?:Ácidos\s+gordos\s+trans|Gorduras?\s+trans)/gi, 'Trans Fat')
    .replace(/(?:Lípidos|Gorduras?\s+totais?)/gi, 'Total Fat')
    .replace(/(?:Hidratos\s+de\s+carbono|Carboidratos?)/gi, 'Carbohydrate')
    .replace(/Açúcares?/gi, 'Sugar')
    .replace(/Fibra\s+alimentar/gi, 'Dietary fibre')
    .replace(/Sódio/gi, 'Sodium')
    .replace(/Por\s+porção\s*(?:de)?/gi, 'Serving size')
    .replace(/毫克\s*\(mg\)/gi, '毫克')
    .replace(/克\s*\(g\)/gi, '公克')
    .replace(/每份\s*\(\s*(\d+(?:\.\d+)?)\s*(ml|mL|毫升|g|克|公克)\s*\)/g, '每一份量 $1 $2');

  if (!/Sódio|Sodium|鈉/i.test(out)) {
    const salMatch = out.match(/\bSal\b[^\d\n]*(\d+(?:[.,]\d+)?)\s*(g|mg)\b/i);
    if (salMatch) {
      const val = Number(salMatch[1].replace(',', '.'));
      const sodiumMg = salMatch[2].toLowerCase() === 'mg' ? Math.round(val * 0.4) : Math.round(val * 400);
      out += `\nSodium ${sodiumMg} mg`;
    }
  }

  if (!/大卡|kcal/i.test(out)) {
    out = out.replace(/(\d+(?:\.\d+)?)\s*(?:千焦|kJ)(?:\s*\(kJ\))?/gi, (_m, kj) => {
      const kcal = Math.round(Number(kj) / 4.184);
      return `${kcal} 大卡`;
    });
  } else {
    out = out.replace(/千焦\s*\(kJ\)/gi, '千焦');
  }
  return out;
}

interface ExtraLocalRule {
  pattern: RegExp;
  zhConcern: string;
  enConcern: string;
  ptConcern: string;
  /** 若符合特定慢性病，當原本為綠燈時升為黃燈並補充建議 */
  elevateForConditions?: string[];
  zhAdvice?: string;
  enAdvice?: string;
  ptAdvice?: string;
}

const EXTRA_LOCAL_RULES: ExtraLocalRule[] = [
  {
    pattern: /咖啡因|濃縮咖啡|黑咖啡|烏龍茶|綠茶|紅茶|抹茶|能量飲料|caffeine|espresso|cafeína/i,
    zhConcern: '含咖啡因／茶鹼來源成分（晚上或心悸、高血壓族群宜留意）',
    enConcern: 'Contains caffeine/tea source (limit if sensitive, hypertensive, or before sleep)',
    ptConcern: 'Contém cafeína ou extracto de chá (modere se for sensível, hipertenso ou antes de dormir)',
    elevateForConditions: ['hypertension', 'heart_disease'],
    zhAdvice: '含咖啡因來源，建議白天適量飲用，避免影響血壓或睡眠。',
    enAdvice: 'Contains caffeine; enjoy in moderation earlier in the day to protect blood pressure and sleep.',
    ptAdvice: 'Contém cafeína; consuma com moderação durante o dia para proteger a tensão arterial e o sono.',
  },
  {
    pattern: /阿斯巴甜|安賽蜜|安赛蜜|三氯蔗糖|蔗糖素|糖精|赤蘚糖醇|赤藓糖醇|木糖醇|山梨糖醇|aspartame|sucralose|erythritol|xylitol/i,
    zhConcern: '含人工甜味劑或糖醇（過量可能引起腸胃脹氣，仍建議適量）',
    enConcern: 'Contains artificial sweetener or sugar alcohol (excess may cause bloating)',
    ptConcern: 'Contém edulcorantes artificiais ou polióis (o excesso pode causar desconforto gastrointestinal)',
  },
  {
    pattern: /白砂糖|果葡糖漿|果葡糖浆|高果糖|麥芽糖漿|麦芽糖浆|濃縮.*汁|浓缩.*汁|glucose syrup|fructose|xarope de glicose|açúcar/i,
    zhConcern: '配料含精緻糖／濃縮果汁（血糖波動族群須留意總糖分）',
    enConcern: 'Contains added sugar or juice concentrate (watch blood sugar impact)',
    ptConcern: 'Contém açúcares adicionados ou sumo concentrado (atenção ao impacto na glicemia)',
    elevateForConditions: ['diabetes'],
    zhAdvice: '配料含白砂糖或濃縮果汁，控糖族群建議改選無糖飲品或減半份量。',
    enAdvice: 'Contains added sugar or juice concentrate; choose unsweetened drinks or a smaller portion for blood sugar control.',
    ptAdvice: 'Contém açúcar adicionado ou sumo concentrado; prefira bebidas sem açúcar ou reduza a porção.',
  },
  {
    pattern: /氫化植物油|氢化植物油|部分氫化|部分氢化|起酥油|人造奶油|植脂末|奶精|hydrogenated|óleo vegetal hidrogenado/i,
    zhConcern: '含氫化油／奶精類成分（可能含反式脂肪與飽和脂肪）',
    enConcern: 'Contains hydrogenated oil or non-dairy creamer (watch trans/saturated fat)',
    ptConcern: 'Contém óleo hidrogenado ou natas vegetais (atenção às gorduras trans e saturadas)',
    elevateForConditions: ['hyperlipidemia', 'heart_disease', 'hypertension'],
    zhAdvice: '含氫化油或奶精成分，心血管與血脂族群建議少吃。',
    enAdvice: 'Contains hydrogenated oil or creamer; limit intake for heart and cholesterol health.',
    ptAdvice: 'Contém óleo hidrogenado; reduza o consumo para proteger o coração e o colesterol.',
  },
  {
    pattern: /六偏磷酸鈉|六偏磷酸钠|三聚磷酸鈉|三聚磷酸钠|焦磷酸鈉|焦磷酸钠|磷酸鹽|磷酸盐|fosfato/i,
    zhConcern: '含磷酸鹽類食品添加劑（腎臟病族群須注意磷攝取）',
    enConcern: 'Contains phosphate additives (limit if managing kidney health)',
    ptConcern: 'Contém aditivos de fosfato (limite o consumo se tiver doença renal)',
    elevateForConditions: ['kidney_disease'],
    zhAdvice: '含磷酸鹽類添加劑，腎臟保健族群建議減少這類加工飲品或食品。',
    enAdvice: 'Contains phosphate additives; limit processed items if managing kidney health.',
    ptAdvice: 'Contém aditivos de fosfato; reduza alimentos processados para proteger a função renal.',
  },
];

function enrichLocalResult(
  result: LabelAnalysisResult,
  rawText: string,
  conditionIds: string[],
  language: Language,
): LabelAnalysisResult {
  if (result.ocr_failed) return result;
  const concerns = [...(result.nutrition_concerns ?? [])];
  const extraAdvice: string[] = [];
  let nextRisk = result.risk_level;

  for (const rule of EXTRA_LOCAL_RULES) {
    if (!rule.pattern.test(rawText)) continue;
    const msg =
      language === 'en' ? rule.enConcern : language === 'pt' ? rule.ptConcern : rule.zhConcern;
    if (!concerns.includes(msg)) {
      concerns.push(msg);
    }
    if (
      rule.elevateForConditions &&
      rule.elevateForConditions.some((id) => conditionIds.includes(id))
    ) {
      if (nextRisk === 'green') {
        nextRisk = 'yellow';
      }
      const advice =
        language === 'en' ? rule.enAdvice : language === 'pt' ? rule.ptAdvice : rule.zhAdvice;
      if (advice && !extraAdvice.includes(advice)) {
        extraAdvice.push(advice);
      }
    }
  }

  return {
    ...result,
    risk_level: nextRisk,
    nutrition_concerns: concerns,
    alternative_advice:
      extraAdvice.length > 0
        ? [result.alternative_advice, ...extraAdvice].filter(Boolean).join(' ')
        : result.alternative_advice,
  };
}

/** 在裝置上跑規則引擎（不上傳任何東西）。 */
function analyzeByLocal(req: AnalyzeRequest): LabelAnalysisResult {
  const names = buildConditionNames(req.conditionIds, req.customCondition);
  const normalized = normalizeNutritionText(req.ocrText);
  const base = analyzeLabelLocally({
    ocrText: normalized,
    conditions: names,
    profileId: req.profileId,
    language: toLibLanguage(req.language),
    // ⚠️ 前端不要傳 dataHandling —— 預設值 'local_only' 就是它該有的值。
    //    傳錯會讓回應的隱私標記與實際行為不一致。
  });
  const localized =
    req.language === 'pt'
      ? localizeLocalAnalysisToPt(base, req.conditionIds, req.customCondition)
      : base;
  return normalizeResultUnits(enrichLocalResult(localized, req.ocrText, req.conditionIds, req.language));
}

/**
 * 依模式執行分析。
 *
 * @throws {AnalyzeError}
 */
export async function analyze(req: AnalyzeRequest): Promise<LabelAnalysisResult> {
  if (req.signal?.aborted) {
    throw new AnalyzeError('ABORTED', 'aborted');
  }

  if (req.mode === 'cloud_image') {
    if (req.imageDataUrl) {
      try {
        const recognized = await recognizeLabelWithDeepSeek(req.imageDataUrl, req.language, {
          signal: req.signal,
        });
        return analyzeByCloudText({ ...req, ocrText: recognized });
      } catch (e) {
        if (e instanceof OcrError) {
          throw new AnalyzeError(e.message, e.kind);
        }
        throw e;
      }
    }
    if (!req.ocrText.trim()) {
      throw new AnalyzeError(
        req.language === 'en'
          ? 'Please photograph a clear nutrition label or enter the label text first.'
          : req.language === 'pt'
            ? 'Fotografe primeiro um rótulo nutricional nítido ou introduza o texto.'
            : '請先拍攝清晰的營養標示或手動輸入標示文字。',
        'ocr_required',
      );
    }
    return analyzeByCloudText(req);
  }

  if (!req.ocrText.trim()) {
    throw new AnalyzeError(
      req.language === 'en'
        ? 'Please photograph a clear nutrition label or enter the label text first.'
        : req.language === 'pt'
          ? 'Fotografe primeiro um rótulo nutricional nítido ou introduza o texto.'
          : '請先拍攝清晰的營養標示或手動輸入標示文字。',
      'ocr_required',
    );
  }

  switch (req.mode) {
    case 'local_only':
      return analyzeByLocal(req);

    case 'cloud_text':
      return analyzeByCloudText(req);

    default:
      throw new AnalyzeError(
        req.language === 'en'
          ? 'Unknown analysis mode. Please check Settings.'
          : req.language === 'pt'
            ? 'Modo de análise desconhecido. Verifique as Definições.'
            : '無法識別的分析模式，請於設定重新選擇。',
        'server',
      );
  }
}

/**
 * 從分析結果取出品名（給紀錄用）。
 *
 * 【上游的教訓（App.tsx:2004）】
 *   舊做法是用 AI 文案的關鍵字去猜，只認得 5 種
 *   （泡麵／燕麥／豆漿／蘇打餅／牛奶），其餘一律叫「健康安心選購食品」——
 *   使用者的抱怨就是「名稱常常不對」。
 *   正確做法是先用 `labelParser` 從**標籤原文**抽 `foodName`，
 *   抽不到才退回通用名稱。
 */
export function extractRecordFoodName(
  result: LabelAnalysisResult,
  ocrText: string,
  t: (key: any) => string,
): string {
  try {
    const parsed = buildRecognitionResult(ocrText);
    const fromLabel = parsed?.profile?.foodName?.trim();
    if (fromLabel && fromLabel !== '這包食品') return fromLabel;
  } catch (e) {
    // 解析失敗不影響主要流程
    console.warn('[analyze] 取品名失敗', e);
  }

  // 退回：AI 文案裡的【】包住的品名
  const bracket = (text?: string) => {
    if (!text) return null;
    const m = text.match(/【(.*?)】/);
    return m && m[1] ? m[1] : null;
  };
  const fromWarning = bracket(result.warning_title);
  if (fromWarning) return fromWarning;
  const fromSummary = bracket(result.plain_summary);
  if (fromSummary) return fromSummary;

  // 最後退回通用名稱（本身是雙語的，不會有中文殘留）
  if (result.risk_level === 'green') return t('foodname.green');
  if (result.risk_level === 'yellow') return t('foodname.yellow');
  return t('foodname.red');
}

/**
 * 建立一筆飲食紀錄。
 *
 * ⚠️ `dateString` 用**介面語言**，`lang` 欄位記**標籤語言**。
 *    上游有一段很長的註解（App.tsx:2122）說明這個區分：
 *    紀錄的**內容**屬於標籤 → 跟標籤語言；
 *    紀錄的**時間**屬於使用者 → 跟介面語言。
 *    混用會導致「中文介面 + 英文標籤」時時間顯示成英文格式。
 */
export function buildDietRecord(
  result: LabelAnalysisResult,
  ocrText: string,
  conditionIds: string[],
  customCondition: string,
  language: Language,
  t: (key: any) => string,
): DietRecord {
  return {
    id: `rec-${Date.now()}`,
    timestamp: Date.now(),
    dateString: formatScanTime(language, new Date()),
    foodName: extractRecordFoodName(result, ocrText, t),
    risk_level: result.risk_level,
    warning_title: result.warning_title,
    plain_summary: result.plain_summary,
    alternative_advice: result.alternative_advice,
    matched_conditions: buildConditionNames(conditionIds, customCondition),
    lang: language as DietRecord['lang'],
  };
}

/**
 * 產生掃描時間字串。
 *
 * ⚠️ 不能用 `t()` —— `t()` 綁的是**當前介面語言**，
 *    但這裡要能指定語言（紀錄時間跟介面語言，不是跟標籤語言）。
 *    所以直接查字典並自己做插值。
 */
export function formatScanTime(lang: Language, d: Date): string {
  const dict = lang === 'pt' ? PT_TRANSLATIONS : TRANSLATIONS[lang] ?? TRANSLATIONS['zh-TW'];
  const hours = d.getHours();
  const clock = `${String(hours % 12 || 12).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const datePart = String(dict['history.dateFormat'])
    .split('{m}')
    .join(String(d.getMonth() + 1))
    .split('{d}')
    .join(String(d.getDate()))
    .split('{ampm}')
    .join(hours < 12 ? dict['history.am'] : dict['history.pm']);
  return String(dict['history.justNow']).split('{time}').join(`${datePart} ${clock}`);
}
