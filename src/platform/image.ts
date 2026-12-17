/**
 * 圖片取得與壓縮 —— `src/utils/imageCompression.ts` 的小程序版。
 *
 * 【為什麼不能直接用上游那一支】
 *   上游用 `FileReader` → `new Image()` → `document.createElement('canvas')`
 *   → `canvas.toDataURL('image/jpeg', 0.8)`。這四個 API 小程序**全都沒有**。
 *   而壓縮在這裡不是「加分項」而是**必要條件**：
 *   手機原圖動輒 3～8 MB，直接 base64 上傳會超過微信 10 MB 的
 *   `wx.request` 上限（且 base64 會再膨脹 33%），使用者會看到
 *   「網絡異常」而不是「照片太大」。
 *
 * 【做法：優先用微信自己的壓縮器】
 *   `wx.compressImage` 是原生的，比 JS 端 canvas 快一個數量級，
 *   而且**不佔 JS 堆**——長者的低階安卓機上這點差很多。
 *   `compressedWidth` 從基礎庫 2.26.0 起支援，正好能滿足「長邊限制」。
 *   取不到（舊基礎庫）時退回 canvas 2D 手動縮放。
 *
 * 【輸出格式為什麼是 data URL 而不是純 base64】
 *   後端 `handlers.ts:286` 的 `cleanBase64` 用
 *   `imageBase64.replace(/^data:image\/[a-zA-Z]+;base64,/, '')` 剝前綴，
 *   純 base64 也能過（replace 不匹配就是原樣）。
 *   但**保持與網頁版一致**可以少一個分岔：網頁版送的是完整 data URL，
 *   若這裡送純 base64，兩邊行為就有差異，日後對照線上／線下結果時會踩坑。
 */

import Taro from '@tarojs/taro';
import { createLinkedAbortSignal } from '../services/scanSession';

/**
 * 透過 globalThis 取得微信全域物件，避免使用 `declare const wx`
 * 在 H5 建置管線中產生裸識別字 `wx;` 導致 ReferenceError。
 */
function getWx(): any {
  return (globalThis as any).wx;
}

/** 與上游 `CompressionResult` 同形狀，讓呼叫端不必改。 */
export interface CompressionResult {
  /** 完整 data URL（`data:image/jpeg;base64,...`），可直接送後端 */
  base64: string;
  originalSize: number;
  compressedSize: number;
  width: number;
  height: number;
}

/**
 * 檢查目前執行環境是否支援微信內建 `<Camera>` 與 `createCameraContext`。
 * 使用 `getWx()` 避免非小程序環境觸發裸識別字 `wx` 的 ReferenceError。
 */
export function isNativeCameraSupported(): boolean {
  const wxApi = getWx();
  return Boolean(wxApi) && typeof Taro.createCameraContext === 'function';
}

/**
 * 僅從手機本機相簿選取一張圖片（固定 `sourceType: ['album']`，絕不拉起系統相機）。
 * 使用者主動取消回傳 null；授權被拒時拋出含 `needAuth: true` 的錯誤。
 */
export async function pickImageFromAlbum(): Promise<string | null> {
  try {
    const res: any = await Taro.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album'],
      sizeType: ['original'],
    });
    const file = res?.tempFiles?.[0];
    const path = typeof file?.tempFilePath === 'string' ? file.tempFilePath.trim() : '';
    return path || null;
  } catch (err: any) {
    const msg = String(err?.errMsg ?? '').toLowerCase();
    if (msg.includes('cancel')) return null;

    if (msg.includes('auth') || msg.includes('deny') || msg.includes('permission')) {
      const e = new Error('NEED_AUTH') as Error & { needAuth?: boolean };
      e.needAuth = true;
      throw e;
    }
    throw err;
  }
}

/**
 * 透過微信內建 `<Camera>` 元件上下文直接拍攝一張照片，回傳本機臨時檔案路徑。
 * 內建 `AbortSignal` 與逾時保護（預設 12 秒），避免部分機型無回呼導致按鈕鎖死。
 */
export async function takePhotoWithCamera(options?: {
  quality?: 'high' | 'normal' | 'low';
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<string> {
  if (options?.signal?.aborted) {
    const e = new Error('Aborted');
    e.name = 'AbortError';
    throw e;
  }

  if (!isNativeCameraSupported()) {
    throw new Error('目前環境不支援內建相機拍攝');
  }

  const linked = createLinkedAbortSignal(options?.signal, options?.timeoutMs ?? 12000);
  try {
    return await new Promise<string>((resolve, reject) => {
      let settled = false;
      const finish = (fn: () => void) => {
        if (settled) return;
        settled = true;
        linked.signal.removeEventListener('abort', onAbort);
        fn();
      };

      const onAbort = () => {
        finish(() => {
          if (linked.didTimeout()) {
            reject(new Error('相機拍攝逾時，請重試'));
            return;
          }
          const e = new Error('Aborted');
          e.name = 'AbortError';
          reject(e);
        });
      };

      if (linked.signal.aborted) {
        onAbort();
        return;
      }
      linked.signal.addEventListener('abort', onAbort);

      try {
        const ctx = Taro.createCameraContext();
        ctx.takePhoto({
          quality: options?.quality ?? 'high',
          success: (res: any) => {
            finish(() => {
              const path = typeof res?.tempImagePath === 'string' ? res.tempImagePath.trim() : '';
              if (!path) {
                reject(new Error('未能取得拍攝照片路徑，請重試'));
                return;
              }
              resolve(path);
            });
          },
          fail: (err: any) => {
            finish(() => {
              const msg = String(err?.errMsg ?? err?.message ?? '').toLowerCase();
              if (msg.includes('auth') || msg.includes('deny') || msg.includes('permission')) {
                const e = new Error('NEED_AUTH') as Error & { needAuth?: boolean };
                e.needAuth = true;
                reject(e);
                return;
              }
              reject(new Error(err?.errMsg || '相機拍攝失敗，請重試'));
            });
          },
        });
      } catch (err: any) {
        finish(() => {
          reject(err instanceof Error ? err : new Error('相機啟動失敗，請重試'));
        });
      }
    });
  } finally {
    linked.cleanup();
  }
}

/** 讀本機檔案為 base64 字串（不含 data URL 前綴） */
function readFileAsBase64(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const wxApi = getWx();
    if (!wxApi?.getFileSystemManager) {
      reject(new Error('不支援檔案系統讀取'));
      return;
    }
    wxApi.getFileSystemManager().readFile({
      filePath,
      encoding: 'base64',
      success: (res: any) => resolve(res.data as string),
      fail: (err: any) => {
        // 微信開發者工具模擬器有時會給 http://tmp/... 虛擬路徑而 readFile 找不到，
        // 嘗試改用 request(arraybuffer) + arrayBufferToBase64 救援
        if (/^https?:\/\//i.test(filePath) && typeof wxApi.arrayBufferToBase64 === 'function') {
          Taro.request({
            url: filePath,
            responseType: 'arraybuffer',
            success: (reqRes: any) => {
              try {
                if (reqRes?.data) {
                  resolve(wxApi.arrayBufferToBase64(reqRes.data));
                  return;
                }
              } catch {
                /* 交給原本錯誤訊息 */
              }
              reject(new Error(err?.errMsg || '讀取圖片失敗'));
            },
            fail: () => reject(new Error(err?.errMsg || '讀取圖片失敗')),
          });
          return;
        }
        reject(new Error(err?.errMsg || '讀取圖片失敗'));
      },
    });
  });
}

/** 取圖片原始寬高 */
function getImageInfo(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const wxApi = getWx();
    if (!wxApi?.getImageInfo) {
      reject(new Error('不支援讀取圖片資訊'));
      return;
    }
    wxApi.getImageInfo({
      src,
      success: (res: any) => resolve({ width: res.width, height: res.height }),
      fail: (err: any) => reject(new Error(err?.errMsg || '讀取圖片資訊失敗')),
    });
  });
}

/**
 * 用 `wx.compressImage` 壓縮，回傳新檔路徑。
 *
 * `compressedWidth` 只支援「指定寬度」，高度會等比例縮放 ——
 * 所以直式照片（高 > 寬）不能直接指定寬度，否則長邊不會被限制住。
 * 這裡的做法是：**算出縮放後的長邊**，若是橫式就給寬度、直式就先轉 90 度再處理。
 * 但 `compressImage` 沒有旋轉參數，所以直式照片改走 canvas 路徑。
 */
async function compressByWx(
  filePath: string,
  maxDimension: number,
  width: number,
  height: number,
  /**
   * ⚠️ 這個參數原本**不存在**，而呼叫端一直傳 5 個引數進來
   *    （`compressByWx(filePath, maxDimension, width, height, quality)`），
   *    `tsc` 因此報 TS2554「Expected 4 arguments, but got 5」。
   *    少了它還有一個更隱蔽的後果：原生壓縮路徑寫死 `quality: 80`，
   *    呼叫端傳 0.5 也會被當成 80 —— 也就是「參數看起來有作用，其實沒有」。
   *    這裡補上並真正套用，讓它與 `compressByCanvas` 的行為一致。
   *    單位換算：呼叫端用 0~1（預設 0.8），wx.compressImage 要 0~100。
   */
  quality: number,
): Promise<string | null> {
  // 只有橫式（或正方形）能用 compressedWidth 精確限制長邊
  if (width < height) return null;

  // ⚠️ 這裡**不能**寫成 `typeof wx?.compressImage !== 'function'`。
  //    可選鏈 `?.` 只保護「值是 null/undefined」，**不會保護未宣告的變數** ——
  //    `wx?.compressImage` 會先求值 `wx` 本身，於是非小程序環境直接拋
  //    `ReferenceError: wx is not defined`，而且是在模組求值階段，
  //    整份 bundle 中斷、畫面全白（實際踩過，H5 建置時才暴露）。
  //    正確寫法是先用 `typeof wx === 'undefined'` 擋掉（`typeof` 對未宣告
  //    的識別字是安全的，這是它唯一無可取代的用途）。
  const wxApi = getWx();
  if (!wxApi || typeof wxApi.compressImage !== 'function') return null;

  // 已經比上限小且確定為 JPEG 時才略過壓縮，否則交給 canvas 轉為標準白底 JPEG
  if (width <= maxDimension && /\.(jpe?g)$/i.test(filePath)) return filePath;

  const targetWidth = maxDimension;
  try {
    const res: any = await new Promise((resolve, reject) => {
      wxApi.compressImage({
        src: filePath,
        // 呼叫端給 0~1，wx 要 0~100；夾在合法區間避免 0 或 >100 被拒
        quality: Math.min(100, Math.max(1, Math.round(quality * 100))),
        compressedWidth: targetWidth,
        success: resolve,
        fail: reject,
      });
    });
    return res?.tempFilePath ?? null;
  } catch {
    // 舊基礎庫不認得 compressedWidth 會直接 fail —— 交給 canvas 路徑
    return null;
  }
}

/**
 * 用 Canvas 2D 壓縮並輸出 data URL（`wx.compressImage` 不可用時的退路）。
 *
 * 小程序的 canvas 沒有 `toDataURL`，要改用 `canvasToTempFilePath` +
 * `fileType: 'jpg'` + 讀檔轉 base64 —— 多兩次 IO，所以只當備援。
 */
async function compressByCanvas(
  filePath: string,
  maxDimension: number,
  width: number,
  height: number,
  quality: number,
): Promise<string> {
  // 等比例縮放，限制長邊
  let w = width;
  let h = height;
  if (w > maxDimension || h > maxDimension) {
    if (w > h) {
      h = Math.round((h * maxDimension) / w);
      w = maxDimension;
    } else {
      w = Math.round((w * maxDimension) / h);
      h = maxDimension;
    }
  }

  const canvasId = 'lb-compress-canvas';
  const canvas = await new Promise<any>((resolve, reject) => {
    const node = Taro.createOffscreenCanvas({ type: '2d', width: w, height: h });
    if (node) {
      resolve(node);
      return;
    }
    reject(new Error('no offscreen canvas'));
  }).catch(() => null);

  if (!canvas) {
    // 連 offscreen 都沒有 → 最後手段：原檔直接讀成 base64（可能很大，但總比失敗好）
    const raw = await readFileAsBase64(filePath);
    return `data:image/jpeg;base64,${raw}`;
  }

  const ctx = canvas.getContext('2d');
  const img = canvas.createImage();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('圖片解碼失敗'));
    img.src = filePath;
  });

  // 填白底：PNG 透明區轉 JPEG 會變黑，這一步上游也有
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const tmp = await new Promise<any>((resolve, reject) => {
    Taro.canvasToTempFilePath({
      canvas,
      x: 0,
      y: 0,
      width: w,
      height: h,
      destWidth: w,
      destHeight: h,
      fileType: 'jpg',
      quality,
      success: resolve,
      fail: reject,
    } as any);
  });

  const raw = await readFileAsBase64(tmp.tempFilePath);
  void canvasId;
  return `data:image/jpeg;base64,${raw}`;
}

/**
 * 壓縮並轉成 data URL —— 上游 `compressImage` 的對應實作。
 *
 * 參數語意刻意與上游一致：`maxDimension` 是**長邊上限**（CSS px），
 * `quality` 是 0～1 的 JPEG 品質。
 */
export async function compressImageToDataUrl(
  filePath: string,
  maxDimension = 1024,
  quality = 0.8,
  options?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<CompressionResult> {
  if (options?.signal?.aborted) {
    const e = new Error('Aborted');
    e.name = 'AbortError';
    throw e;
  }

  const linked = createLinkedAbortSignal(options?.signal, options?.timeoutMs ?? 15000);

  const work = (async (): Promise<CompressionResult> => {
    const originalSize = await new Promise<number>((resolve) => {
      const wxApi = getWx();
      if (!wxApi?.getFileSystemManager) {
        resolve(0);
        return;
      }
      wxApi.getFileSystemManager().stat({
        path: filePath,
        success: (res: any) => resolve(res?.stats?.size ?? 0),
        fail: () => resolve(0),
      });
    });

    const { width, height } = await getImageInfo(filePath);

    // 第一優先：原生壓縮（快、省記憶體）
    const compressedPath = await compressByWx(filePath, maxDimension, width, height, quality);

    let dataUrl: string;
    let outW = width;
    let outH = height;

    if (compressedPath) {
      try {
        const raw = await readFileAsBase64(compressedPath);
        dataUrl = `data:image/jpeg;base64,${raw}`;
        // compressByWx 只改寬度，高度等比例
        if (width > maxDimension) {
          outW = maxDimension;
          outH = Math.round((height * maxDimension) / width);
        }
      } catch {
        // 開發者工具模擬器 wx.compressImage 偶爾回傳無效 http://tmp/ 路徑，退回 canvas 或原檔
        dataUrl = await compressByCanvas(filePath, maxDimension, width, height, quality).catch(
          async () => `data:image/jpeg;base64,${await readFileAsBase64(filePath)}`,
        );
      }
    } else {
      dataUrl = await compressByCanvas(filePath, maxDimension, width, height, quality);
      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          outH = Math.round((height * maxDimension) / width);
          outW = maxDimension;
        } else {
          outW = Math.round((width * maxDimension) / height);
          outH = maxDimension;
        }
      }
    }

    // base64 長度 → 位元組（與上游同一條公式，方便兩邊對照 log）
    const head = 'data:image/jpeg;base64,';
    const compressedSize = Math.round(((dataUrl.length - head.length) * 3) / 4);

    return { base64: dataUrl, originalSize, compressedSize, width: outW, height: outH };
  })();

  const abortPromise = new Promise<never>((_, reject) => {
    const rejectAbort = () => {
      if (linked.didTimeout()) {
        reject(new Error('圖片壓縮逾時，請重試'));
        return;
      }
      const e = new Error('Aborted');
      e.name = 'AbortError';
      reject(e);
    };
    if (linked.signal.aborted) {
      rejectAbort();
      return;
    }
    linked.signal.addEventListener('abort', rejectAbort);
  });

  try {
    return await Promise.race([work, abortPromise]);
  } finally {
    linked.cleanup();
  }
}
