/**
 * 掃描頁 —— 手動輸入與拍攝入口頁（不再一進頁就開相機）。
 *
 * 【功能區塊】
 *   ① 目前身分列（可快速切換）
 *   ② 「拍攝包裝營養標示」卡片（單一「拍攝標籤」按鈕跳轉全屏手機拍照頁 `/pages/camera/index`）
 *   ③ 手動輸入／貼上營養標示文字（含簡體與千焦 kJ 自動正規化）
 *   ④ 內建示範標籤（高鈉泡麵／純燕麥，教學與驗收用固定樣本）
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from '@tarojs/components';
import Taro, { useDidHide, useDidShow, useUnload } from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { ValidationBanner } from '../../components/ValidationBanner';
import { ManualAndDemoSection } from './components/ManualAndDemoSection';
import { useI18n } from '../../platform/i18n';
import { revealValidationTarget } from '../../platform/feedback';
import { consumePendingScanScrollTarget, navigateToPage } from '../../platform/navigation';
import { useApp } from '../../store/AppStore';
import { pick } from '../../i18n/local';
import { CARD_SHADOW, UI } from '../../styles/ui';
import { AnalyzeError, analyze } from '../../services/analyze';
import { shouldUseLocalOcr } from '../../services/localOcr';
import {
  createScanOperationController,
  isAbortLikeError,
  type ScanCancelReason,
  type ScanPhase,
} from '../../services/scanSession';
import { TONES, TYPE, WEIGHT } from '../../lib/src/theme';
import { getLearnerProfile } from '../../lib/src/data/learnerProfiles';
import { profileDisplayName } from '../../lib/src/data/bilingualContent';
import { getDemoLabel } from '../../data/demoLabels';

function ScanPage() {
  const { t, language } = useI18n();
  const { settings, setLastAnalysis } = useApp();

  const [phase, setPhase] = useState<ScanPhase>('idle');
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
    },
    [controller],
  );

  const profile = getLearnerProfile(settings.profileId);
  const resolvedProfileId = profile.id;
  const profileName = profileDisplayName(profile.id, profile.name, language);

  const scrollToPendingTargetIfNeeded = useCallback(() => {
    const selector = consumePendingScanScrollTarget();
    if (!selector) return;
    revealValidationTarget({
      selector,
      offsetTop: -16,
      duration: 300,
      delayMs: 220,
      showToast: false,
    });
  }, []);

  useDidShow(
    useCallback(() => {
      controller.recoverOnShow();
      scrollToPendingTargetIfNeeded();
    }, [controller, scrollToPendingTargetIfNeeded]),
  );

  useEffect(() => {
    scrollToPendingTargetIfNeeded();
  }, [scrollToPendingTargetIfNeeded]);

  useDidHide(
    useCallback(() => {
      if (controller.isBusy()) {
        cancelActiveWork('hide');
      }
    }, [cancelActiveWork, controller]),
  );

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
      controller.recoverOnShow();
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
    async (rawText: string) => {
      const clean = rawText.trim();
      if (!clean) {
        setPhase('error');
        showScanError(pick(language, 'manualEmpty'), { focusManual: true });
        return;
      }

      const op = controller.begin('analyzing');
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
  const busy = phase === 'analyzing' || phase === 'recognizing';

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
        {busy ? pick(language, 'analyzing') : pick(language, 'manualSubmit')}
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
          <Text className={`block ${TYPE.title} ${WEIGHT.strong} text-[#1C2421] truncate`}>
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

      {/* ── 前往手機拍照頁（單一拍攝標籤按鈕，無相簿按鈕） ────────── */}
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
        <View
          className="w-full min-h-[54px] px-[16px] py-[10px] rounded-[14px] flex flex-row items-center justify-center gap-[8px] bg-[#15528C]"
          hoverClass="lb-press"
          hoverStayTime={100}
          onClick={() => navigateToPage('/pages/camera/index')}
        >
          <Icon name="camera" size={20} style={{ color: '#ffffff' }} />
          <Text className={`${TYPE.body} ${WEIGHT.strong} leading-tight text-white`}>
            {pick(language, 'scanCaptureBtn')}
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

      {/* ── 分析中狀態條 ──────────────────────────────────────── */}
      {busy ? (
        <View className="w-full rounded-[16px] bg-slate-800 px-[16px] py-[14px] flex flex-row items-center gap-[12px]">
          <View className="lb-spin shrink-0">
            <Icon name="loader-2" size={24} style={{ color: '#93c5fd' }} />
          </View>
          <Text className={`${TYPE.body} ${WEIGHT.normal} text-white leading-snug flex-1 min-w-0`}>
            {isLocal ? t('loading.localOnly') : pick(language, 'analyzingCloud')}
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
