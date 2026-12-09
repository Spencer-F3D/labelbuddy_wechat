import Taro from '@tarojs/taro';

export interface RecordedAudio {
  base64: string;
  durationMs: number;
}

export interface VoiceRecorderError extends Error {
  needAuth?: boolean;
  tooShort?: boolean;
  unsupported?: boolean;
}

function getWx(): any {
  return (globalThis as any).wx;
}

function makeRecorderError(
  message: string,
  flags: Partial<Pick<VoiceRecorderError, 'needAuth' | 'tooShort' | 'unsupported'>>,
): VoiceRecorderError {
  const err = new Error(message) as VoiceRecorderError;
  Object.assign(err, flags);
  return err;
}

function readAudioFileBase64(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const wxApi = getWx();
    if (!wxApi?.getFileSystemManager) {
      reject(makeRecorderError('FILE_SYSTEM_UNSUPPORTED', { unsupported: true }));
      return;
    }
    wxApi.getFileSystemManager().readFile({
      filePath,
      encoding: 'base64',
      success: (res: any) => resolve(String(res?.data ?? '')),
      fail: (err: any) => reject(new Error(err?.errMsg || 'READ_AUDIO_FAILED')),
    });
  });
}

async function ensureRecordPermission(): Promise<void> {
  try {
    await Taro.authorize({ scope: 'scope.record' });
  } catch (err: any) {
    const msg = String(err?.errMsg ?? '').toLowerCase();
    if (msg.includes('auth') || msg.includes('deny') || msg.includes('cancel')) {
      throw makeRecorderError('NEED_RECORD_AUTH', { needAuth: true });
    }
    throw err;
  }
}

export interface VoiceRecorderController {
  start: (
    onAutoStop?: (audio: RecordedAudio) => void,
    onError?: (err: VoiceRecorderError) => void,
  ) => Promise<void>;
  stop: () => Promise<RecordedAudio | null>;
  cancel: () => void;
}

/**
 * 封裝微信原生 `wx.getRecorderManager()`，輸出 16 kHz 單聲道 MP3（最長 30 秒）。
 */
export function createVoiceRecorder(): VoiceRecorderController {
  let manager: any = null;
  let recording = false;
  let cancelled = false;
  let manualStopRequested = false;
  let stopResolve: ((audio: RecordedAudio | null) => void) | null = null;
  let stopReject: ((err: VoiceRecorderError) => void) | null = null;
  let autoStopCb: ((audio: RecordedAudio) => void) | undefined;
  let errorCb: ((err: VoiceRecorderError) => void) | undefined;

  const ensureManager = () => {
    if (manager) return manager;
    const wxApi = getWx();
    if (!wxApi || typeof wxApi.getRecorderManager !== 'function') {
      throw makeRecorderError('RECORDER_UNSUPPORTED', { unsupported: true });
    }
    manager = wxApi.getRecorderManager();

    manager.onStop(async (res: any) => {
      const wasManual = manualStopRequested;
      const wasCancelled = cancelled;
      recording = false;
      manualStopRequested = false;
      cancelled = false;

      const resolveFn = stopResolve;
      const rejectFn = stopReject;
      stopResolve = null;
      stopReject = null;

      if (wasCancelled) {
        resolveFn?.(null);
        return;
      }

      const durationMs = Number(res?.duration ?? 0);
      const tempFilePath = String(res?.tempFilePath ?? '');

      if (durationMs < 600 || !tempFilePath) {
        const shortErr = makeRecorderError('RECORDING_TOO_SHORT', { tooShort: true });
        if (wasManual && rejectFn) rejectFn(shortErr);
        else errorCb?.(shortErr);
        return;
      }

      try {
        const base64 = await readAudioFileBase64(tempFilePath);
        const audio: RecordedAudio = { base64, durationMs };
        if (wasManual && resolveFn) {
          resolveFn(audio);
        } else {
          autoStopCb?.(audio);
        }
      } catch (e: any) {
        const readErr = e instanceof Error ? (e as VoiceRecorderError) : new Error('READ_AUDIO_FAILED');
        if (wasManual && rejectFn) rejectFn(readErr);
        else errorCb?.(readErr);
      }
    });

    manager.onError((err: any) => {
      const wasManual = manualStopRequested;
      const wasCancelled = cancelled;
      recording = false;
      manualStopRequested = false;
      cancelled = false;

      const resolveFn = stopResolve;
      const rejectFn = stopReject;
      stopResolve = null;
      stopReject = null;

      if (wasCancelled) {
        resolveFn?.(null);
        return;
      }
      const msg = String(err?.errMsg ?? 'RECORDER_ERROR');
      const wrapped = makeRecorderError(
        msg,
        msg.toLowerCase().includes('auth') ? { needAuth: true } : {},
      );
      if (wasManual && rejectFn) rejectFn(wrapped);
      else errorCb?.(wrapped);
    });

    return manager;
  };

  return {
    async start(onAutoStop, onError) {
      const mgr = ensureManager();
      await ensureRecordPermission();
      cancelled = false;
      manualStopRequested = false;
      autoStopCb = onAutoStop;
      errorCb = onError;
      recording = true;
      mgr.start({
        duration: 30000,
        sampleRate: 16000,
        numberOfChannels: 1,
        encodeBitRate: 48000,
        format: 'mp3',
      });
    },

    stop() {
      if (!recording || !manager) {
        return Promise.resolve(null);
      }
      manualStopRequested = true;
      return new Promise<RecordedAudio | null>((resolve, reject) => {
        stopResolve = resolve;
        stopReject = reject;
        try {
          manager.stop();
        } catch (err: any) {
          recording = false;
          manualStopRequested = false;
          stopResolve = null;
          stopReject = null;
          reject(err instanceof Error ? err : new Error('STOP_FAILED'));
        }
      });
    },

    cancel() {
      if (!recording || !manager) return;
      cancelled = true;
      manualStopRequested = false;
      try {
        manager.stop();
      } catch {
        recording = false;
      }
    },
  };
}
