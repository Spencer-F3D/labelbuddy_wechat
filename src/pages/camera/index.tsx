/**
 * 全屏手機拍照頁 —— 模擬標準手機相機介面。
 *
 * 【交互佈局】
 *   - 滿版即時取景（微信內建 `<Camera>`）
 *   - 頂部左側（避開右上角膠囊）：返回按鈕 ＋ 補光燈切換
 *   - 底部三欄控制列：
 *       左下角：從本機相簿選圖（`pickImageFromAlbum`）
 *       正中間：白色雙環快門大圓鈕（`takePhotoWithCamera`）
 *       右下角：手動輸入（前往 `/pages/scan/index`）
 *
 * 【關鍵保護】
 *   - 打開系統相簿會觸發 `useDidHide` / `onAppHide`；`albumPickTokenRef` 只在 `useUnload`
 *     與使用者手動按「取消」時遞增，且 `controller.begin('recognizing')` 在相簿回傳路徑後才呼叫，
 *     確保從相簿選圖回來後能正常執行 OCR 與分析。
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Text, View } from '@tarojs/components';
import Taro, { useDidHide, useDidShow, useUnload } from '@tarojs/taro';
import { Icon } from '../../components/Icon';
import { TopBrandBar, getTopBrandBarMetrics } from '../../components/TopBrandBar';
import { PageTransitionOverlay } from '../../components/PageTransitionOverlay';
import { useI18n } from '../../platform/i18n';
import {
  completePageTransition,
  getActivePageTransition,
  navigateToHome,
  navigateToPage,
  requestPendingScanScrollTarget,
  subscribePageTransition,
  type PageTransitionState,
} from '../../platform/navigation';
import {
  compressImageToDataUrl,
  isNativeCameraSupported,
  pickImageFromAlbum,
  takePhotoWithCamera,
} from '../../platform/image';
import { abortAllActiveLocalOcr, recognizeLabelLocally } from '../../platform/localOcr';
import { AnalyzeError, analyze } from '../../services/analyze';
import { LocalOcrError, shouldUseLocalOcr } from '../../services/localOcr';
import { OcrError, recognizeLabelWithDeepSeek } from '../../services/ocr';
import {
  createScanOperationController,
  isAbortLikeError,
  type ScanCancelReason,
  type ScanPhase,
} from '../../services/scanSession';
import { useApp } from '../../store/AppStore';
import { pick } from '../../i18n/local';
import { getLearnerProfile } from '../../lib/src/data/learnerProfiles';
import { TYPE, WEIGHT } from '../../lib/src/theme';

type CameraViewStatus = 'ready' | 'denied' | 'error' | 'unsupported';

function hidePlatformLoadingSafely(): void {
  try {
    (globalThis as any).wx?.hideLoading?.();
  } catch {
    /* 忽略未開啟或非小程序環境 */
  }
}

export default function CameraPage() {
  const { t, language } = useI18n();
  const { settings, setLastAnalysis } = useApp();

  const [phase, setPhase] = useState<ScanPhase>('idle');
  const [pageVisible, setPageVisible] = useState(true);
  const [flash, setFlash] = useState<'off' | 'torch'>('off');
  const [cameraStatus, setCameraStatus] = useState<CameraViewStatus>(() =>
    isNativeCameraSupported() ? 'ready' : 'unsupported',
  );
  const [cameraKey, setCameraKey] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [topInset] = useState(() => getTopBrandBarMetrics().totalHeight + 10);
  const [cameraMounted, setCameraMounted] = useState(false);
  const [curtainExiting, setCurtainExiting] = useState(false);
  const [showArrivalCurtain, setShowArrivalCurtain] = useState(true);
  const [transitionState, setTransitionState] = useState<PageTransitionState | null>(() =>
    getActivePageTransition(),
  );

  const albumPickTokenRef = useRef(0);
  const controllerRef = useRef<ReturnType<typeof createScanOperationController> | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = createScanOperationController((nextPhase) => {
      setPhase(nextPhase);
    });
  }
  const controller = controllerRef.current;

  const isLocal = settings.analysisMode === 'local_only';
  const useLocalOcr = shouldUseLocalOcr(settings.analysisMode);
  const busy = phase === 'recognizing' || phase === 'analyzing';
  const resolvedProfileId = getLearnerProfile(settings.profileId).id;

  const cancelActiveWork = useCallback(
    (reason: ScanCancelReason = 'user') => {
      if (reason === 'user' || reason === 'unload') {
        albumPickTokenRef.current += 1;
      }
      controller.cancel(reason);
      abortAllActiveLocalOcr();
      hidePlatformLoadingSafely();
    },
    [controller],
  );

  useDidShow(
    useCallback(() => {
      setPageVisible(true);
      if (controller.recoverOnShow()) {
        abortAllActiveLocalOcr();
        hidePlatformLoadingSafely();
      }
    }, [controller]),
  );

  useDidHide(
    useCallback(() => {
      setPageVisible(false);
      if (controller.isBusy()) {
        cancelActiveWork('hide');
      }
    }, [cancelActiveWork, controller]),
  );

  useUnload(
    useCallback(() => {
      setPageVisible(false);
      cancelActiveWork('unload');
    }, [cancelActiveWork]),
  );

  useEffect(() => {
    const taroAny = Taro as any;
    const handleAppHide = () => {
      setPageVisible(false);
      if (controller.isBusy()) {
        cancelActiveWork('hide');
      }
    };
    const handleAppShow = () => {
      setPageVisible(true);
      if (controller.recoverOnShow()) {
        abortAllActiveLocalOcr();
        hidePlatformLoadingSafely();
      }
    };

    if (typeof taroAny?.onAppHide === 'function') taroAny.onAppHide(handleAppHide);
    if (typeof taroAny?.onAppShow === 'function') taroAny.onAppShow(handleAppShow);

    return () => {
      if (typeof taroAny?.offAppHide === 'function') taroAny.offAppHide(handleAppHide);
      if (typeof taroAny?.offAppShow === 'function') taroAny.offAppShow(handleAppShow);
      cancelActiveWork('unload');
    };
  }, [cancelActiveWork, controller]);

  useEffect(() => {
    return subscribePageTransition((nextState) => {
      setTransitionState(nextState);
    });
  }, []);

  useEffect(() => {
    const active = getActivePageTransition();
    let exitTimer: ReturnType<typeof setTimeout> | null = null;
    const mountTimer = setTimeout(() => {
      if (active && active.targetPath === '/pages/camera/index') {
        completePageTransition(active.id);
      }
      setCameraMounted(true);
      setCurtainExiting(true);
      exitTimer = setTimeout(() => {
        setShowArrivalCurtain(false);
      }, 190);
    }, 220);

    return () => {
      clearTimeout(mountTimer);
      if (exitTimer !== null) clearTimeout(exitTimer);
    };
  }, []);

  useEffect(() => {
    if (!isNativeCameraSupported()) {
      setCameraStatus('unsupported');
      return;
    }
    if (pageVisible && cameraStatus === 'error') {
      setCameraStatus('ready');
      setCameraKey((k) => k + 1);
    }
  }, [pageVisible, cameraStatus]);

  const handleRestartCamera = () => {
    if (!isNativeCameraSupported()) {
      setCameraStatus('unsupported');
      return;
    }
    setCameraStatus('ready');
    setCameraKey((k) => k + 1);
  };

  const handleOpenSetting = async () => {
    try {
      const res: any = await Taro.openSetting();
      if (res?.authSetting?.['scope.camera']) {
        setCameraStatus('ready');
        setCameraKey((k) => k + 1);
      }
    } catch {
      Taro.showModal({
        title: pick(language, 'needAuthTitle'),
        content: pick(language, 'needAuthBody'),
        showCancel: false,
        confirmText: pick(language, 'confirm'),
      });
    }
  };

  const processImagePath = useCallback(
    async (imagePath: string, existingOp?: { opId: number; signal: AbortSignal }) => {
      const op = existingOp ?? controller.begin('recognizing');
      setErrorMsg('');

      try {
        if (!controller.isCurrent(op.opId)) return;

        let recognized: string;
        if (useLocalOcr) {
          recognized = await recognizeLabelLocally(imagePath, language, { signal: op.signal });
        } else {
          const compressed = await compressImageToDataUrl(imagePath, 960, 0.75, {
            signal: op.signal,
          });
          if (!controller.isCurrent(op.opId)) return;
          recognized = await recognizeLabelWithDeepSeek(compressed.base64, language, {
            localOnly: isLocal,
            blockPhotoUpload: useLocalOcr,
            signal: op.signal,
          });
        }
        if (!controller.isCurrent(op.opId)) return;

        const clean = recognized.trim();
        if (!clean) {
          controller.complete(op.opId, 'error');
          setErrorMsg(pick(language, 'manualEmpty'));
          return;
        }

        controller.setPhase(op.opId, 'analyzing');
        const result = await analyze({
          ocrText: clean,
          conditionIds: settings.selectedConditions,
          customCondition: settings.customCondition,
          profileId: resolvedProfileId,
          language,
          mode: settings.analysisMode,
          signal: op.signal,
        });
        if (!controller.isCurrent(op.opId)) return;

        setLastAnalysis(result, clean);
        controller.complete(op.opId, 'idle');
        navigateToPage('/pages/result/index');
      } catch (e: any) {
        if (e?.needAuth) {
          controller.complete(op.opId, 'idle');
          Taro.showModal({
            title: pick(language, 'needAuthTitle'),
            content: pick(language, 'needAuthBody'),
            showCancel: false,
            confirmText: pick(language, 'confirm'),
          });
          return;
        }
        if (!controller.isCurrent(op.opId) || isAbortLikeError(e)) {
          controller.complete(op.opId, 'idle');
          return;
        }
        controller.complete(op.opId, 'error');
        if (e instanceof LocalOcrError || e instanceof OcrError || e instanceof AnalyzeError) {
          setErrorMsg(e.message);
        } else {
          setErrorMsg(e instanceof Error ? e.message : pick(language, 'modeUnavailable'));
        }
      } finally {
        if (controller.isCurrent(op.opId) && controller.isBusy()) {
          controller.complete(op.opId, 'idle');
        }
      }
    },
    [
      controller,
      isLocal,
      language,
      resolvedProfileId,
      setLastAnalysis,
      settings.analysisMode,
      settings.customCondition,
      settings.selectedConditions,
      useLocalOcr,
    ],
  );

  const handleShutterCapture = useCallback(async () => {
    if (controller.isBusy() || !pageVisible || cameraStatus !== 'ready') return;
    const op = controller.begin('recognizing');
    setErrorMsg('');

    try {
      const tempImagePath = await takePhotoWithCamera({
        quality: 'high',
        signal: op.signal,
      });
      if (!controller.isCurrent(op.opId)) return;
      await processImagePath(tempImagePath, op);
    } catch (e: any) {
      if (e?.needAuth) {
        controller.complete(op.opId, 'idle');
        setCameraStatus('denied');
        Taro.showModal({
          title: pick(language, 'needAuthTitle'),
          content: pick(language, 'needAuthBody'),
          showCancel: false,
          confirmText: pick(language, 'confirm'),
        });
        return;
      }
      if (!controller.isCurrent(op.opId) || isAbortLikeError(e)) {
        controller.complete(op.opId, 'idle');
        return;
      }
      controller.complete(op.opId, 'error');
      setErrorMsg(e instanceof Error ? e.message : pick(language, 'scanCameraInitError'));
    } finally {
      if (controller.isCurrent(op.opId) && controller.isBusy()) {
        controller.complete(op.opId, 'idle');
      }
    }
  }, [cameraStatus, controller, language, pageVisible, processImagePath]);

  const handlePickFromAlbum = useCallback(async () => {
    if (controller.isBusy()) return;
    const token = ++albumPickTokenRef.current;
    setErrorMsg('');

    try {
      const imagePath = await pickImageFromAlbum();
      if (!imagePath || token !== albumPickTokenRef.current || controller.isBusy()) return;
      await processImagePath(imagePath);
    } catch (e: any) {
      if (token !== albumPickTokenRef.current) return;
      if (e?.needAuth) {
        Taro.showModal({
          title: pick(language, 'cameraAlbumAuthTitle'),
          content: pick(language, 'cameraAlbumAuthBody'),
          showCancel: false,
          confirmText: pick(language, 'confirm'),
        });
        return;
      }
      setErrorMsg(e instanceof Error ? e.message : pick(language, 'modeUnavailable'));
    }
  }, [controller, language, processImagePath]);

  const handleOpenManualInput = useCallback(() => {
    if (controller.isBusy()) return;
    requestPendingScanScrollTarget('#manual-input-card');
    navigateToPage('/pages/scan/index');
  }, [controller]);

  const canShutter = pageVisible && cameraMounted && !busy && cameraStatus === 'ready';
  const showCameraLeaveOverlay = Boolean(
    transitionState &&
      transitionState.action === 'redirectTo' &&
      transitionState.fromPath === '/pages/camera/index',
  );

  return (
    <View className="w-full h-screen bg-black flex flex-col overflow-hidden">
      <TopBrandBar variant="camera" showBack onBack={() => navigateToHome()} />
      {/* ══ 取景畫面區 ═════════════════════════════════════════════ */}
      <View className="flex-1 relative w-full bg-black overflow-hidden">
        {cameraStatus === 'ready' && pageVisible && cameraMounted ? (
          <>
            <Camera
              key={cameraKey}
              mode="normal"
              devicePosition="back"
              resolution="high"
              flash={flash}
              className="w-full h-full"
              onError={(e) => {
                const msg = String((e as any)?.detail?.errMsg ?? '').toLowerCase();
                if (msg.includes('auth') || msg.includes('deny') || msg.includes('permission') || !msg) {
                  setCameraStatus('denied');
                } else {
                  setCameraStatus('error');
                }
              }}
              onStop={() => {
                /* 進入背景或中斷時靜默處理，返回時由 pageVisible 重新掛載 */
              }}
            />
            {/* 四角極簡對準框 */}
            <View className="pointer-events-none absolute inset-x-[36px] top-[128px] bottom-[96px] rounded-[18px] border border-white/45" />
          </>
        ) : cameraStatus === 'denied' ? (
          <View className="w-full h-full px-[28px] flex flex-col items-center justify-center gap-[12px] bg-[#111827]">
            <Icon name="alert-triangle" size={34} style={{ color: '#FBBF24' }} />
            <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-white text-center`}>
              {pick(language, 'scanCameraAuthDeniedTitle')}
            </Text>
            <Text className="text-[14px] text-slate-300 text-center leading-snug">
              {pick(language, 'scanCameraAuthDeniedBody')}
            </Text>
            <View className="flex flex-row flex-wrap items-center justify-center gap-[10px] pt-[6px]">
              <View
                className="min-h-[44px] px-[16px] rounded-[12px] bg-[#15528C] flex flex-row items-center justify-center gap-[6px]"
                hoverClass="lb-press"
                onClick={() => void handleOpenSetting()}
              >
                <Icon name="sliders-horizontal" size={16} style={{ color: '#ffffff' }} />
                <Text className="text-[14px] font-bold text-white">
                  {pick(language, 'scanCameraOpenSetting')}
                </Text>
              </View>
              <View
                className="min-h-[44px] px-[16px] rounded-[12px] bg-white/15 border border-white/30 flex flex-row items-center justify-center gap-[6px]"
                hoverClass="lb-press"
                onClick={handleRestartCamera}
              >
                <Icon name="refresh-cw" size={16} style={{ color: '#ffffff' }} />
                <Text className="text-[14px] font-bold text-white">
                  {pick(language, 'scanCameraRetry')}
                </Text>
              </View>
            </View>
          </View>
        ) : cameraStatus === 'error' ? (
          <View className="w-full h-full px-[28px] flex flex-col items-center justify-center gap-[12px] bg-[#111827]">
            <Icon name="alert-triangle" size={34} style={{ color: '#FBBF24' }} />
            <Text className="text-[15px] font-bold text-white text-center leading-snug">
              {pick(language, 'scanCameraInitError')}
            </Text>
            <View
              className="min-h-[44px] px-[16px] rounded-[12px] bg-[#15528C] flex flex-row items-center justify-center gap-[6px]"
              hoverClass="lb-press"
              onClick={handleRestartCamera}
            >
              <Icon name="refresh-cw" size={16} style={{ color: '#ffffff' }} />
              <Text className="text-[14px] font-bold text-white">
                {pick(language, 'scanCameraRetry')}
              </Text>
            </View>
          </View>
        ) : (
          <View className="w-full h-full px-[28px] flex flex-col items-center justify-center gap-[10px] bg-[#111827]">
            <Icon name="camera" size={34} style={{ color: '#93C5FD' }} />
            <Text className="text-[14px] font-bold text-slate-200 text-center leading-snug">
              {pick(language, 'scanCameraUnsupported')}
            </Text>
          </View>
        )}

        {/* ── 頂部左側懸浮控制列（補光燈，固定於頂部品牌列下方） ────────── */}
        {cameraStatus === 'ready' ? (
          <View
            className="absolute left-[16px] z-20 flex flex-row items-center gap-[10px]"
            style={{ top: `${topInset}px` }}
          >
            <View
              className={`h-[40px] px-[14px] rounded-full border flex flex-row items-center justify-center gap-[6px] ${
                flash === 'torch'
                  ? 'bg-[#F59E0B]/90 border-[#FCD34D]'
                  : 'bg-black/55 border-white/25'
              }`}
              hoverClass="lb-press"
              onClick={() => setFlash((prev) => (prev === 'off' ? 'torch' : 'off'))}
            >
              <Icon name="lightbulb" size={16} style={{ color: '#ffffff' }} />
              <Text className="text-[13px] font-bold text-white">
                {pick(language, flash === 'torch' ? 'scanFlashOn' : 'scanFlashOff')}
              </Text>
            </View>
          </View>
        ) : null}

        {/* ── 底部懸浮引導／錯誤膠囊 ────────────────────────────── */}
        <View className="absolute inset-x-[16px] bottom-[14px] z-20 flex flex-col items-center gap-[8px]">
          {errorMsg ? (
            <View className="w-full rounded-[14px] bg-[#991B1B]/95 border border-[#FCA5A5] px-[14px] py-[10px] flex flex-row items-center gap-[10px]">
              <Icon name="alert-triangle" size={18} style={{ color: '#FECACA' }} />
              <Text className="text-[13px] font-bold text-white flex-1 min-w-0 leading-snug">
                {errorMsg}
              </Text>
              <View
                className="px-[10px] py-[5px] rounded-[8px] bg-white/20 shrink-0"
                hoverClass="lb-press"
                onClick={handleOpenManualInput}
              >
                <Text className="text-[12px] font-bold text-white">
                  {pick(language, 'cameraManualBtn')}
                </Text>
              </View>
              <View
                className="p-[4px] shrink-0"
                hoverClass="lb-press"
                onClick={() => setErrorMsg('')}
              >
                <Icon name="x" size={16} style={{ color: '#ffffff' }} />
              </View>
            </View>
          ) : (
            <View className="px-[14px] py-[6px] rounded-full bg-black/55">
              <Text className="text-[13px] font-bold text-white text-center">
                {pick(language, 'scanCameraGuideHint')}
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* ══ 底部標準手機相機三欄操作列 ═════════════════════════════ */}
      <View
        className="w-full bg-black px-[28px] pt-[18px] flex flex-row items-center justify-between"
        style={{ paddingBottom: 'calc(22px + env(safe-area-inset-bottom))' }}
      >
        {/* 左下角：本機選擇圖片 */}
        <View
          className="w-[68px] flex flex-col items-center gap-[6px]"
          hoverClass="lb-press"
          onClick={() => {
            if (!busy) void handlePickFromAlbum();
          }}
        >
          <View className="w-[48px] h-[48px] rounded-[14px] bg-white/15 border border-white/25 flex items-center justify-center">
            <Icon name="file-image" size={22} style={{ color: '#ffffff' }} />
          </View>
          <Text className="text-[12px] font-bold text-white text-center">
            {pick(language, 'cameraAlbumBtn')}
          </Text>
        </View>

        {/* 正中間：經典白色雙環快門大圓鈕 */}
        <View
          className={`w-[76px] h-[76px] rounded-full border-[4px] flex items-center justify-center ${
            canShutter ? 'border-white' : 'border-white/40'
          }`}
          hoverClass={canShutter ? 'lb-press' : ''}
          onClick={() => {
            if (canShutter) void handleShutterCapture();
          }}
        >
          <View
            className={`w-[60px] h-[60px] rounded-full ${
              canShutter ? 'bg-white' : 'bg-white/40'
            }`}
          />
        </View>

        {/* 右下角：手動輸入 */}
        <View
          className="w-[68px] flex flex-col items-center gap-[6px]"
          hoverClass="lb-press"
          onClick={handleOpenManualInput}
        >
          <View className="w-[48px] h-[48px] rounded-[14px] bg-white/15 border border-white/25 flex items-center justify-center">
            <Icon name="file-text" size={22} style={{ color: '#ffffff' }} />
          </View>
          <Text className="text-[12px] font-bold text-white text-center">
            {pick(language, 'cameraManualBtn')}
          </Text>
        </View>
      </View>

      {/* ══ 辨識／分析中全屏進度遮罩 ═══════════════════════════════ */}
      {busy ? (
        <View className="fixed inset-0 z-50 bg-black/75 flex flex-col items-center justify-center px-[28px] gap-[18px]">
          <View className="lb-spin">
            <Icon name="loader-2" size={38} style={{ color: '#93c5fd' }} />
          </View>
          <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-white text-center leading-snug`}>
            {phase === 'recognizing'
              ? pick(language, useLocalOcr ? 'scanRecognizingLocal' : 'scanRecognizing')
              : isLocal
                ? t('loading.localOnly')
                : pick(language, 'analyzingCloud')}
          </Text>
          <View
            className="px-[20px] py-[10px] rounded-full bg-white/15 border border-white/30"
            hoverClass="lb-press"
            onClick={() => cancelActiveWork('user')}
          >
            <Text className="text-[14px] font-bold text-white">{pick(language, 'cancel')}</Text>
          </View>
        </View>
      ) : null}

      {/* ══ 頁面轉場過渡幕（深色快門進場延遲掛載相機＋離場無縫銜接） ════ */}
      {showCameraLeaveOverlay && transitionState ? (
        <PageTransitionOverlay
          targetPath={transitionState.targetPath}
          kind={transitionState.kind}
        />
      ) : showArrivalCurtain ? (
        <PageTransitionOverlay
          targetPath="/pages/camera/index"
          kind="camera"
          exiting={curtainExiting}
        />
      ) : null}
    </View>
  );
}
