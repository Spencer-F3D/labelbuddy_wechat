/**
 * 掃描頁 —— 核心把關流程的入口。
 *
 * 【文字與辨識來源】
 *   ① 內建微信 `<Camera>` 即時取景拍攝（無相簿選圖）：
 *      - `local_only` / `cloud_text`：透過微信原生 VisionKit 在手機本機辨識文字（零上傳）
 *      - `cloud_image`：壓縮圖片後送至 Cloudflare Worker `/api/ocr`（DeepSeek Vision）
 *   ② 手動輸入／貼上營養標示文字（含簡體與千焦 kJ 自動正規化）
 *   ③ 內建示範標籤（高鈉泡麵／純燕麥，教學與驗收用固定樣本）
 *
 * 【狀態機】
 *   idle        → 待輸入
 *   recognizing → 正在透過相機拍攝或 OCR 辨識圖片文字（禁止重複送出）
 *   analyzing   → 已送出分析，等待結果（禁止重複送出）
 *   error       → 失敗，顯示可重試的訊息
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from '@tarojs/components';
import Taro, { useDidHide, useDidShow, useUnload } from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { ValidationBanner } from '../../components/ValidationBanner';
import { CameraCaptureCard } from './components/CameraCaptureCard';
import { ManualAndDemoSection } from './components/ManualAndDemoSection';
import { useI18n } from '../../platform/i18n';
import { revealValidationTarget } from '../../platform/feedback';
import { navigateToPage } from '../../platform/navigation';
import { useApp } from '../../store/AppStore';
import { pick } from '../../i18n/local';
import { CARD_SHADOW } from '../../styles/ui';
import { AnalyzeError, analyze } from '../../services/analyze';
import { OcrError, recognizeLabelWithDeepSeek } from '../../services/ocr';
import { LocalOcrError, shouldUseLocalOcr } from '../../services/localOcr';
import { abortAllActiveLocalOcr, recognizeLabelLocally } from '../../platform/localOcr';
import {
  createScanOperationController,
  isAbortLikeError,
  type ScanCancelReason,
  type ScanPhase,
} from '../../services/scanSession';
import { compressImageToDataUrl, takePhotoWithCamera } from '../../platform/image';
import { TYPE, WEIGHT } from '../../lib/src/theme';
import { getLearnerProfile } from '../../lib/src/data/learnerProfiles';
import { profileDisplayName } from '../../lib/src/data/bilingualContent';
import { getDemoLabel } from '../../data/demoLabels';

function hidePlatformLoadingSafely(): void {
  try {
    (globalThis as any).wx?.hideLoading?.();
  } catch {
    /* 忽略未開啟或非小程序環境 */
  }
}

function ScanPage() {
  const { t, language } = useI18n();
  const { settings, setLastAnalysis } = useApp();

  const [phase, setPhase] = useState<ScanPhase>('idle');
  const [pageVisible, setPageVisible] = useState(true);
  const [text, setText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [errorPulse, setErrorPulse] = useState(0);
  const [manualFieldError, setManualFieldError] = useState(false);
  const [manualFocus, setManualFocus] = useState(false);

  const controllerRef = useRef<ReturnType<typeof createScanOperationController> | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = createScanOperationController((nextPhase) => {
      setPhase(nextPhase);
    });
  }
  const controller = controllerRef.current;

  const cancelActiveWork = useCallback(
    (reason: ScanCancelReason = 'user') => {
      controller.cancel(reason);
      abortAllActiveLocalOcr();
      hidePlatformLoadingSafely();
    },
    [controller],
  );

  const profile = getLearnerProfile(settings.profileId);
  /**
   * ⚠️ `settings.profileId` 的型別是 `LearnerProfileId | null`
   *    （「還沒選身分」是合法狀態），但 `AnalyzeRequest.profileId` 是 `string`。
   *    這裡用已解析過的 `profile.id`（`getLearnerProfile()` 對 null 一律退回 `DEFAULT_PROFILE_ID`）。
   */
  const resolvedProfileId = profile.id;
  const profileName = profileDisplayName(profile.id, profile.name, language);

  /** 頁面顯示時恢復按鈕可用性並重新掛載相機預覽 */
  useDidShow(
    useCallback(() => {
      setPageVisible(true);
      if (controller.recoverOnShow()) {
        abortAllActiveLocalOcr();
        hidePlatformLoadingSafely();
      }
    }, [controller]),
  );

  /** 頁面進入背景或跳轉離開時中止進行中的辨識／分析並卸載相機釋放鏡頭 */
  useDidHide(
    useCallback(() => {
      setPageVisible(false);
      if (controller.isBusy()) {
        cancelActiveWork('hide');
      }
    }, [cancelActiveWork, controller]),
  );

  /** 頁面卸載時清理所有進行中會話與過期回呼 */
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

  const showScanError = useCallback((msg: string, opts?: { focusManual?: boolean }) => {
    const isManual = Boolean(opts?.focusManual);
    setErrorMsg(msg);
    setErrorPulse((n) => n + 1);
    setManualFieldError(isManual);
    if (isManual) {
      setManualFocus(true);
      revealValidationTarget({
        selector: '#manual-input-card',
        message: msg,
        offsetTop: -88,
      });
    } else {
      revealValidationTarget({
        selector: '#scan-error-banner',
        message: msg,
        offsetTop: -96,
      });
    }
  }, []);

  const runAnalyze = useCallback(
    async (rawText: string, existingOp?: { opId: number; signal: AbortSignal }) => {
      const clean = rawText.trim();
      if (!clean) {
        if (existingOp) {
          controller.complete(existingOp.opId, 'error');
        } else {
          setPhase('error');
        }
        showScanError(pick(language, 'manualEmpty'), { focusManual: true });
        return;
      }

      const op = existingOp ?? controller.begin('analyzing');
      if (existingOp) {
        if (!controller.isCurrent(op.opId)) return;
        controller.setPhase(op.opId, 'analyzing');
      }
      setManualFieldError(false);
      setErrorMsg('');

      try {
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

        /** 先把結果放進 store 並解除忙碌鎖定，再跳轉結果頁 */
        setLastAnalysis(result, clean);
        controller.complete(op.opId, 'idle');
        navigateToPage('/pages/result/index');
      } catch (e) {
        if (!controller.isCurrent(op.opId) || isAbortLikeError(e)) {
          controller.complete(op.opId, 'idle');
          return;
        }
        controller.complete(op.opId, 'error');
        if (e instanceof AnalyzeError) {
          showScanError(e.message);
        } else {
          showScanError(e instanceof Error ? e.message : pick(language, 'modeUnavailable'));
        }
      } finally {
        if (controller.isCurrent(op.opId) && controller.isBusy()) {
          controller.complete(op.opId, 'idle');
        }
      }
    },
    [controller, language, resolvedProfileId, settings, setLastAnalysis, showScanError],
  );

  const isLocal = settings.analysisMode === 'local_only';
  const useLocalOcr = shouldUseLocalOcr(settings.analysisMode);
  const busy = phase === 'recognizing' || phase === 'analyzing';

  const handleCapturePhoto = useCallback(async () => {
    if (controller.isBusy()) return;
    const op = controller.begin('recognizing');
    setManualFieldError(false);
    setErrorMsg('');

    try {
      const tempImagePath = await takePhotoWithCamera({
        quality: 'high',
        signal: op.signal,
      });
      if (!controller.isCurrent(op.opId)) return;

      let recognized: string;
      if (useLocalOcr) {
        recognized = await recognizeLabelLocally(tempImagePath, language, { signal: op.signal });
      } else {
        const compressed = await compressImageToDataUrl(tempImagePath, 1024, 0.8, {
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
      setText(recognized);

      await runAnalyze(recognized, op);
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
        showScanError(e.message);
      } else {
        showScanError(e instanceof Error ? e.message : pick(language, 'modeUnavailable'));
      }
    } finally {
      if (controller.isCurrent(op.opId) && controller.isBusy()) {
        controller.complete(op.opId, 'idle');
      }
    }
  }, [controller, isLocal, language, runAnalyze, showScanError, useLocalOcr]);

  const handleDemo = useCallback(
    (kind: 'ramen' | 'oat') => {
      if (controller.isBusy()) return;
      setManualFieldError(false);
      setErrorMsg('');
      const demo = getDemoLabel(language, kind);
      setText(demo.text);
      void runAnalyze(demo.text);
    },
    [controller, language, runAnalyze],
  );

  const footer = (
    <View
      className={`w-full min-h-[60px] px-[16px] py-[10px] rounded-[14px] flex flex-row items-center justify-center gap-[10px] ${
        busy ? 'bg-slate-500' : 'bg-[#185FA5]'
      }`}
      hoverClass="opacity-85"
      hoverStayTime={100}
      onClick={() => {
        if (!busy) void runAnalyze(text);
      }}
    >
      {busy ? (
        <View className="lb-spin shrink-0">
          <Icon name="loader-2" size={22} style={{ color: '#ffffff' }} />
        </View>
      ) : (
        <Icon name="sparkles" size={22} style={{ color: '#ffffff' }} />
      )}
      <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-white`}>
        {phase === 'recognizing'
          ? pick(language, useLocalOcr ? 'scanRecognizingLocal' : 'scanRecognizing')
          : phase === 'analyzing'
            ? pick(language, 'analyzing')
            : pick(language, 'manualSubmit')}
      </Text>
    </View>
  );

  return (
    <Page footer={footer}>
      {/* ── 一般錯誤訊息（非手動空白錯誤時顯示於頁面上方） ──────────── */}
      {phase === 'error' && !manualFieldError ? (
        <ValidationBanner id="scan-error-banner" message={errorMsg} pulseKey={errorPulse} />
      ) : null}

      {/* ── 首屏核心：內建微信相機即時拍攝 ─────────────────────── */}
      <CameraCaptureCard
        active={pageVisible}
        busy={busy}
        useLocalOcr={useLocalOcr}
        isLocal={isLocal}
        analysisMode={settings.analysisMode}
        onCapture={() => void handleCapturePhoto()}
      />

      {/* ── 辨識／分析中狀態條（緊貼拍攝卡下方） ────────────────── */}
      {busy ? (
        <View className="w-full rounded-[16px] bg-slate-800 px-[16px] py-[14px] flex flex-row items-center gap-[12px]">
          <View className="lb-spin shrink-0">
            <Icon name="loader-2" size={24} style={{ color: '#93c5fd' }} />
          </View>
          <Text className={`${TYPE.body} ${WEIGHT.normal} text-white leading-snug flex-1 min-w-0`}>
            {phase === 'recognizing'
              ? pick(language, useLocalOcr ? 'scanRecognizingLocal' : 'scanRecognizing')
              : isLocal
                ? t('loading.localOnly')
                : pick(language, 'analyzingCloud')}
          </Text>
          <View className="flex flex-row items-center gap-[4px] shrink-0">
            <View className="w-[6px] h-[6px] rounded-full bg-blue-300 lb-dot-1" />
            <View className="w-[6px] h-[6px] rounded-full bg-blue-300 lb-dot-2" />
            <View className="w-[6px] h-[6px] rounded-full bg-blue-300 lb-dot-3" />
          </View>
          <View
            className="px-[10px] py-[6px] rounded-[10px] bg-white/15 border border-white/25 shrink-0"
            hoverClass="lb-press"
            onClick={() => cancelActiveWork('user')}
          >
            <Text className="text-[13px] font-bold text-white">{pick(language, 'cancel')}</Text>
          </View>
        </View>
      ) : null}

      {/* ── 身分列 ─────────────────────────────────────────────── */}
      <View
        className="w-full bg-white rounded-[16px] border border-[#E5E0D5] px-[16px] py-[12px] flex flex-row items-center justify-between gap-[12px]"
        style={CARD_SHADOW}
        hoverClass="lb-press"
        onClick={() => navigateToPage('/pages/settings/index')}
      >
        <View className="flex flex-col gap-[2px] flex-1 min-w-0">
          <Text className="text-[13px] font-bold text-[#5C6661]">
            {t('home.currentProfile')}
          </Text>
          <Text className={`${TYPE.title} ${WEIGHT.strong} text-[#1C2421] truncate`}>
            {profile.emoji} {profileName}
          </Text>
        </View>
        <View className="px-[10px] py-[5px] rounded-full bg-[#EDF4FB] shrink-0">
          <Text className="text-[13px] font-bold text-[#15528C]">
            {t('scan.switchProfile')}
          </Text>
        </View>
      </View>

      {/* ── 手動輸入與示範標籤 ────────────────────────────────── */}
      <ManualAndDemoSection
        text={text}
        manualFocus={manualFocus}
        manualFieldError={manualFieldError}
        showManualErrorBanner={phase === 'error' && manualFieldError}
        errorMsg={errorMsg}
        errorPulse={errorPulse}
        onBlurManual={() => setManualFocus(false)}
        onTextChange={(nextVal) => {
          setText(nextVal);
          if (nextVal.trim()) {
            setManualFieldError(false);
            if (phase === 'error') {
              setPhase('idle');
              setErrorMsg('');
            }
          }
        }}
        onSelectDemo={handleDemo}
      />

      <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-500 text-center leading-snug`}>
        {isLocal ? pick(language, 'modeLocalOnlyNote') : t('loading.typical')}
      </Text>
    </Page>
  );
}

export default ScanPage;
