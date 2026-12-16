import { useEffect, useState } from 'react';
import { Camera, Text, View } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { Icon } from '../../../components/Icon';
import { useI18n } from '../../../platform/i18n';
import { isNativeCameraSupported } from '../../../platform/image';
import { pick } from '../../../i18n/local';
import { CARD_SHADOW, UI } from '../../../styles/ui';
import { TONES, TYPE, WEIGHT } from '../../../lib/src/theme';
import type { AnalysisMode } from '../../../lib/src/types';

export type CameraViewStatus = 'ready' | 'denied' | 'error' | 'unsupported';

interface CameraCaptureCardProps {
  /** 頁面可見時掛載 `<Camera>`，隱藏或離開時卸載以釋放鏡頭資源 */
  active: boolean;
  busy: boolean;
  useLocalOcr: boolean;
  isLocal: boolean;
  analysisMode: AnalysisMode;
  onCapture: () => void;
  onCameraPermissionError?: () => void;
}

export function CameraCaptureCard({
  active,
  busy,
  useLocalOcr,
  isLocal,
  analysisMode,
  onCapture,
  onCameraPermissionError,
}: CameraCaptureCardProps) {
  const { language } = useI18n();
  const [flash, setFlash] = useState<'off' | 'torch'>('off');
  const [cameraStatus, setCameraStatus] = useState<CameraViewStatus>(() =>
    isNativeCameraSupported() ? 'ready' : 'unsupported',
  );
  const [cameraKey, setCameraKey] = useState(0);

  useEffect(() => {
    if (!isNativeCameraSupported()) {
      setCameraStatus('unsupported');
      return;
    }
    if (active && cameraStatus === 'error') {
      setCameraStatus('ready');
      setCameraKey((k) => k + 1);
    }
  }, [active, cameraStatus]);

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

  const canCapture = active && !busy && cameraStatus === 'ready';

  return (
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

      {/* ── 內建即時取景框 ──────────────────────────────────────── */}
      <View className="w-full h-[320px] rounded-[16px] overflow-hidden bg-[#111827] border border-[#CBD5E1] relative flex items-center justify-center">
        {cameraStatus === 'ready' && active ? (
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
                  onCameraPermissionError?.();
                } else {
                  setCameraStatus('error');
                }
              }}
              onStop={() => {
                /* 進入背景或中斷時靜默處理，返回時由 active 重新掛載 */
              }}
            />
            <View className="pointer-events-none absolute inset-[16px] rounded-[12px] border-[2px] border-dashed border-white/70" />
          </>
        ) : cameraStatus === 'denied' ? (
          <View className="w-full h-full px-[18px] py-[16px] flex flex-col items-center justify-center gap-[10px] bg-[#1E293B]">
            <Icon name="alert-triangle" size={28} style={{ color: '#FBBF24' }} />
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-white text-center`}>
              {pick(language, 'scanCameraAuthDeniedTitle')}
            </Text>
            <Text className="text-[13px] text-slate-200 text-center leading-snug">
              {pick(language, 'scanCameraAuthDeniedBody')}
            </Text>
            <View className="flex flex-row flex-wrap items-center justify-center gap-[8px] pt-[4px]">
              <View
                className="min-h-[42px] px-[14px] rounded-[12px] bg-[#15528C] flex flex-row items-center justify-center gap-[6px]"
                hoverClass="lb-press"
                onClick={() => void handleOpenSetting()}
              >
                <Icon name="sliders-horizontal" size={16} style={{ color: '#ffffff' }} />
                <Text className="text-[13px] font-bold text-white">
                  {pick(language, 'scanCameraOpenSetting')}
                </Text>
              </View>
              <View
                className="min-h-[42px] px-[14px] rounded-[12px] bg-white/15 border border-white/30 flex flex-row items-center justify-center gap-[6px]"
                hoverClass="lb-press"
                onClick={handleRestartCamera}
              >
                <Icon name="refresh-cw" size={16} style={{ color: '#ffffff' }} />
                <Text className="text-[13px] font-bold text-white">
                  {pick(language, 'scanCameraRetry')}
                </Text>
              </View>
            </View>
          </View>
        ) : cameraStatus === 'error' ? (
          <View className="w-full h-full px-[18px] py-[16px] flex flex-col items-center justify-center gap-[10px] bg-[#1E293B]">
            <Icon name="alert-triangle" size={28} style={{ color: '#FBBF24' }} />
            <Text className="text-[14px] font-bold text-white text-center leading-snug">
              {pick(language, 'scanCameraInitError')}
            </Text>
            <View
              className="min-h-[42px] px-[14px] rounded-[12px] bg-[#15528C] flex flex-row items-center justify-center gap-[6px]"
              hoverClass="lb-press"
              onClick={handleRestartCamera}
            >
              <Icon name="refresh-cw" size={16} style={{ color: '#ffffff' }} />
              <Text className="text-[13px] font-bold text-white">
                {pick(language, 'scanCameraRetry')}
              </Text>
            </View>
          </View>
        ) : (
          <View className="w-full h-full px-[18px] py-[16px] flex flex-col items-center justify-center gap-[8px] bg-[#1E293B]">
            <Icon name="camera" size={28} style={{ color: '#93C5FD' }} />
            <Text className="text-[13px] font-bold text-slate-200 text-center leading-snug">
              {pick(language, 'scanCameraUnsupported')}
            </Text>
          </View>
        )}
      </View>

      <Text className="text-[13px] font-bold text-[#4A5550] text-center leading-snug">
        {pick(language, 'scanCameraGuideHint')}
      </Text>

      {/* ── 控制列（僅拍攝標籤 + 補光燈切換；無相簿選圖按鈕） ──────── */}
      <View className="flex flex-row items-center gap-[10px]">
        <View
          className={`flex-1 min-h-[56px] px-[16px] py-[10px] rounded-[14px] flex flex-row items-center justify-center gap-[8px] ${
            canCapture ? 'bg-[#15528C]' : 'bg-slate-400'
          }`}
          hoverClass={canCapture ? 'lb-press' : ''}
          hoverStayTime={100}
          onClick={() => {
            if (canCapture) onCapture();
          }}
        >
          <Icon name="camera" size={22} style={{ color: '#ffffff' }} />
          <Text className={`${TYPE.emphasis} ${WEIGHT.strong} leading-tight text-white`}>
            {busy ? pick(language, 'scanCapturing') : pick(language, 'scanCaptureBtn')}
          </Text>
        </View>

        {cameraStatus === 'ready' ? (
          <View
            className={`min-h-[56px] px-[14px] shrink-0 ${UI.btnSecondary}`}
            hoverClass="lb-press"
            hoverStayTime={100}
            onClick={() => setFlash((prev) => (prev === 'off' ? 'torch' : 'off'))}
          >
            <Icon
              name="lightbulb"
              size={18}
              style={{ color: flash === 'torch' ? '#B45309' : '#15528C' }}
            />
            <Text
              className="text-[14px] font-bold leading-tight"
              style={{ color: flash === 'torch' ? '#B45309' : '#15528C' }}
            >
              {pick(language, flash === 'torch' ? 'scanFlashOn' : 'scanFlashOff')}
            </Text>
          </View>
        ) : null}
      </View>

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
              : analysisMode === 'cloud_text'
                ? 'scanPhotoCloudTextBadge'
                : 'scanPhotoCloudImageBadge',
          )}
        </Text>
      </View>
    </View>
  );
}
