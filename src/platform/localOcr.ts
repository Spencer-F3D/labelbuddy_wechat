/**
 * 微信原生端側 OCR 平台適配層（VisionKit `wx.createVKSession` + `OffscreenCanvas`）。
 *
 * 【隱私與離線保證】
 *   全程於手機本機進行圖片解碼與文字辨識，不呼叫 `wx.request`，不上傳任何圖片位元組。
 *
 * 【已知平台限制】
 *   - 需要微信客戶端基礎庫 >= 2.27.0（真機 iOS / Android）
 *   - 微信開發者工具 PC 模擬器（`platform === 'devtools'`）不支援 VisionKit
 */

import Taro from '@tarojs/taro';
import type { Language } from '../lib/src/i18n/translations';
import {
  computeLocalOcrTargetSize,
  runLocalOcrWithAdapter,
  type LocalOcrAdapter,
  type LocalOcrSessionLike,
} from '../services/localOcr';

function getWx(): any {
  return (globalThis as any).wx;
}

/** 偵測是否為微信開發者工具 PC 模擬器 */
export function isWeappSimulator(): boolean {
  const wxApi = getWx();
  try {
    if (typeof wxApi?.getDeviceInfo === 'function') {
      const info = wxApi.getDeviceInfo();
      if (info?.platform === 'devtools') return true;
    }
  } catch {
    /* 退回舊 API */
  }
  try {
    if (typeof wxApi?.getSystemInfoSync === 'function') {
      const info = wxApi.getSystemInfoSync();
      if (info?.platform === 'devtools') return true;
    }
  } catch {
    /* 無法取得平台資訊 */
  }
  return false;
}

/** 檢查目前環境是否支援 VisionKit 靜態圖 OCR 所需原生介面 */
export function isLocalOcrSupported(): boolean {
  const wxApi = getWx();
  if (!wxApi || isWeappSimulator()) return false;
  return (
    typeof wxApi.createVKSession === 'function' &&
    (typeof wxApi.createOffscreenCanvas === 'function' ||
      typeof Taro.createOffscreenCanvas === 'function')
  );
}

function getImageDimensions(filePath: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const wxApi = getWx();
    if (!wxApi?.getImageInfo) {
      reject(new Error('getImageInfo unavailable'));
      return;
    }
    wxApi.getImageInfo({
      src: filePath,
      success: (res: any) => resolve({ width: res.width, height: res.height }),
      fail: (err: any) => reject(new Error(err?.errMsg || 'getImageInfo failed')),
    });
  });
}

async function decodeImageToRgba(
  filePath: string,
  maxDimension: number,
): Promise<{ frameBuffer: ArrayBuffer; width: number; height: number }> {
  const info = await getImageDimensions(filePath);
  const { width, height } = computeLocalOcrTargetSize(info.width, info.height, maxDimension);

  const wxApi = getWx();
  const canvas: any =
    typeof wxApi?.createOffscreenCanvas === 'function'
      ? wxApi.createOffscreenCanvas({ type: '2d', width, height })
      : Taro.createOffscreenCanvas({ type: '2d', width, height });

  if (!canvas) {
    throw new Error('createOffscreenCanvas unavailable');
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('offscreen 2d context unavailable');
  }

  const img = canvas.createImage();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('image decode failed'));
    img.src = filePath;
  });

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const imgData = ctx.getImageData(0, 0, width, height);
  const bytes: Uint8ClampedArray = imgData?.data;
  if (!bytes || !bytes.buffer) {
    throw new Error('getImageData returned empty buffer');
  }

  const rawBuffer = bytes.buffer as ArrayBuffer;
  const frameBuffer: ArrayBuffer =
    bytes.byteOffset === 0 && bytes.byteLength === rawBuffer.byteLength
      ? rawBuffer
      : rawBuffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

  return { frameBuffer, width, height };
}

function createWeappOcrAdapter(): LocalOcrAdapter {
  return {
    isSimulator: isWeappSimulator,
    isSupported: isLocalOcrSupported,
    decodeImageToRgba,
    createSession: (): LocalOcrSessionLike => {
      const wxApi = getWx();
      return wxApi.createVKSession({
        track: {
          OCR: { mode: 2 },
        },
        version: 'v1',
      });
    },
  };
}

/**
 * 使用微信原生 VisionKit 在手機本機辨識包裝照片文字（零上傳、支援離線）。
 */
export async function recognizeLabelLocally(
  filePath: string,
  language: Language,
): Promise<string> {
  return runLocalOcrWithAdapter(filePath, language, createWeappOcrAdapter(), {
    maxDimension: 960,
    timeoutMs: 12000,
  });
}
