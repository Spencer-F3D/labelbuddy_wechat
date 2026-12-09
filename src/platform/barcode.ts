import Taro from '@tarojs/taro';

export interface ScannedBarcode {
  raw: string;
  scanType: string;
}

/**
 * 呼叫微信小程序原生條碼掃描（支援相機掃碼與從相簿選圖識別條碼）。
 * 使用者取消回傳 null；權限被拒時拋出含 `needAuth: true` 的錯誤。
 */
export async function scanProductBarcode(): Promise<ScannedBarcode | null> {
  try {
    const res: any = await Taro.scanCode({
      onlyFromCamera: false,
      scanType: ['barCode'],
    });
    const raw = typeof res?.result === 'string' ? res.result.trim() : '';
    if (!raw) return null;
    return {
      raw,
      scanType: typeof res?.scanType === 'string' ? res.scanType : '',
    };
  } catch (err: any) {
    const msg = String(err?.errMsg ?? '').toLowerCase();
    if (msg.includes('cancel')) return null;

    if (msg.includes('auth') || msg.includes('deny')) {
      const e = new Error('NEED_CAMERA_AUTH') as Error & { needAuth?: boolean };
      e.needAuth = true;
      throw e;
    }
    throw err;
  }
}
