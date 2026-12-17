/**
 * 本機端側 OCR 純業務服務（不匯入 @tarojs/taro，可在 Node 直接單元測試）。
 *
 * 搭配 `src/platform/localOcr.ts`（微信原生 VisionKit `wx.createVKSession`）使用：
 *   - `local_only`（只在本機）與 `cloud_text`（只上傳文字給 AI）皆走本機 OCR，
 *     確保照片絕不離開手機。
 *   - 僅 `cloud_image`（上傳原圖給 AI）走雲端 DeepSeek Vision `/api/ocr`。
 *
 * 【為什麼要做相鄰鍵值行合併】
 *   `src/lib/server/labelParser.ts` 依行解析營養素鍵與數值（如「鈉 1850 毫克」）。
 *   端側 OCR 辨識兩欄式營養標示表時，常把左欄名稱（「鈉」）與右欄數值（「1850 毫克」）
 *   切分成相鄰兩個文字塊。這裡僅在「前一行是純營養素名稱且無數字、下一行以數字開頭」時
 *   保守合併成同一行，絕不憑空補值或改寫數字。
 */

import type { AnalysisMode } from '../lib/src/types';
import type { AppLanguage as Language } from '../i18n/types';

export type LocalOcrErrorKind =
  | 'simulator'
  | 'unsupported'
  | 'unreadable'
  | 'timeout'
  | 'aborted'
  | 'runtime';

export class LocalOcrError extends Error {
  kind: LocalOcrErrorKind;

  constructor(message: string, kind: LocalOcrErrorKind) {
    super(message);
    this.name = 'LocalOcrError';
    this.kind = kind;
  }
}

export interface LocalOcrAnchor {
  id?: number;
  type?: number;
  text?: string;
  origin?: { x: number; y: number };
  size?: { width: number; height: number };
}

export interface LocalOcrSessionLike {
  on(event: 'updateAnchors' | 'removeAnchors', fn: (...args: any[]) => void): void;
  start(cb: (err?: any) => void): void;
  runOCR(option: { frameBuffer: ArrayBuffer; width: number; height: number }): void;
  stop?(): void;
  destroy?(): void;
}

export interface LocalOcrAdapter {
  isSimulator?: () => boolean;
  isSupported: () => boolean;
  decodeImageToRgba: (
    filePath: string,
    maxDimension: number,
    signal?: AbortSignal,
  ) => Promise<{ frameBuffer: ArrayBuffer; width: number; height: number }>;
  createSession: () => LocalOcrSessionLike;
}

const activeLocalOcrCleanups = new Set<() => void>();

/**
 * 立即中止所有進行中的本機 VisionKit OCR 會話並釋放底層資源。
 * 供頁面隱藏、卸載或強制退出恢復時同步呼叫。
 */
export function abortAllActiveLocalOcr(): void {
  for (const abortFn of [...activeLocalOcrCleanups]) {
    try {
      abortFn();
    } catch {
      /* 忽略單次清理例外 */
    }
  }
}

/** 判斷目前分析模式是否應走本機端側 OCR（圖片不上傳）。 */
export function shouldUseLocalOcr(mode: AnalysisMode): boolean {
  return mode === 'local_only' || mode === 'cloud_text';
}

/**
 * 計算送入 VisionKit 的目標寬高：
 *   - 限制長邊 <= maxDimension（預設 960px），降低低階安卓機 RGBA Buffer OOM 風險
 *   - 寬高取偶數（>= 2），相容部分手機原生影像轉換對偶數維度的要求
 */
export function computeLocalOcrTargetSize(
  width: number,
  height: number,
  maxDimension = 960,
): { width: number; height: number } {
  const safeW = Math.max(2, Math.round(Number.isFinite(width) ? width : 0));
  const safeH = Math.max(2, Math.round(Number.isFinite(height) ? height : 0));
  const limit = Math.max(64, Math.round(maxDimension));

  let targetW = safeW;
  let targetH = safeH;

  if (targetW > limit || targetH > limit) {
    if (targetW >= targetH) {
      targetH = Math.round((targetH * limit) / targetW);
      targetW = limit;
    } else {
      targetW = Math.round((targetW * limit) / targetH);
      targetH = limit;
    }
  }

  const toEven = (n: number) => Math.max(2, n % 2 === 0 ? n : n - 1);
  return { width: toEven(targetW), height: toEven(targetH) };
}

const STANDALONE_NUTRIENT_KEY_RE =
  /^(?:熱量|热量|能量|卡路里|蛋白質|蛋白质|總脂肪|总脂肪|脂肪|飽和脂肪|饱和脂肪|飽和脂肪酸|饱和脂肪酸|反式脂肪|反式脂肪酸|碳水化合物|總碳水化合物|总碳水化合物|糖|糖分|總糖|总糖|添加糖|膳食纖維|膳食纤维|纖維|纤维|鈉|钠|鈉含量|钠含量|膽固醇|胆固醇|calories?|energy|protein|total\s*fat|fat|saturated\s*fat|trans\s*fat|total\s*carbohydrates?|carbohydrates?|carbs?|sugars?|added\s*sugars?|dietary\s*fib(?:er|re)|sodium|salt|cholesterol|valor\s*energ[eé]tico|energia|prote[ií]nas?|gorduras?\s*totais|gorduras?\s*saturadas?|gorduras?\s*trans|l[ií]pidos|hidratos\s*de\s*carbono|carboidratos|a[çc][uú]cares?|fibra\s*alimentar|s[oó]dio|sal)\s*[:：]?$/i;

const VALUE_START_RE =
  /^[<>~～≈]?\s*\d+(?:[.,]\d+)?(?:\s*(?:大卡|千卡|卡|千焦|毫克|公克|克|微克|kcal|cal|kj|mg|g|mcg|ug|µg|ml|%))?/i;

function cleanAnchorText(raw: string): string {
  return String(raw || '')
    .replace(/[\r\t]+/g, ' ')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\S\n]+/g, ' ')
    .trim();
}

function hasSpatialCoords(anchor: LocalOcrAnchor): boolean {
  return (
    typeof anchor?.origin?.x === 'number' &&
    Number.isFinite(anchor.origin.x) &&
    typeof anchor?.origin?.y === 'number' &&
    Number.isFinite(anchor.origin.y)
  );
}

/**
 * 將 VisionKit `VKOCRAnchor[]` 整理成可供 `labelParser.ts` 與雲端文字分析使用的多行純文字。
 */
export function normalizeLocalOcrAnchors(anchors: LocalOcrAnchor[]): string {
  if (!Array.isArray(anchors) || anchors.length === 0) return '';

  const valid = anchors
    .map((a, idx) => ({ anchor: a, idx, text: cleanAnchorText(a?.text ?? '') }))
    .filter((item) => item.text.length > 0);

  if (valid.length === 0) return '';

  const rawLines: string[] = [];

  if (valid.every((item) => hasSpatialCoords(item.anchor))) {
    // 若運行時提供相對座標，先依垂直位置分組同行再由左至右串接
    const sorted = [...valid].sort((a, b) => {
      const ay = a.anchor.origin!.y;
      const by = b.anchor.origin!.y;
      if (Math.abs(ay - by) > 0.015) return ay - by;
      return a.anchor.origin!.x - b.anchor.origin!.x;
    });

    const rows: Array<{ y: number; tol: number; items: typeof sorted }> = [];
    for (const item of sorted) {
      const y = item.anchor.origin!.y;
      const h = item.anchor.size?.height;
      const tol = typeof h === 'number' && h > 0 ? Math.max(0.012, h * 0.6) : 0.02;
      const row = rows.find((r) => Math.abs(r.y - y) <= Math.max(r.tol, tol));
      if (row) {
        row.items.push(item);
      } else {
        rows.push({ y, tol, items: [item] });
      }
    }

    for (const row of rows) {
      row.items.sort((a, b) => a.anchor.origin!.x - b.anchor.origin!.x);
      const joined = row.items.map((i) => i.text).join(' ').trim();
      if (joined) {
        rawLines.push(
          ...joined
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        );
      }
    }
  } else {
    for (const item of valid) {
      const parts = item.text
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      rawLines.push(...parts);
    }
  }

  // 保守合併「純營養素名稱行」＋「緊接其後的數值行」
  const merged: string[] = [];
  for (let i = 0; i < rawLines.length; i += 1) {
    const cur = rawLines[i];
    const next = rawLines[i + 1];
    if (
      next &&
      !/\d/.test(cur) &&
      STANDALONE_NUTRIENT_KEY_RE.test(cur) &&
      VALUE_START_RE.test(next)
    ) {
      merged.push(`${cur} ${next}`);
      i += 1;
      continue;
    }
    merged.push(cur);
  }

  return merged.join('\n').trim();
}

export function formatLocalOcrError(kind: LocalOcrErrorKind, language: Language): string {
  if (language === 'en') {
    switch (kind) {
      case 'simulator':
        return 'On-device OCR requires a real phone in WeChat (not supported in PC DevTools simulator). Paste text manually, or switch to "Upload photo to AI" in Settings.';
      case 'unsupported':
        return 'This WeChat version or device does not support on-device OCR (requires base library 2.27.0+). Update WeChat, paste text manually, or switch to "Upload photo to AI".';
      case 'unreadable':
        return 'No readable nutrition label text was detected on-device. Try sharper lighting, paste text manually, or switch to "Upload photo to AI" for curved packs.';
      case 'timeout':
        return 'On-device OCR timed out. Please retry with a clearer photo or paste the label text manually.';
      case 'aborted':
        return 'On-device OCR was cancelled.';
      default:
        return 'On-device OCR failed to process the photo. Please try again or paste the label text manually.';
    }
  }

  if (language === 'pt') {
    switch (kind) {
      case 'simulator':
        return 'O OCR local requer um telemóvel real no WeChat (não suportado no simulador PC). Cole o texto manualmente ou mude para "Enviar foto para a IA" nas Definições.';
      case 'unsupported':
        return 'Esta versão do WeChat não suporta OCR local (requer biblioteca base 2.27.0+). Actualize o WeChat, cole o texto ou mude para "Enviar foto para a IA".';
      case 'unreadable':
        return 'Não foi detectado texto nutricional legível no telemóvel. Melhore a luz, cole o texto ou mude para "Enviar foto para a IA".';
      case 'timeout':
        return 'O OCR local excedeu o tempo limite. Tente novamente com uma foto mais nítida ou cole o texto.';
      case 'aborted':
        return 'Leitura OCR local cancelada.';
      default:
        return 'Falha no OCR local ao processar a foto. Tente novamente ou cole o texto manualmente.';
    }
  }

  switch (kind) {
    case 'simulator':
      return '本機 OCR 需在手機真機微信執行（電腦端開發者工具模擬器不支援 VisionKit）。請用手機預覽測試、手動貼上文字，或在設定切換為「上傳原圖給 AI」。';
    case 'unsupported':
      return '目前微信版本或裝置不支援本機 OCR（需微信基礎庫 2.27.0 以上）。請更新微信、手動貼上文字，或於設定切換為「上傳原圖給 AI」。';
    case 'unreadable':
      return '本機未能在照片中辨識出清晰文字。請靠近拍清楚營養標示、手動貼上文字，或於設定切換為「上傳原圖給 AI」以辨識反光／曲面包裝。';
    case 'timeout':
      return '本機 OCR 辨識逾時，請重新拍攝較清晰的營養標示，或改用手動貼上文字。';
    case 'aborted':
      return '已取消本機辨識。';
    default:
      return '本機 OCR 處理照片失敗，請再試一次或改用手動貼上文字。';
  }
}

/**
 * 透過注入的平台適配器執行端側 VisionKit OCR，統一管理能力檢查、取消中斷、全流程逾時與會話銷毀。
 */
export async function runLocalOcrWithAdapter(
  filePath: string,
  language: Language,
  adapter: LocalOcrAdapter,
  options?: { maxDimension?: number; timeoutMs?: number; signal?: AbortSignal },
): Promise<string> {
  if (options?.signal?.aborted) {
    throw new LocalOcrError(formatLocalOcrError('aborted', language), 'aborted');
  }

  if (adapter.isSimulator?.()) {
    throw new LocalOcrError(formatLocalOcrError('simulator', language), 'simulator');
  }

  if (!adapter.isSupported()) {
    throw new LocalOcrError(formatLocalOcrError('unsupported', language), 'unsupported');
  }

  const maxDimension = options?.maxDimension ?? 960;
  const timeoutMs = options?.timeoutMs ?? 12000;
  const signal = options?.signal;

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let session: LocalOcrSessionLike | null = null;

    const cleanup = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      activeLocalOcrCleanups.delete(onForceAbort);
      if (signal && typeof signal.removeEventListener === 'function') {
        signal.removeEventListener('abort', onSignalAbort);
      }
      if (session) {
        const activeSession = session;
        session = null;
        try {
          activeSession.stop?.();
        } catch {
          /* 忽略已停止狀態 */
        }
        try {
          activeSession.destroy?.();
        } catch {
          /* 忽略重複銷毀 */
        }
      }
    };

    const finishResolve = (value: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(value);
    };

    const finishReject = (kind: LocalOcrErrorKind) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new LocalOcrError(formatLocalOcrError(kind, language), kind));
    };

    const onSignalAbort = () => finishReject('aborted');
    const onForceAbort = () => finishReject('aborted');

    activeLocalOcrCleanups.add(onForceAbort);
    if (signal && typeof signal.addEventListener === 'function') {
      signal.addEventListener('abort', onSignalAbort);
    }

    timer = setTimeout(() => {
      finishReject('timeout');
    }, timeoutMs);

    void (async () => {
      let decoded: { frameBuffer: ArrayBuffer; width: number; height: number };
      try {
        decoded = await adapter.decodeImageToRgba(filePath, maxDimension, signal);
      } catch (err) {
        if (settled) return;
        if (err instanceof LocalOcrError) {
          settled = true;
          cleanup();
          reject(err);
          return;
        }
        if ((err as any)?.name === 'AbortError' || signal?.aborted) {
          finishReject('aborted');
          return;
        }
        finishReject('runtime');
        return;
      }

      if (settled || signal?.aborted) {
        finishReject('aborted');
        return;
      }

      try {
        session = adapter.createSession();
      } catch {
        finishReject('runtime');
        return;
      }

      if (settled || signal?.aborted) {
        finishReject('aborted');
        return;
      }

      try {
        session.on('updateAnchors', (anchors: LocalOcrAnchor[]) => {
          const normalized = normalizeLocalOcrAnchors(anchors);
          if (!normalized) {
            finishReject('unreadable');
            return;
          }
          finishResolve(normalized);
        });

        session.on('removeAnchors', () => {
          finishReject('unreadable');
        });

        session.start((err?: any) => {
          if (settled || signal?.aborted) {
            if (!settled) finishReject('aborted');
            return;
          }
          if (err) {
            const msg = String(err?.errMsg || err?.message || err || '').toLowerCase();
            const isUnsupported =
              msg.includes('not support') ||
              msg.includes('unsupported') ||
              msg.includes('version') ||
              msg.includes('system');
            finishReject(isUnsupported ? 'unsupported' : 'runtime');
            return;
          }
          try {
            session?.runOCR({
              frameBuffer: decoded.frameBuffer,
              width: decoded.width,
              height: decoded.height,
            });
          } catch {
            finishReject('runtime');
          }
        });
      } catch {
        finishReject('runtime');
      }
    })();
  });
}
