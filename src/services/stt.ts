/**
 * 語音轉文字服務（STT，純模組，不依賴 @tarojs/taro）。
 *
 * 透過自有 Cloudflare Worker `/api/stt`（Workers AI Whisper）將 MP3 base64 轉為文字。
 * 嚴格遵守「只在本機」隱私邊界：`localOnly: true` 時絕不上傳語音資料。
 */

import type { AppLanguage as Language } from '../i18n/types';
import { getOcrProxyUrl } from './ocr';
import { buildWorkerAuthHeaders } from './workerAuth';

const DEFAULT_PROXY_ORIGIN = 'https://labelbuddy-ocr-proxy.labelbuddy-ai.workers.dev';

function resolveFetch(): (input: string, init?: any) => Promise<any> {
  const g = globalThis as any;
  if (typeof g?.fetch === 'function') return g.fetch;
  if (typeof fetch === 'function') return fetch as any;
  throw new Error('fetch is not available');
}

export type SttErrorKind =
  | 'invalid'
  | 'empty_speech'
  | 'too_large'
  | 'offline_disabled'
  | 'not_configured'
  | 'rate_limited'
  | 'network'
  | 'server';

export class SttError extends Error {
  kind: SttErrorKind;
  constructor(message: string, kind: SttErrorKind) {
    super(message);
    this.name = 'SttError';
    this.kind = kind;
  }
}

export function stripAudioDataUrlPrefix(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^data:audio\/[^;]+;base64,/i, '')
    .replace(/\s+/g, '');
}

export async function transcribeVoiceAudio(
  audioBase64: string,
  language: Language,
  options?: { localOnly?: boolean },
): Promise<string> {
  const en = language === 'en';
  const pt = language === 'pt';

  if (options?.localOnly) {
    throw new SttError(
      en
        ? 'On-device mode does not upload audio. Use keyboard dictation or switch to cloud mode in Settings.'
        : pt
          ? 'O modo local não envia áudio. Use o ditado do teclado ou mude para o modo na nuvem.'
          : '「只在本機」模式不會上傳語音；請改用鍵盤語音輸入，或在設定切換為雲端模式。',
      'offline_disabled',
    );
  }

  const cleaned = stripAudioDataUrlPrefix(audioBase64);
  if (!cleaned) {
    throw new SttError(
      en
        ? 'No audio captured. Please try recording again.'
        : pt
          ? 'Não foi captado áudio válido. Tente gravar novamente.'
          : '未錄到有效音訊，請再試一次。',
      'invalid',
    );
  }

  const base = getOcrProxyUrl() || DEFAULT_PROXY_ORIGIN;
  const endpoint = `${base}/api/stt`;

  let response: any;
  try {
    response = await resolveFetch()(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildWorkerAuthHeaders('POST', '/api/stt'),
      },
      body: JSON.stringify({ audioBase64: cleaned, language }),
    });
  } catch {
    throw new SttError(
      en
        ? 'Network error while transcribing voice. Please check your connection.'
        : pt
          ? 'Erro de rede na transcrição de voz. Verifique a ligação.'
          : '語音辨識網路連線失敗，請檢查網路後再試。',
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
      throw new SttError(
        serverMsg ||
          (en
            ? 'Too many voice requests. Please wait a moment and try again.'
            : pt
              ? 'Demasiados pedidos de voz. Aguarde um momento.'
              : '語音辨識請求過於頻繁，請稍候再試。'),
        'rate_limited',
      );
    }

    if (response.status === 413 || payload?.error === 'AUDIO_TOO_LARGE') {
      throw new SttError(
        serverMsg ||
          (en
            ? 'Recording is too long. Please keep it under 30 seconds.'
            : pt
              ? 'Gravação demasiado longa. Mantenha abaixo de 30 segundos.'
              : '錄音時間過長，請控制在 30 秒以內。'),
        'too_large',
      );
    }

    if (response.status === 422 || payload?.error === 'EMPTY_SPEECH') {
      throw new SttError(
        serverMsg ||
          (en
            ? 'Could not hear clear speech. Please speak closer and try again.'
            : pt
              ? 'Não foi possível ouvir fala nítida. Aproxime-se do microfone.'
              : '沒有聽清楚您說的內容，請靠近麥克風再說一次。'),
        'empty_speech',
      );
    }

    if (response.status === 400 || payload?.error === 'INVALID_AUDIO' || payload?.error === 'INVALID_JSON') {
      throw new SttError(
        serverMsg || (en ? 'Invalid audio format.' : pt ? 'Formato de áudio inválido.' : '錄音格式無效，請再試一次。'),
        'invalid',
      );
    }

    if (payload?.error === 'STT_NOT_CONFIGURED') {
      throw new SttError(
        serverMsg ||
          (en
            ? 'Voice transcription is not enabled on the server yet.'
            : pt
              ? 'Transcrição de voz ainda não activada no servidor.'
              : '雲端語音辨識服務尚未啟用。'),
        'not_configured',
      );
    }

    throw new SttError(
      serverMsg ||
        (en
          ? `Speech recognition error (${response.status}).`
          : pt
            ? `Erro no reconhecimento de voz (${response.status}).`
            : `語音辨識服務異常（${response.status}）。`),
      'server',
    );
  }

  const text = String(payload?.text ?? '').trim();
  if (!text) {
    throw new SttError(
      en
        ? 'Could not hear clear speech. Please speak closer and try again.'
        : pt
          ? 'Não foi possível ouvir fala nítida. Aproxime-se do microfone.'
          : '沒有聽清楚您說的內容，請靠近麥克風再說一次。',
      'empty_speech',
    );
  }
  return text;
}
