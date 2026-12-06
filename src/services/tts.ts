/**
 * 雲端語音朗讀服務（TTS）—— 透過自有 Cloudflare Worker `/api/tts` 取得 MP3，
 * 在微信小程序以 `wx.createInnerAudioContext()` 播放，在 H5 退回瀏覽器 `Audio`。
 */

import type { Language } from '../lib/src/i18n/translations';
import { getOcrProxyUrl } from './ocr';

const DEFAULT_TTS_ORIGIN = 'https://labelbuddy-ocr-proxy.labelbuddy-ai.workers.dev';

let activeStopper: (() => void) | null = null;

export interface SpeakCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

/**
 * 將長句依標點符號切分為每段不超過 `maxLen` 字元的片段，避免單次 TTS 請求過長被截斷。
 */
export function splitSpeechChunks(rawText: string, maxLen = 160): string[] {
  const clean = (rawText || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const parts = clean.split(/(?<=[。！？；.!?;，,])\s*/);
  const chunks: string[] = [];
  let current = '';

  for (const part of parts) {
    if (!part) continue;
    if (part.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      for (let i = 0; i < part.length; i += maxLen) {
        chunks.push(part.slice(i, i + maxLen));
      }
      continue;
    }
    if ((current + part).length > maxLen) {
      if (current) chunks.push(current);
      current = part;
    } else {
      current += part;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function buildTtsUrl(text: string, language: Language): string {
  const base = getOcrProxyUrl() || DEFAULT_TTS_ORIGIN;
  const lang = language === 'en' ? 'en' : 'zh-TW';
  return `${base}/api/tts?lang=${encodeURIComponent(lang)}&text=${encodeURIComponent(text)}`;
}

export function stopSpeech(): void {
  if (activeStopper) {
    const fn = activeStopper;
    activeStopper = null;
    fn();
  }
}

export function speakText(
  text: string,
  language: Language,
  callbacks: SpeakCallbacks = {},
): boolean {
  stopSpeech();

  const chunks = splitSpeechChunks(text);
  if (chunks.length === 0) {
    return false;
  }

  const wxApi = (globalThis as any).wx;
  let cancelled = false;
  let index = 0;

  if (wxApi && typeof wxApi.createInnerAudioContext === 'function') {
    const ctx = wxApi.createInnerAudioContext();
    if (typeof wxApi.setInnerAudioOption === 'function') {
      try {
        wxApi.setInnerAudioOption({ obeyMuteSwitch: false });
      } catch {
        /* 忽略不支援的基礎庫 */
      }
    }

    const cleanup = () => {
      cancelled = true;
      try {
        ctx.stop();
      } catch {
        /* 忽略 */
      }
      try {
        ctx.destroy();
      } catch {
        /* 忽略 */
      }
    };

    activeStopper = cleanup;

    const playNext = () => {
      if (cancelled) return;
      if (index >= chunks.length) {
        if (activeStopper === cleanup) activeStopper = null;
        cleanup();
        callbacks.onEnd?.();
        return;
      }
      ctx.src = buildTtsUrl(chunks[index++], language);
      ctx.play();
    };

    ctx.onEnded(() => {
      playNext();
    });

    ctx.onError(() => {
      if (cancelled) return;
      if (activeStopper === cleanup) activeStopper = null;
      cleanup();
      callbacks.onError?.();
    });

    callbacks.onStart?.();
    playNext();
    return true;
  }

  const AudioCtor = (globalThis as any).Audio;
  if (typeof AudioCtor === 'function') {
    let audio: any = null;
    const cleanup = () => {
      cancelled = true;
      if (audio) {
        try {
          audio.pause();
          audio.src = '';
        } catch {
          /* 忽略 */
        }
        audio = null;
      }
    };
    activeStopper = cleanup;

    const playNext = () => {
      if (cancelled) return;
      if (index >= chunks.length) {
        if (activeStopper === cleanup) activeStopper = null;
        cleanup();
        callbacks.onEnd?.();
        return;
      }
      audio = new AudioCtor(buildTtsUrl(chunks[index++], language));
      audio.onended = () => playNext();
      audio.onerror = () => {
        if (cancelled) return;
        if (activeStopper === cleanup) activeStopper = null;
        cleanup();
        callbacks.onError?.();
      };
      Promise.resolve(audio.play()).catch(() => {
        if (cancelled) return;
        if (activeStopper === cleanup) activeStopper = null;
        cleanup();
        callbacks.onError?.();
      });
    };

    callbacks.onStart?.();
    playNext();
    return true;
  }

  return false;
}
