/**
 * 掃描頁 —— 核心把關流程的入口。
 *
 * 【文字與辨識來源】
 *   ① 拍照／相簿選圖：
 *      - `local_only` / `cloud_text`：透過微信原生 VisionKit 在手機本機辨識文字（零上傳）
 *      - `cloud_image`：壓縮圖片後送至 Cloudflare Worker `/api/ocr`（DeepSeek Vision）
 *   ② 手動輸入／貼上營養標示文字（含簡體與千焦 kJ 自動正規化）
 *   ③ 內建示範標籤（高鈉泡麵／純燕麥，教學與驗收用固定樣本）
 *
 * 【狀態機】
 *   idle        → 待輸入
 *   recognizing → 正在透過 OCR 辨識圖片文字（禁止重複送出）
 *   analyzing   → 已送出分析，等待結果（禁止重複送出）
 *   error       → 失敗，顯示可重試的訊息
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from '@tarojs/components';
import Taro, { useDidHide, useDidShow, useUnload } from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { ValidationBanner } from '../../components/ValidationBanner';
import {
  BarcodeScanCard,
  type PendingBarcodeFallback,
} from './components/BarcodeScanCard';
import { ManualAndDemoSection } from './components/ManualAndDemoSection';
import { useI18n } from '../../platform/i18n';
import { revealValidationTarget } from '../../platform/feedback';
import { navigateToPage } from '../../platform/navigation';
import { useApp } from '../../store/AppStore';
import { pick } from '../../i18n/local';
import { CARD_SHADOW, UI } from '../../styles/ui';
import { AnalyzeError, analyze, extractRecordFoodName } from '../../services/analyze';
import { OcrError, recognizeLabelWithDeepSeek } from '../../services/ocr';
import { LocalOcrError, shouldUseLocalOcr } from '../../services/localOcr';
import { abortAllActiveLocalOcr, recognizeLabelLocally } from '../../platform/localOcr';
import {
  createScanOperationController,
  isAbortLikeError,
  type ScanCancelReason,
  type ScanPhase,
} from '../../services/scanSession';
import {
  attachBarcodeReferenceToLabelText,
  BarcodeError,
  isBarcodeFallbackKind,
  lookupBarcode,
  saveBarcodeCache,
} from '../../services/barcode';
import { compressImageToDataUrl, pickImage, type ImageSource } from '../../platform/image';
import { scanProductBarcode } from '../../platform/barcode';
import { TONES, TYPE, WEIGHT } from '../../lib/src/theme';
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
  const [text, setText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [errorPulse, setErrorPulse] = useState(0);
  const [manualFieldError, setManualFieldError] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [manualFocus, setManualFocus] = useState(false);
  const [pendingBarcode, setPendingBarcode] = useState<PendingBarcodeFallback | null>(null);

  const controllerRef = useRef<ReturnType<typeof createScanOperationController> | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = createScanOperationController((nextPhase) => {
      setPhase(nextPhase);
    });
  }
  const controller = controllerRef.current;
  const pickerTokenRef = useRef(0);

  const cancelActiveWork = useCallback(
    (reason: ScanCancelReason = 'user') => {
      pickerTokenRef.current += 1;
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
   *    直接把可為 null 的值傳下去，`tsc` 報 TS2322。
   *    這裡用**已解析過的 profile.id** 送出去：`getLearnerProfile()`
   *    對 null / 不存在的 id 一律退回 `DEFAULT_PROFILE_ID`，
   *    所以 `profile.id` 必定是合法的 `LearnerProfileId`，
   *    而且送出去的身分正好就是畫面上顯示給使用者的那一個（兩者不會分岔）。
   */
  const resolvedProfileId = profile.id;
  const profileName = profileDisplayName(profile.id, profile.name, language);

  /** 頁面顯示時若上次 OCR／分析殘留忙碌狀態（如強制退出或背景中斷），立即自動恢復按鈕可用性 */
  useDidShow(
    useCallback(() => {
      if (controller.recoverOnShow()) {
        abortAllActiveLocalOcr();
        hidePlatformLoadingSafely();
      }
    }, [controller]),
  );

  /** 頁面進入背景或跳轉離開時中止進行中的 OCR／分析，避免回來後鎖死畫面 */
  useDidHide(
    useCallback(() => {
      if (controller.isBusy()) {
        cancelActiveWork('hide');
      }
    }, [cancelActiveWork, controller]),
  );

  /** 頁面卸載時清理所有進行中會話與過期回呼 */
  useUnload(
    useCallback(() => {
      cancelActiveWork('unload');
    }, [cancelActiveWork]),
  );

  useEffect(() => {
    const taroAny = Taro as any;
    const handleAppHide = () => {
      if (controller.isBusy()) {
        cancelActiveWork('hide');
      }
    };
    const handleAppShow = () => {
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

      const effectiveText = pendingBarcode
        ? attachBarcodeReferenceToLabelText(
            clean,
            pendingBarcode.code,
            pendingBarcode.productName,
            language,
          )
        : clean;

      const op = existingOp ?? controller.begin('analyzing');
      if (existingOp) {
        if (!controller.isCurrent(op.opId)) return;
        controller.setPhase(op.opId, 'analyzing');
      }
      setManualFieldError(false);
      setErrorMsg('');

      try {
        const result = await analyze({
          ocrText: effectiveText,
          conditionIds: settings.selectedConditions,
          customCondition: settings.customCondition,
          profileId: resolvedProfileId,
          language,
          mode: settings.analysisMode,
          signal: op.signal,
        });

        if (!controller.isCurrent(op.opId)) return;

        if (pendingBarcode && !result.ocr_failed) {
          const foodName =
            pendingBarcode.productName || extractRecordFoodName(result, effectiveText, t);
          saveBarcodeCache({
            code: pendingBarcode.code,
            productName: foodName,
            labelText: effectiveText,
            hasIngredients: /成分|配料|ingredients/i.test(effectiveText),
            source: 'local_ocr',
            updatedAt: Date.now(),
          });
          setPendingBarcode(null);
          Taro.showToast({
            title: pick(language, 'scanBarcodeRemembered'),
            icon: 'none',
            duration: 2000,
          });
        }

        /** 先把結果放進 store 並解除忙碌鎖定，再跳轉結果頁 */
        setLastAnalysis(result, effectiveText);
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
    [controller, language, pendingBarcode, resolvedProfileId, settings, setLastAnalysis, showScanError, t],
  );

  const isLocal = settings.analysisMode === 'local_only';
  const useLocalOcr = shouldUseLocalOcr(settings.analysisMode);
  const busy = phase === 'scanning_barcode' || phase === 'recognizing' || phase === 'analyzing';

  const runBarcodeLookup = useCallback(
    async (rawCode: string) => {
      if (controller.isBusy()) return;
      const op = controller.begin('scanning_barcode');
      setManualFieldError(false);
      setErrorMsg('');
      try {
        const res = await lookupBarcode(rawCode, language, { localOnly: isLocal });
        if (!controller.isCurrent(op.opId)) return;
        setPendingBarcode(null);
        setText(res.labelText);

        if (!res.hasIngredients) {
          Taro.showToast({
            title: pick(language, 'scanBarcodeMissingIngredients'),
            icon: 'none',
            duration: 2500,
          });
        } else if (res.fromCache) {
          Taro.showToast({
            title: pick(language, 'scanBarcodeFromCache'),
            icon: 'none',
            duration: 1500,
          });
        }

        await runAnalyze(res.labelText, op);
      } catch (e) {
        if (!controller.isCurrent(op.opId) || isAbortLikeError(e)) {
          controller.complete(op.opId, 'idle');
          return;
        }
        if (e instanceof BarcodeError && isBarcodeFallbackKind(e.kind)) {
          setPendingBarcode({
            code: e.code || rawCode.trim(),
            kind: e.kind,
            productName: e.productName,
            message: e.message,
          });
          controller.complete(op.opId, 'idle');
          return;
        }
        controller.complete(op.opId, 'error');
        showScanError(e instanceof Error ? e.message : pick(language, 'modeUnavailable'));
      } finally {
        if (controller.isCurrent(op.opId) && controller.isBusy()) {
          controller.complete(op.opId, 'idle');
        }
      }
    },
    [controller, isLocal, language, runAnalyze, showScanError],
  );

  const handleScanBarcode = useCallback(async () => {
    if (controller.isBusy()) return;
    const pickToken = ++pickerTokenRef.current;
    try {
      const scanned = await scanProductBarcode();
      if (!scanned || pickToken !== pickerTokenRef.current || controller.isBusy()) return;
      setBarcodeInput(scanned.raw);
      await runBarcodeLookup(scanned.raw);
    } catch (e: any) {
      if (pickToken !== pickerTokenRef.current) return;
      if (e?.needAuth) {
        setPhase('idle');
        Taro.showModal({
          title: pick(language, 'needAuthTitle'),
          content: pick(language, 'scanBarcodeCameraAuthBody'),
          showCancel: false,
          confirmText: pick(language, 'confirm'),
        });
        return;
      }
      setPhase('error');
      showScanError(e instanceof Error ? e.message : pick(language, 'modeUnavailable'));
    }
  }, [controller, language, runBarcodeLookup, showScanError]);

  const handlePickPhoto = useCallback(
    async (source: ImageSource) => {
      if (controller.isBusy()) return;
      const pickToken = ++pickerTokenRef.current;
      let op: { opId: number; signal: AbortSignal } | null = null;
      try {
        const picked = await pickImage(source);
        if (!picked || pickToken !== pickerTokenRef.current || controller.isBusy()) return;

        op = controller.begin('recognizing');
        setManualFieldError(false);
        setErrorMsg('');

        let recognized: string;
        if (useLocalOcr) {
          recognized = await recognizeLabelLocally(picked.path, language, { signal: op.signal });
        } else {
          const compressed = await compressImageToDataUrl(picked.path, 1024, 0.8, {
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
          if (op) controller.complete(op.opId, 'idle');
          else setPhase('idle');
          Taro.showModal({
            title: pick(language, 'needAuthTitle'),
            content: pick(language, 'needAuthBody'),
            showCancel: false,
            confirmText: pick(language, 'confirm'),
          });
          return;
        }
        if (op && (!controller.isCurrent(op.opId) || isAbortLikeError(e))) {
          controller.complete(op.opId, 'idle');
          return;
        }
        if (isAbortLikeError(e)) {
          setPhase('idle');
          return;
        }
        if (op) controller.complete(op.opId, 'error');
        else setPhase('error');

        if (e instanceof LocalOcrError || e instanceof OcrError || e instanceof AnalyzeError) {
          showScanError(e.message);
        } else {
          showScanError(e instanceof Error ? e.message : pick(language, 'modeUnavailable'));
        }
      } finally {
        if (op && controller.isCurrent(op.opId) && controller.isBusy()) {
          controller.complete(op.opId, 'idle');
        }
      }
    },
    [controller, isLocal, language, runAnalyze, showScanError, useLocalOcr],
  );

  const handleSwitchToManualWithBarcode = useCallback(() => {
    if (!pendingBarcode) return;
    const prefilled = attachBarcodeReferenceToLabelText(
      text,
      pendingBarcode.code,
      pendingBarcode.productName,
      language,
    );
    setText(prefilled);
    setManualFieldError(false);
    setErrorMsg('');
    setPhase('idle');
    setManualFocus(true);
    Taro.pageScrollTo({ selector: '#manual-input-card', duration: 250 });
    Taro.showToast({
      title: pick(language, 'scanBarcodeManualPrefilled'),
      icon: 'none',
      duration: 2200,
    });
  }, [language, pendingBarcode, text]);

  const handleDemo = useCallback(
    (kind: 'ramen' | 'oat') => {
      if (controller.isBusy()) return;
      setPendingBarcode(null);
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
        {phase === 'scanning_barcode'
          ? pick(language, 'scanBarcodeLookingUp')
          : phase === 'recognizing'
            ? pick(language, useLocalOcr ? 'scanRecognizingLocal' : 'scanRecognizing')
            : phase === 'analyzing'
              ? pick(language, 'analyzing')
              : pick(language, 'manualSubmit')}
      </Text>
    </View>
  );

  return (
    <Page footer={footer}>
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

      {/* ── 一般錯誤訊息（非手動空白錯誤時顯示於頁面上方） ──────────── */}
      {phase === 'error' && !manualFieldError ? (
        <ValidationBanner id="scan-error-banner" message={errorMsg} pulseKey={errorPulse} />
      ) : null}

      {/* ── 拍照與相簿 OCR ────────────────────────────────────── */}
      <View className={UI.card} style={CARD_SHADOW}>
        <View className="flex flex-row items-center gap-[8px]">
          <Icon name="camera" size={24} style={{ color: '#15528C' }} />
          <Text className={`${TYPE.title} ${WEIGHT.strong} text-[#1C2421]`}>
            {pick(language, 'scanPhotoTitle')}
          </Text>
        </View>
        <Text className={`${TYPE.body} ${WEIGHT.normal} text-[#4A5550] leading-snug`}>
          {pick(language, 'scanPhotoBody')}
        </Text>
        <View
          className="rounded-[12px] border px-[12px] py-[10px]"
          style={
            useLocalOcr
              ? { backgroundColor: TONES.safe.bg, borderColor: TONES.safe.border }
              : { backgroundColor: '#EDF4FB', borderColor: '#B8D4EE' }
          }
        >
          <Text
            className="text-[13px] leading-snug"
            style={{ color: useLocalOcr ? TONES.safe.text : '#15528C' }}
          >
            {pick(
              language,
              isLocal
                ? 'scanPhotoLocalBadge'
                : settings.analysisMode === 'cloud_text'
                  ? 'scanPhotoCloudTextBadge'
                  : 'scanPhotoCloudImageBadge',
            )}
          </Text>
        </View>
        <View className="flex flex-row flex-wrap gap-[10px]">
          <View
            className="flex-1 min-w-[140px] min-h-[54px] px-[14px] py-[10px] rounded-[14px] flex flex-row items-center justify-center gap-[8px] bg-[#15528C]"
            hoverClass="lb-press"
            hoverStayTime={100}
            onClick={() => void handlePickPhoto('camera')}
          >
            <Icon name="camera" size={20} style={{ color: '#ffffff' }} />
            <Text className={`${TYPE.body} ${WEIGHT.strong} leading-tight text-white`}>
              {t('footer.scanCamera')}
            </Text>
          </View>
          <View
            className={`flex-1 min-w-[140px] min-h-[54px] ${UI.btnSecondary}`}
            hoverClass="lb-press"
            hoverStayTime={100}
            onClick={() => void handlePickPhoto('album')}
          >
            <Icon name="file-image" size={20} style={{ color: '#15528C' }} />
            <Text className={`${TYPE.body} ${WEIGHT.strong} leading-tight text-[#15528C]`}>
              {pick(language, 'scanPickAlbum')}
            </Text>
          </View>
        </View>
      </View>

      {/* ── 掃描商品條碼 ──────────────────────────────────────── */}
      <BarcodeScanCard
        barcodeInput={barcodeInput}
        onBarcodeInputChange={setBarcodeInput}
        onScanBarcode={() => void handleScanBarcode()}
        onLookupBarcode={(code) => void runBarcodeLookup(code)}
        pendingBarcode={pendingBarcode}
        onFallbackCamera={() => void handlePickPhoto('camera')}
        onFallbackManual={handleSwitchToManualWithBarcode}
        onDismissPending={() => setPendingBarcode(null)}
      />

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

      {/* ── 分析中遮罩 ─────────────────────────────────────────── */}
      {busy ? (
        <View className="w-full rounded-[16px] bg-slate-800 px-[16px] py-[14px] flex flex-row items-center gap-[12px]">
          <View className="lb-spin shrink-0">
            <Icon name="loader-2" size={24} style={{ color: '#93c5fd' }} />
          </View>
          <Text className={`${TYPE.body} ${WEIGHT.normal} text-white leading-snug flex-1 min-w-0`}>
            {phase === 'scanning_barcode'
              ? pick(language, 'scanBarcodeLookingUp')
              : phase === 'recognizing'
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

      <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-500 text-center leading-snug`}>
        {isLocal ? pick(language, 'modeLocalOnlyNote') : t('loading.typical')}
      </Text>
    </Page>
  );
}

export default ScanPage;
