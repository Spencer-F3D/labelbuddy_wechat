/**
 * 健康問答服務（純業務邏輯，不依賴 @tarojs/taro）。
 *
 * - `localOnly: true` 時純離線作答（`answerHealthQuestionLocally`），絕不觸發網路。
 * - 雲端模式組裝慢性病／過敏原＋藍牙健康監測摘要＋使用者身分＋可選最近掃描食品脈絡，
 *   以 HMAC-SHA256 簽章呼叫 Worker `/api/ask-health-question`。
 */

import { DEFAULT_PROFILE_ID } from '../lib/src/data/learnerProfiles';
import { TRANSLATIONS, type Language } from '../lib/src/i18n/translations';
import { answerHealthQuestionLocally } from '../lib/server/localAnalysis';
import type { HealthQuestionAnswer, LabelAnalysisResult } from '../lib/src/types';
import { buildConditionNames, extractRecordFoodName } from './analyze';
import {
  evaluateHealthAlerts,
  getLatestHealthSnapshot,
  type LatestHealthSnapshot,
} from './healthKit';
import { getOcrProxyUrl } from './ocr';
import { buildWorkerAuthHeaders } from './workerAuth';
import { normalizeNutrientUnit } from '../utils/units';

const DEFAULT_PROXY_ORIGIN = 'https://labelbuddy-ocr-proxy.labelbuddy-ai.workers.dev';
export const MAX_QA_QUESTION_LEN = 500;
export const MAX_FOOD_CONTEXT_LEN = 600;

export type QaErrorKind =
  | 'empty_question'
  | 'too_long'
  | 'rate_limited'
  | 'network'
  | 'server'
  | 'invalid_response';

export class QaError extends Error {
  kind: QaErrorKind;
  constructor(message: string, kind: QaErrorKind) {
    super(message);
    this.name = 'QaError';
    this.kind = kind;
  }
}

export interface AskHealthQuestionRequest {
  question: string;
  language: Language;
  conditionIds: string[];
  customCondition: string;
  profileId?: string | null;
  localOnly: boolean;
  healthSnapshot?: LatestHealthSnapshot;
  recentScanSummary?: string;
  fetchImpl?: (input: string, init?: any) => Promise<any>;
}

function resolveFetch(customFetch?: (input: string, init?: any) => Promise<any>): (input: string, init?: any) => Promise<any> {
  if (typeof customFetch === 'function') return customFetch;
  const g = globalThis as any;
  if (typeof g?.fetch === 'function') return g.fetch;
  if (typeof fetch === 'function') return fetch as any;
  throw new Error('fetch is not available');
}

function translateFromTable(language: Language, key: string): string {
  const table = TRANSLATIONS[language] as Record<string, string>;
  return table[key] ?? key;
}

/**
 * 將最近一次有效掃描結果整理為精簡的食品脈絡摘要（供問答可選附帶）。
 * 若尚無結果、或上次結果為 ocr_failed / photo_issue，回傳空字串。
 */
export function buildRecentScanSummary(
  result: LabelAnalysisResult | null,
  ocrText: string,
  language: Language,
  foodName?: string,
): string {
  if (!result || result.ocr_failed || result.photo_issue) return '';

  const en = language === 'en';
  const resolvedName =
    foodName?.trim() ||
    extractRecordFoodName(result, ocrText, (k) => translateFromTable(language, String(k)));

  const riskLabel =
    result.risk_level === 'red'
      ? en
        ? 'Red (High risk)'
        : '紅燈（高風險）'
      : result.risk_level === 'yellow'
        ? en
          ? 'Yellow (Caution)'
          : '黃燈（需留意）'
        : en
          ? 'Green (Safe)'
          : '綠燈（安心）';

  const parts: string[] = [
    en
      ? `Food: ${resolvedName} · Verdict: ${riskLabel}`
      : `食品：${resolvedName}｜判定：${riskLabel}`,
  ];

  const facts = (result.nutrient_facts ?? [])
    .slice(0, 3)
    .map((f) => {
      const pct = Number.isFinite(f.percent) ? ` (${f.percent}%)` : '';
      return `${f.name} ${f.value}${normalizeNutrientUnit(f.unit)}${pct}`;
    })
    .filter(Boolean);
  if (facts.length > 0) {
    parts.push(en ? `Key nutrients: ${facts.join(', ')}` : `關鍵營養素：${facts.join('、')}`);
  }

  const concerns = (result.nutrition_concerns ?? [])
    .map((c) => (typeof c === 'string' ? c.trim() : ''))
    .filter(Boolean)
    .slice(0, 3);
  if (concerns.length > 0) {
    parts.push(en ? `Concerns: ${concerns.join('; ')}` : `須注意：${concerns.join('；')}`);
  }

  const summary = (result.plain_summary || '').trim().slice(0, 160);
  if (summary) {
    parts.push(en ? `Summary: ${summary}` : `結論：${summary}`);
  }

  const joined = parts.join(en ? '. ' : '；');
  if (joined.length <= MAX_FOOD_CONTEXT_LEN) return joined;
  return `${joined.slice(0, MAX_FOOD_CONTEXT_LEN - 1)}…`;
}

/**
 * 合併使用者勾選的慢性病／過敏原與近期藍牙健康監測摘要。
 */
export function buildQaConditions(
  conditionIds: string[],
  customCondition: string,
  healthSnapshot: LatestHealthSnapshot,
  language: Language,
): string[] {
  const baseConditions = buildConditionNames(conditionIds, customCondition);
  const healthAlerts = evaluateHealthAlerts(healthSnapshot, language);
  if (!healthAlerts.summaryForPrompt) return baseConditions;

  return [
    ...baseConditions,
    language === 'en'
      ? `Recent Bluetooth health readings: ${healthAlerts.summaryForPrompt}`
      : `近期藍牙健康監測數據：${healthAlerts.summaryForPrompt}`,
  ];
}

export async function askHealthQuestion(
  req: AskHealthQuestionRequest,
): Promise<HealthQuestionAnswer> {
  const en = req.language === 'en';
  const q = String(req.question || '').trim();

  if (!q) {
    throw new QaError(
      en ? 'Please enter a question.' : '請先輸入問題。',
      'empty_question',
    );
  }
  if (q.length > MAX_QA_QUESTION_LEN) {
    throw new QaError(
      en
        ? 'Question is too long. Please keep it within 500 characters.'
        : '問題字數過長，請精簡至 500 字內。',
      'too_long',
    );
  }

  if (req.localOnly) {
    return answerHealthQuestionLocally({
      question: q,
      language: req.language,
      reason: 'user_choice',
    });
  }

  const snapshot = req.healthSnapshot ?? getLatestHealthSnapshot();
  const conditions = buildQaConditions(
    req.conditionIds,
    req.customCondition,
    snapshot,
    req.language,
  );
  const profileId = (req.profileId || '').trim() || DEFAULT_PROFILE_ID;
  const foodContext = (req.recentScanSummary || '').trim().slice(0, MAX_FOOD_CONTEXT_LEN);

  const proxyBase = getOcrProxyUrl() || DEFAULT_PROXY_ORIGIN;
  const endpoint = `${proxyBase}/api/ask-health-question`;

  let response: any;
  try {
    response = await resolveFetch(req.fetchImpl)(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildWorkerAuthHeaders('POST', '/api/ask-health-question'),
      },
      body: JSON.stringify({
        question: q,
        language: req.language,
        conditions,
        profileId,
        ...(foodContext ? { foodContext } : {}),
      }),
    });
  } catch {
    throw new QaError(
      en
        ? 'Network error while contacting the Q&A service.'
        : '健康問答網路連線失敗，請檢查網路後再試。',
      'network',
    );
  }

  const payload: any = await response.json().catch(() => ({}));
  if (!response.ok) {
    const serverMsg =
      typeof payload?.message === 'string' && payload.message.trim()
        ? payload.message.trim()
        : '';

    if (response.status === 429 || payload?.error === 'RATE_LIMITED') {
      throw new QaError(
        serverMsg ||
          (en
            ? 'Too many requests. Please wait a moment and try again.'
            : '提問次數過於頻繁，請稍候再試。'),
        'rate_limited',
      );
    }

    throw new QaError(
      serverMsg ||
        (en
          ? 'The Q&A service is temporarily unavailable.'
          : '問答服務暫時無法使用，請稍後再試。'),
      'server',
    );
  }

  if (!payload?.success || !payload?.data) {
    throw new QaError(
      en ? 'Unexpected response from Q&A service.' : '問答服務回傳格式異常。',
      'invalid_response',
    );
  }

  return payload.data as HealthQuestionAnswer;
}
