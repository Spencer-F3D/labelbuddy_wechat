/**
 * DeepSeek 視覺 OCR 服務 —— 將包裝圖片辨識為營養標示與成分純文字。
 *
 * 使用 DeepSeek 原生視覺模型（`deepseek-flash`，OpenAI 相容格式）。
 * API Key 由建置期 `defineConstants` 注入 `__DEEPSEEK_API_KEY__`（來源為 `.env.local`
 * 或環境變數 `TARO_APP_DEEPSEEK_API_KEY`），不寫死於原始碼中。
 */

import type { AppLanguage as Language } from '../i18n/types';
import { createLinkedAbortSignal } from './scanSession';
import { buildWorkerAuthHeaders } from './workerAuth';

function resolveFetch(): (input: string, init?: any) => Promise<any> {
  const g = globalThis as any;
  if (typeof g?.fetch === 'function') return g.fetch;
  if (typeof fetch === 'function') return fetch as any;
  throw new Error('fetch is not available');
}

declare const __DEEPSEEK_API_KEY__: string | undefined;
declare const __OCR_PROXY_URL__: string | undefined;

const DEEPSEEK_API_URL = 'https://api.deepseek.com/chat/completions';
const DEEPSEEK_VISION_MODEL = 'deepseek-flash';

export type OcrErrorKind =
  | 'mode_unavailable'
  | 'rate_limited'
  | 'network'
  | 'server'
  | 'aborted'
  | 'ocr_required';

export class OcrError extends Error {
  kind: OcrErrorKind;
  constructor(message: string, kind: OcrErrorKind) {
    super(message);
    this.name = 'OcrError';
    this.kind = kind;
  }
}

export function getOcrProxyUrl(): string {
  try {
    if (typeof __OCR_PROXY_URL__ === 'string' && __OCR_PROXY_URL__.trim()) {
      return __OCR_PROXY_URL__.trim().replace(/\/$/, '');
    }
  } catch {
    /* 非建置環境可能未定義 __OCR_PROXY_URL__ */
  }
  const fromEnv =
    typeof process !== 'undefined' ? process.env?.TARO_APP_OCR_PROXY_URL : undefined;
  return typeof fromEnv === 'string' ? fromEnv.trim().replace(/\/$/, '') : '';
}

export function getDeepSeekApiKey(): string {
  try {
    if (typeof __DEEPSEEK_API_KEY__ === 'string' && __DEEPSEEK_API_KEY__.trim()) {
      return __DEEPSEEK_API_KEY__.trim();
    }
  } catch {
    /* 非建置環境（如純 Node 測試）可能未定義 __DEEPSEEK_API_KEY__ */
  }
  const fromEnv =
    typeof process !== 'undefined' ? process.env?.TARO_APP_DEEPSEEK_API_KEY : undefined;
  return typeof fromEnv === 'string' ? fromEnv.trim() : '';
}

async function recognizeViaProxy(
  proxyUrl: string,
  imageDataUrl: string,
  language: Language,
  options?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<string> {
  if (options?.signal?.aborted) {
    throw new OcrError(
      language === 'en' ? 'OCR cancelled.' : language === 'pt' ? 'Leitura OCR cancelada.' : '已取消圖片辨識。',
      'aborted',
    );
  }

  const linked = createLinkedAbortSignal(options?.signal, options?.timeoutMs ?? 35000);
  let response: any;
  try {
    response = await resolveFetch()(`${proxyUrl}/api/ocr`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildWorkerAuthHeaders('POST', '/api/ocr'),
      },
      body: JSON.stringify({ imageDataUrl, language }),
      signal: linked.signal,
    });
  } catch (e) {
    if (options?.signal?.aborted || ((e as any)?.name === 'AbortError' && !linked.didTimeout())) {
      throw new OcrError(
        language === 'en' ? 'OCR cancelled.' : language === 'pt' ? 'Leitura OCR cancelada.' : '已取消圖片辨識。',
        'aborted',
      );
    }
    const detail = linked.didTimeout()
      ? language === 'en'
        ? ' (timeout)'
        : language === 'pt'
          ? ' (tempo esgotado)'
          : '（連線逾時）'
      : e instanceof Error && e.message
        ? `（${e.message}）`
        : '';
    throw new OcrError(
      language === 'en'
        ? `Network error while contacting OCR proxy${detail}.`
        : language === 'pt'
          ? `Erro de rede ao contactar o proxy OCR${detail}.`
          : `連線 OCR 代理伺服器失敗${detail}，請檢查網路與合法網域設定。`,
      'network',
    );
  } finally {
    linked.cleanup();
  }

  const data: any = await response.json().catch(() => ({}));
  if (!response.ok) {
    const msg = typeof data?.message === 'string' && data.message.trim() ? data.message.trim() : '';
    if (response.status === 429 || data?.error === 'RATE_LIMITED') {
      throw new OcrError(
        msg ||
          (language === 'en'
            ? 'Rate limit exceeded.'
            : language === 'pt'
              ? 'Limite de pedidos excedido. Tente mais tarde.'
              : '辨識次數過多，請稍後再試。'),
        'rate_limited',
      );
    }
    if (response.status === 422 || data?.error === 'UNREADABLE') {
      throw new OcrError(
        msg ||
          (language === 'en'
            ? 'Could not read nutrition numbers from this photo.'
            : language === 'pt'
              ? 'Não foi possível ler os números nutricionais nesta foto.'
              : '這張照片看不清楚營養數字，請重拍或改用貼上文字。'),
        'ocr_required',
      );
    }
    if (data?.error === 'OCR_PROXY_NOT_CONFIGURED') {
      throw new OcrError(msg || 'OCR 代理伺服器尚未設定金鑰。', 'mode_unavailable');
    }
    throw new OcrError(
      msg ||
        (language === 'en'
          ? `OCR proxy error (${response.status}).`
          : language === 'pt'
            ? `Erro no serviço OCR (${response.status}).`
            : `OCR 代理服務異常（${response.status}）。`),
      'server',
    );
  }

  if (response.ok && (data?.unreadable || data?.success === false || data?.error === 'UNREADABLE')) {
    const msg = typeof data?.message === 'string' && data.message.trim() ? data.message.trim() : '';
    throw new OcrError(
      msg ||
        (language === 'en'
          ? 'Could not read nutrition numbers from this photo. Please retake closer in better light or paste text.'
          : language === 'pt'
            ? 'Não foi possível ler os números nutricionais nesta foto. Aproxime mais com boa luz ou cole o texto.'
            : '這張照片看不清楚營養數字，請拿近一點、避開反光再拍一次，或改用手動輸入。'),
      'ocr_required',
    );
  }

  const text = String(data?.text ?? '').trim();
  if (!text) {
    throw new OcrError(
      language === 'en'
        ? 'Could not read nutrition numbers from this photo.'
        : language === 'pt'
          ? 'Não foi possível ler os números nutricionais nesta foto.'
          : '這張照片看不清楚營養數字，請重拍或改用貼上文字。',
      'ocr_required',
    );
  }
  return text;
}

/**
 * 呼叫後端代理（優先）或 DeepSeek 視覺模型讀取包裝上的營養標示與成分表文字。
 * 回傳可直接餵給 `analyzeLabelLocally` 或 `/api/analyze-label` 的純文字。
 */
export async function recognizeLabelWithDeepSeek(
  imageDataUrl: string,
  language: Language,
  options?: {
    localOnly?: boolean;
    blockPhotoUpload?: boolean;
    signal?: AbortSignal;
    timeoutMs?: number;
  },
): Promise<string> {
  if (options?.signal?.aborted) {
    throw new OcrError(
      language === 'en' ? 'OCR cancelled.' : language === 'pt' ? 'Leitura OCR cancelada.' : '已取消圖片辨識。',
      'aborted',
    );
  }

  if (options?.localOnly || options?.blockPhotoUpload) {
    throw new OcrError(
      language === 'en'
        ? 'Current privacy mode never uploads photos. Use on-device OCR or paste text manually.'
        : language === 'pt'
          ? 'O modo de privacidade actual nunca envia fotos. Use OCR local ou cole o texto manualmente.'
          : '目前隱私模式不上傳圖片，請改用本機 OCR 或手動貼上文字。',
      'mode_unavailable',
    );
  }

  const proxyUrl = getOcrProxyUrl();
  if (proxyUrl) {
    return recognizeViaProxy(proxyUrl, imageDataUrl, language, {
      signal: options?.signal,
      timeoutMs: options?.timeoutMs,
    });
  }

  const apiKey = getDeepSeekApiKey();
  if (!apiKey) {
    throw new OcrError(
      language === 'en'
        ? 'OCR proxy URL is not configured. Set TARO_APP_OCR_PROXY_URL in .env.local and rebuild.'
        : '尚未設定 OCR 代理網址，請於 .env.local 設定 TARO_APP_OCR_PROXY_URL 後重新編譯。',
      'mode_unavailable',
    );
  }

  const prompt =
    language === 'en'
      ? [
          'Transcribe verbatim from this food image: product name (if visible), full Nutrition Facts numbers & units, and Ingredients/Allergens.',
          'Output plain text only, no commentary.',
          'If no nutrition label or numbers are readable, reply exactly: UNREADABLE',
        ].join('\n')
      : language === 'pt'
        ? [
            'Transcreva literalmente desta imagem alimentar: nome do produto (se visível), tabela de Informação Nutricional completa com números e unidades, e Ingredientes/Alergénios.',
            'Devolva apenas texto simples, sem comentários.',
            'Se não houver rótulo nutricional ou números legíveis, responda exactamente: UNREADABLE',
          ].join('\n')
        : [
            '請逐字抄錄圖片中的食品品名（若有）、完整營養標示數字與單位，以及成分／過敏原。',
            '只輸出純文字原文，不加解釋或評論。',
            '若看不到營養標示或數字模糊無法辨識，請只回覆：UNREADABLE',
          ].join('\n');

  const linked = createLinkedAbortSignal(options?.signal, options?.timeoutMs ?? 35000);
  let response: any;
  try {
    response = await resolveFetch()(DEEPSEEK_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: DEEPSEEK_VISION_MODEL,
        reasoning_effort: 'none',
        thinking: { type: 'disabled' },
        temperature: 0,
        max_tokens: 1024,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: imageDataUrl } },
            ],
          },
        ],
      }),
      signal: linked.signal,
    });
  } catch (e) {
    if (options?.signal?.aborted || ((e as any)?.name === 'AbortError' && !linked.didTimeout())) {
      throw new OcrError(
        language === 'en'
          ? 'OCR cancelled.'
          : language === 'pt'
            ? 'Leitura OCR cancelada.'
            : '已取消圖片辨識。',
        'aborted',
      );
    }
    throw new OcrError(
      language === 'en'
        ? 'Network error while contacting DeepSeek OCR.'
        : language === 'pt'
          ? 'Erro de rede ao contactar o serviço OCR DeepSeek.'
          : '連線 DeepSeek 圖片辨識失敗，請檢查網路與合法網域設定。',
      'network',
    );
  } finally {
    linked.cleanup();
  }

  if (!response.ok) {
    const errJson: any = await response.json().catch(() => ({}));
    const msg =
      typeof errJson?.error?.message === 'string' && errJson.error.message.trim()
        ? errJson.error.message.trim()
        : '';

    if (response.status === 429) {
      throw new OcrError(
        msg ||
          (language === 'en'
            ? 'DeepSeek rate limit exceeded.'
            : language === 'pt'
              ? 'Limite de pedidos DeepSeek excedido.'
              : 'DeepSeek 呼叫次數過多，請稍後再試。'),
        'rate_limited',
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new OcrError(
        msg ||
          (language === 'en'
            ? 'Invalid DeepSeek API key.'
            : language === 'pt'
              ? 'Chave de API DeepSeek inválida ou sem permissão.'
              : 'DeepSeek API Key 無效或權限不足。'),
        'mode_unavailable',
      );
    }
    throw new OcrError(
      msg ||
        (language === 'en'
          ? `DeepSeek OCR error (${response.status}).`
          : language === 'pt'
            ? `Erro do serviço OCR DeepSeek (${response.status}).`
            : `DeepSeek 辨識服務異常（${response.status}）。`),
      'server',
    );
  }

  const data: any = await response.json().catch(() => ({}));
  const text = String(data?.choices?.[0]?.message?.content ?? '').trim();

  if (!text || text === 'UNREADABLE') {
    throw new OcrError(
      language === 'en'
        ? 'Could not read nutrition numbers from this photo. Please retake closer in better light.'
        : language === 'pt'
          ? 'Não foi possível ler os valores nutricionais nesta fotografia. Aproxime a câmara com boa luz e tente novamente.'
          : '這張照片看不清楚營養數字，請拿近一點、避開反光再拍一次，或改用貼上文字。',
      'ocr_required',
    );
  }

  return text;
}
